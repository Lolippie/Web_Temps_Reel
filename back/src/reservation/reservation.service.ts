import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  allocateTables,
  canBeSeated,
  NO_SHOW_DELAY_MS,
  pickResponsibleWaiter,
  RESERVATION_ERROR_CODES,
  RESERVATION_ERROR_MESSAGES,
  RESERVATION_EVENTS,
  WALK_IN_NAME,
  type CreateReservationDto,
  type CreateWalkInDto,
  type ReservationDto,
  type UpdateReservationDto,
} from '@web-temps-reel/shared';
import { Prisma, ReservationStatus } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventBus } from '../realtime/event-bus';
import { reservationStatusFromDb } from '../realtime/status.mapper';
import { TableAvailabilityNotifier } from '../realtime/table-availability.notifier';
import { TablesService } from '../tables/tables.service';
import {
  RESERVATION_WITH_TABLES,
  toReservationDto,
} from './reservation.mapper';

/** Fréquence de passage automatique des retardataires en « absente ». */
const NO_SHOW_SWEEP_INTERVAL_MS = 60 * 1000;

type Db = Prisma.TransactionClient;

@Injectable()
export class ReservationService implements OnModuleInit, OnModuleDestroy {
  private noShowTimer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tablesService: TablesService,
    private readonly tableAvailability: TableAvailabilityNotifier,
    private readonly events: EventBus,
  ) {}

  onModuleInit(): void {
    this.noShowTimer = setInterval(() => {
      void this.markNoShows().catch((error: unknown) =>
        console.error('Passage des absents impossible', error),
      );
    }, NO_SHOW_SWEEP_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    clearInterval(this.noShowTimer);
  }

  // --- Réservation client ---

  async create(dto: CreateReservationDto): Promise<ReservationDto> {
    const date = new Date(dto.date);
    const reservation = await this.prisma.$transaction(async (tx) => {
      const restaurantId = await this.lockRestaurant(tx);
      const allocation = await this.allocate(tx, date, dto.howMany);

      return tx.reservation.create({
        data: {
          nameBooker: dto.nameBooker,
          firstNameBooker: dto.firstNameBooker,
          howMany: dto.howMany,
          date,
          restaurantId,
          waiterId: allocation.waiterId,
          tables: { connect: allocation.tables.map(({ id }) => ({ id })) },
        },
        include: RESERVATION_WITH_TABLES,
      });
    });

    return this.publish(RESERVATION_EVENTS.CREATED, reservation);
  }

  async findAll(): Promise<ReservationDto[]> {
    const reservations = await this.prisma.reservation.findMany({
      orderBy: { date: 'asc' },
      include: RESERVATION_WITH_TABLES,
    });
    return reservations.map(toReservationDto);
  }

  async findOne(id: string): Promise<ReservationDto> {
    return toReservationDto(await this.findReservation(this.prisma, id));
  }

  /**
   * Modification d'une réservation par un serveur, tant que les clients ne
   * sont pas installés. Les tables sont réattribuées seulement si la date ou
   * le nombre de personnes change, selon la disponibilité du nouveau créneau.
   */
  async update(id: string, dto: UpdateReservationDto): Promise<ReservationDto> {
    const now = new Date();

    const reservation = await this.prisma.$transaction(async (tx) => {
      await this.lockRestaurant(tx);
      const current = await this.findReservation(tx, id);
      if (current.status !== ReservationStatus.CONFIRMED) {
        this.throwInvalidStatus();
      }

      const date = dto.date === undefined ? current.date : new Date(dto.date);
      const howMany = dto.howMany ?? current.howMany;
      const dateChanged = date.getTime() !== current.date.getTime();
      if (dateChanged && date.getTime() < now.getTime()) {
        throw new BadRequestException({
          code: RESERVATION_ERROR_CODES.PAST_DATE,
          message: RESERVATION_ERROR_MESSAGES.PAST_DATE,
        });
      }

      const data: Prisma.ReservationUpdateInput = {
        nameBooker: dto.nameBooker,
        firstNameBooker: dto.firstNameBooker,
        howMany,
        date,
      };

      if (dateChanged || howMany !== current.howMany) {
        const allocation = await this.allocate(tx, date, howMany, current.id);
        data.waiter = allocation.waiterId
          ? { connect: { id: allocation.waiterId } }
          : { disconnect: true };
        data.tables = {
          set: allocation.tables.map(({ id: t }) => ({ id: t })),
        };
      }

      return tx.reservation.update({
        where: { id },
        data,
        include: RESERVATION_WITH_TABLES,
      });
    });

    return this.publish(RESERVATION_EVENTS.UPDATED, reservation);
  }

  /**
   * Annulation par un serveur, tant que les clients ne sont pas installés :
   * les tables redeviennent disponibles pour ce créneau.
   */
  async remove(id: string): Promise<{ id: string }> {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.findReservation(tx, id);
      if (current.status !== ReservationStatus.CONFIRMED) {
        this.throwInvalidStatus();
      }
      await tx.reservation.delete({ where: { id } });
    });

    this.events.emit('reservations', RESERVATION_EVENTS.DELETED, { id });
    this.tableAvailability.notifyChange();
    return { id };
  }

  // --- Salle (serveur) ---

  /** Les clients sont arrivés : réservation installée, tables occupées. */
  async seat(id: string): Promise<ReservationDto> {
    const now = new Date();
    const { reservation, tables } = await this.prisma.$transaction(
      async (tx) => {
        const current = await this.findReservation(tx, id);
        if (
          !canBeSeated(
            { ...current, status: reservationStatusFromDb(current.status) },
            now,
          )
        ) {
          this.throwInvalidStatus();
        }

        const updated = await tx.reservation.update({
          where: { id },
          data: { status: ReservationStatus.SEATED, seatedAt: now },
          include: RESERVATION_WITH_TABLES,
        });
        const occupied = await this.tablesService.setOccupied(
          tx,
          updated.tables.map(({ id: tableId }) => tableId),
          true,
        );
        return { reservation: updated, tables: occupied };
      },
    );

    this.tablesService.publishTables(tables);
    return this.publish(RESERVATION_EVENTS.UPDATED, reservation);
  }

  /** Les clients sont partis : réservation terminée, tables libérées. */
  async complete(id: string): Promise<ReservationDto> {
    const { reservation, tables } = await this.prisma.$transaction(
      async (tx) => {
        const current = await this.findReservation(tx, id);
        if (current.status !== ReservationStatus.SEATED) {
          this.throwInvalidStatus();
        }

        const updated = await tx.reservation.update({
          where: { id },
          data: { status: ReservationStatus.COMPLETED },
          include: RESERVATION_WITH_TABLES,
        });
        const freed = await this.tablesService.setOccupied(
          tx,
          updated.tables.map(({ id: tableId }) => tableId),
          false,
        );
        return { reservation: updated, tables: freed };
      },
    );

    this.tablesService.publishTables(tables);
    return this.publish(RESERVATION_EVENTS.UPDATED, reservation);
  }

  /** Clients sans réservation installés directement sur des tables libres. */
  async createWalkIn(dto: CreateWalkInDto): Promise<ReservationDto> {
    const now = new Date();
    const { reservation, tables } = await this.prisma.$transaction(
      async (tx) => {
        const restaurantId = await this.lockRestaurant(tx);
        const { freeTables, reservationsByWaiter } =
          await this.tablesService.findFreeTables(tx, now, dto.howMany, {
            now,
          });

        const chosen = freeTables.filter(({ id }) => dto.tableIds.includes(id));
        const capacity = chosen.reduce(
          (total, table) => total + table.maxNumberOfGuests,
          0,
        );
        if (chosen.length !== dto.tableIds.length || capacity < dto.howMany) {
          throw new ConflictException({
            code: RESERVATION_ERROR_CODES.TABLES_NOT_FREE,
            message: RESERVATION_ERROR_MESSAGES.TABLES_NOT_FREE,
          });
        }

        const created = await tx.reservation.create({
          data: {
            nameBooker: WALK_IN_NAME,
            firstNameBooker: '—',
            howMany: dto.howMany,
            date: now,
            seatedAt: now,
            status: ReservationStatus.SEATED,
            restaurantId,
            waiterId: pickResponsibleWaiter(chosen, reservationsByWaiter),
            tables: { connect: chosen.map(({ id }) => ({ id })) },
          },
          include: RESERVATION_WITH_TABLES,
        });
        const occupied = await this.tablesService.setOccupied(
          tx,
          dto.tableIds,
          true,
        );
        return { reservation: created, tables: occupied };
      },
    );

    this.tablesService.publishTables(tables);
    return this.publish(RESERVATION_EVENTS.CREATED, reservation);
  }

  /** Clients non arrivés 1 h après l'heure : réservation absente, tables rendues. */
  async markNoShows(now = new Date()): Promise<number> {
    const late = await this.prisma.reservation.findMany({
      where: {
        status: ReservationStatus.CONFIRMED,
        date: { lt: new Date(now.getTime() - NO_SHOW_DELAY_MS) },
      },
      select: { id: true },
    });

    for (const { id } of late) {
      const reservation = await this.prisma.reservation.update({
        where: { id },
        data: { status: ReservationStatus.NO_SHOW },
        include: RESERVATION_WITH_TABLES,
      });
      this.publish(RESERVATION_EVENTS.UPDATED, reservation);
    }
    return late.length;
  }

  // --- Interne ---

  private async allocate(
    tx: Db,
    date: Date,
    howMany: number,
    excludeReservationId?: string,
  ) {
    const { freeTables, reservationsByWaiter } =
      await this.tablesService.findFreeTables(tx, date, howMany, {
        excludeReservationId,
      });
    const allocation = allocateTables(
      freeTables,
      howMany,
      reservationsByWaiter,
    );
    if (!allocation) {
      throw new ConflictException({
        code: RESERVATION_ERROR_CODES.NO_TABLES_AVAILABLE,
        message: RESERVATION_ERROR_MESSAGES.NO_TABLES_AVAILABLE,
      });
    }
    return allocation;
  }

  /** Verrou : une seule attribution de tables à la fois. */
  private async lockRestaurant(tx: Db): Promise<string> {
    const restaurant = await tx.restaurant.findFirst({ select: { id: true } });
    if (!restaurant) {
      throw new NotFoundException('Aucun restaurant trouvé');
    }
    await tx.$queryRaw`SELECT "id" FROM "Restaurant" WHERE "id" = ${restaurant.id} FOR UPDATE`;
    return restaurant.id;
  }

  private async findReservation(db: Db, id: string) {
    const reservation = await db.reservation.findUnique({
      where: { id },
      include: RESERVATION_WITH_TABLES,
    });
    if (!reservation) {
      throw new NotFoundException('Réservation introuvable');
    }
    return reservation;
  }

  private throwInvalidStatus(): never {
    throw new ConflictException({
      code: RESERVATION_ERROR_CODES.INVALID_STATUS,
      message: RESERVATION_ERROR_MESSAGES.INVALID_STATUS,
    });
  }

  private publish(
    type: string,
    reservation: Parameters<typeof toReservationDto>[0],
  ): ReservationDto {
    const dto = toReservationDto(reservation);
    this.events.emit('reservations', type, dto);
    this.tableAvailability.notifyChange();
    return dto;
  }
}
