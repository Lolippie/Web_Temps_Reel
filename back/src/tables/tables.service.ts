import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  allocateTables,
  blockingWindow,
  MAX_BLOCKING_DURATION_MS,
  pickResponsibleWaiter,
  requestedWindow,
  RESERVATION_EVENTS,
  SEAT_EARLY_MS,
  TABLE_AVAILABILITY_LONG_POLL_TIMEOUT_MS,
  TABLE_ERROR_CODES,
  TABLE_ERROR_MESSAGES,
  TABLE_EVENTS,
  windowsOverlap,
  type AllocatableTable,
  type AvailabilityCriteria,
  type CreateTableDto,
  type TableAvailabilityDto,
  type TableDto,
  type UpdateTableDto,
} from '@web-temps-reel/shared';
import { Prisma, Role, type Table } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventBus } from '../realtime/event-bus';
import {
  ACTIVE_RESERVATION_STATUSES,
  reservationStatusFromDb,
} from '../realtime/status.mapper';
import { TableAvailabilityNotifier } from '../realtime/table-availability.notifier';
import {
  RESERVATION_WITH_TABLES,
  toReservationDto,
} from '../reservation/reservation.mapper';

type Db = Prisma.TransactionClient;

export interface FreeTablesResult {
  freeTables: AllocatableTable[];
  /** Nombre de réservations par serveur sur le créneau (départage). */
  reservationsByWaiter: Map<string, number>;
}

@Injectable()
export class TablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: TableAvailabilityNotifier,
    private readonly events: EventBus,
  ) {}

  // --- Salle (manager) ---

  async findAll(): Promise<TableDto[]> {
    const tables = await this.prisma.table.findMany({
      orderBy: { number: 'asc' },
    });
    return tables.map((table) => this.toDto(table));
  }

  async create(dto: CreateTableDto): Promise<TableDto> {
    const restaurant = await this.getRestaurantId();
    if (await this.prisma.table.findUnique({ where: { number: dto.number } })) {
      throw new ConflictException({
        code: TABLE_ERROR_CODES.NUMBER_TAKEN,
        message: TABLE_ERROR_MESSAGES.NUMBER_TAKEN,
      });
    }
    if (dto.waiterId) await this.assertWaiter(dto.waiterId);

    const table = await this.prisma.table.create({
      data: {
        number: dto.number,
        maxNumberOfGuests: dto.maxNumberOfGuests,
        waiterId: dto.waiterId ?? null,
        restaurantId: restaurant,
      },
    });
    return this.publish(TABLE_EVENTS.CREATED, table);
  }

  async update(id: string, dto: UpdateTableDto): Promise<TableDto> {
    await this.findTable(id);
    if (dto.waiterId) await this.assertWaiter(dto.waiterId);

    const table = await this.prisma.table.update({ where: { id }, data: dto });
    if (dto.waiterId !== undefined) {
      await this.reassignReservationsOfTables([id]);
    }
    return this.publish(TABLE_EVENTS.UPDATED, table);
  }

  /**
   * Supprime une table. Si elle a encore des réservations à venir, la
   * suppression est refusée et la table passe « en retrait » : elle n'accepte
   * plus de nouvelles réservations.
   */
  async remove(id: string): Promise<{ id: string }> {
    await this.findTable(id);
    const now = new Date();
    const reservations = await this.prisma.reservation.findMany({
      where: {
        status: { in: ACTIVE_RESERVATION_STATUSES },
        tables: { some: { id } },
      },
      select: { date: true, howMany: true, status: true, seatedAt: true },
    });
    const hasUpcoming = reservations.some(
      (reservation) =>
        blockingWindow(
          {
            ...reservation,
            status: reservationStatusFromDb(reservation.status),
          },
          now,
        ) !== null,
    );

    if (hasUpcoming) {
      const table = await this.prisma.table.update({
        where: { id },
        data: { retiring: true },
      });
      this.publish(TABLE_EVENTS.UPDATED, table);
      throw new ConflictException({
        code: TABLE_ERROR_CODES.HAS_RESERVATIONS,
        message: TABLE_ERROR_MESSAGES.HAS_RESERVATIONS,
      });
    }

    await this.prisma.table.delete({ where: { id } });
    this.events.emit('tables', TABLE_EVENTS.DELETED, { id });
    this.notifier.notifyChange();
    return { id };
  }

  /**
   * Répartit une à une les tables d'un serveur supprimé entre les autres
   * serveurs, en donnant chaque table à celui qui en a le moins.
   */
  async redistributeTablesOf(waiterId: string): Promise<void> {
    const tables = await this.prisma.table.findMany({
      where: { waiterId },
      orderBy: { number: 'asc' },
    });
    if (tables.length === 0) return;

    const others = await this.prisma.user.findMany({
      where: { role: Role.WAITER, id: { not: waiterId } },
      select: { id: true, _count: { select: { tables: true } } },
      orderBy: { lastName: 'asc' },
    });
    const load = new Map(others.map((user) => [user.id, user._count.tables]));

    for (const table of tables) {
      let target: string | null = null;
      for (const [id, count] of load) {
        if (target === null || count < load.get(target)!) target = id;
      }
      if (target) load.set(target, load.get(target)! + 1);

      const updated = await this.prisma.table.update({
        where: { id: table.id },
        data: { waiterId: target },
      });
      this.publish(TABLE_EVENTS.UPDATED, updated);
    }

    await this.reassignReservationsOfTables(tables.map(({ id }) => id));
  }

  // --- Occupation ---

  /** Marque des tables occupées / libres (installation, départ des clients). */
  async setOccupied(db: Db, tableIds: string[], occupied: boolean) {
    await db.table.updateMany({
      where: { id: { in: tableIds } },
      data: { occupied },
    });
    return db.table.findMany({ where: { id: { in: tableIds } } });
  }

  /** Diffuse l'état de tables modifiées et réveille le long polling. */
  publishTables(tables: Table[]): void {
    for (const table of tables) this.publish(TABLE_EVENTS.UPDATED, table);
  }

  /**
   * Tables libres pour un créneau : ni en retrait, ni bloquées par une
   * réservation (confirmée ou installée) dont la période chevauche le créneau.
   */
  async findFreeTables(
    db: Db,
    date: Date,
    howMany: number,
    options: { excludeReservationId?: string; now?: Date } = {},
  ): Promise<FreeTablesResult> {
    const now = options.now ?? new Date();
    const slot = requestedWindow(date, howMany);

    const [tables, reservations] = await Promise.all([
      db.table.findMany({
        where: { retiring: false },
        select: { id: true, maxNumberOfGuests: true, waiterId: true },
        orderBy: [{ maxNumberOfGuests: 'asc' }, { number: 'asc' }],
      }),
      db.reservation.findMany({
        where: {
          status: { in: ACTIVE_RESERVATION_STATUSES },
          date: {
            lt: new Date(slot.end.getTime() + SEAT_EARLY_MS),
          },
          OR: [
            { status: 'SEATED' },
            {
              date: {
                gt: new Date(slot.start.getTime() - MAX_BLOCKING_DURATION_MS),
              },
            },
          ],
          ...(options.excludeReservationId
            ? { id: { not: options.excludeReservationId } }
            : {}),
        },
        select: {
          date: true,
          howMany: true,
          status: true,
          seatedAt: true,
          waiterId: true,
          tables: { select: { id: true } },
        },
      }),
    ]);

    const blocked = new Set<string>();
    const reservationsByWaiter = new Map<string, number>();
    for (const reservation of reservations) {
      const window = blockingWindow(
        { ...reservation, status: reservationStatusFromDb(reservation.status) },
        now,
      );
      if (!window || !windowsOverlap(window, slot)) continue;

      reservation.tables.forEach(({ id }) => blocked.add(id));
      if (reservation.waiterId) {
        reservationsByWaiter.set(
          reservation.waiterId,
          (reservationsByWaiter.get(reservation.waiterId) ?? 0) + 1,
        );
      }
    }

    return {
      freeTables: tables.filter(({ id }) => !blocked.has(id)),
      reservationsByWaiter,
    };
  }

  // --- Long polling de disponibilité (client qui réserve) ---

  async getAvailability({
    date,
    howMany,
    excludeReservationId,
  }: AvailabilityCriteria): Promise<TableAvailabilityDto> {
    const { freeTables, reservationsByWaiter } = await this.findFreeTables(
      this.prisma,
      date,
      howMany,
      { excludeReservationId },
    );
    const allocation = allocateTables(
      freeTables,
      howMany,
      reservationsByWaiter,
    );
    const toCapacity = ({ id, maxNumberOfGuests }: AllocatableTable) => ({
      id,
      maxNumberOfGuests,
    });

    return {
      date,
      howMany,
      available: allocation !== null,
      freeTables: freeTables.map(toCapacity),
      freeSeats: freeTables.reduce(
        (total, table) => total + table.maxNumberOfGuests,
        0,
      ),
      suggestedTables: allocation ? allocation.tables.map(toCapacity) : null,
      version:
        freeTables
          .map(({ id }) => id)
          .sort()
          .join(',') || 'none',
    };
  }

  /**
   * Long polling : attend que la disponibilité diffère de `knownVersion`
   * (ou expire après le timeout), puis renvoie l'état courant.
   * Sans `knownVersion`, répond immédiatement.
   */
  async waitForAvailability(
    criteria: AvailabilityCriteria,
    knownVersion: string | undefined,
    signal: AbortSignal,
  ): Promise<TableAvailabilityDto> {
    const deadline = Date.now() + TABLE_AVAILABILITY_LONG_POLL_TIMEOUT_MS;

    let notifierVersion = this.notifier.currentVersion;
    let availability = await this.getAvailability(criteria);

    while (
      knownVersion !== undefined &&
      availability.version === knownVersion &&
      !signal.aborted
    ) {
      const changed = await this.notifier.waitForChange(
        notifierVersion,
        deadline - Date.now(),
        signal,
      );
      if (!changed) {
        break;
      }

      notifierVersion = this.notifier.currentVersion;
      availability = await this.getAvailability(criteria);
    }

    return availability;
  }

  // --- Interne ---

  /**
   * Après un changement de zone, le serveur responsable des réservations
   * en cours sur ces tables est recalculé (celui qui a le plus de tables).
   */
  private async reassignReservationsOfTables(tableIds: string[]) {
    const reservations = await this.prisma.reservation.findMany({
      where: {
        status: { in: ACTIVE_RESERVATION_STATUSES },
        tables: { some: { id: { in: tableIds } } },
      },
      include: {
        tables: {
          select: { id: true, maxNumberOfGuests: true, waiterId: true },
        },
      },
    });

    for (const reservation of reservations) {
      const waiterId = pickResponsibleWaiter(reservation.tables);
      if (waiterId === reservation.waiterId) continue;

      const updated = await this.prisma.reservation.update({
        where: { id: reservation.id },
        data: { waiterId },
        include: RESERVATION_WITH_TABLES,
      });
      this.events.emit(
        'reservations',
        RESERVATION_EVENTS.UPDATED,
        toReservationDto(updated),
      );
    }
  }

  private publish(type: string, table: Table): TableDto {
    const dto = this.toDto(table);
    this.events.emit('tables', type, dto);
    this.notifier.notifyChange();
    return dto;
  }

  private async findTable(id: string): Promise<Table> {
    const table = await this.prisma.table.findUnique({ where: { id } });
    if (!table) throw new NotFoundException('Table introuvable');
    return table;
  }

  private async assertWaiter(waiterId: string): Promise<void> {
    const waiter = await this.prisma.user.findUnique({
      where: { id: waiterId },
    });
    if (!waiter || waiter.role !== Role.WAITER) {
      throw new NotFoundException('Serveur introuvable');
    }
  }

  private async getRestaurantId(): Promise<string> {
    const restaurant = await this.prisma.restaurant.findFirst({
      select: { id: true },
    });
    if (!restaurant) throw new NotFoundException('Aucun restaurant trouvé');
    return restaurant.id;
  }

  private toDto(table: Table): TableDto {
    return {
      id: table.id,
      number: table.number,
      maxNumberOfGuests: table.maxNumberOfGuests,
      occupied: table.occupied,
      waiterId: table.waiterId,
      retiring: table.retiring,
    };
  }
}
