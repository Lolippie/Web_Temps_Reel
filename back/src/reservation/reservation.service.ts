import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import {
  RESERVATION_ERROR_CODES,
  RESERVATION_ERROR_MESSAGES,
  menuCategoryKeys,
  menuCategoryLabels,
  restaurantMenuOptionsSchema,
} from '@web-temps-reel/shared';
import { Subject } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { UpdateReservationDto } from './dto/update-reservation.dto';

const RESERVATION_DURATION_MS = 90 * 60 * 1000;
const MAX_TABLES_PER_RESERVATION = 3;

type TableCapacity = Pick<Prisma.TableModel, 'id' | 'maxNumberOfGuests'>;

export function selectTablesForReservation(
  tables: TableCapacity[],
  guestCount: number,
): TableCapacity[] | null {
  for (
    let tableCount = 1;
    tableCount <= MAX_TABLES_PER_RESERVATION;
    tableCount++
  ) {
    let bestCombination: TableCapacity[] | null = null;
    let bestCapacity = Number.POSITIVE_INFINITY;

    const search = (
      start: number,
      selected: TableCapacity[],
      capacity: number,
    ) => {
      if (selected.length === tableCount) {
        if (capacity >= guestCount && capacity < bestCapacity) {
          bestCombination = selected;
          bestCapacity = capacity;
        }
        return;
      }

      for (let index = start; index < tables.length; index++) {
        search(
          index + 1,
          [...selected, tables[index]],
          capacity + tables[index].maxNumberOfGuests,
        );
      }
    };

    search(0, [], 0);
    if (bestCombination) {
      return bestCombination;
    }
  }

  return null;
}

@Injectable()
export class ReservationService {
  private readonly events$ = new Subject<any>();

  constructor(private readonly prisma: PrismaService) {}

  async create(createReservationDto: CreateReservationDto) {
    return this.prisma.$transaction(async (tx) => {
      const restaurant = await tx.restaurant.findFirst({
        select: { id: true, menuOptions: true },
      });

      if (!restaurant) {
        throw new NotFoundException('Aucun restaurant trouvé');
      }

      this.validateGuestOrders(
        createReservationDto.guestOrders,
        restaurant.menuOptions,
      );

      await tx.$queryRaw`SELECT "id" FROM "Restaurant" WHERE "id" = ${restaurant.id} FOR UPDATE`;

      const tables = await this.findAvailableTables(
        tx,
        restaurant.id,
        createReservationDto.date,
        createReservationDto.howMany,
      );

      return tx.reservation.create({
        data: {
          ...createReservationDto,
          restaurantId: restaurant.id,
          tables: {
            connect: tables.map(({ id }) => ({ id })),
          },
        },
      });
    });
  }

  findAll() {
    return this.prisma.reservation.findMany({
      orderBy: {
        id: 'asc',
      },
    });
  }

  getLength() {
    return this.prisma.reservation.count();
  }

  findOne(id: string) {
    return this.prisma.reservation.findUnique({
      where: {
        id,
      },
    });
  }

  async update(id: string, updateReservationDto: UpdateReservationDto) {
    const allocationChanged =
      updateReservationDto.date !== undefined ||
      updateReservationDto.howMany !== undefined;

    const reservation = allocationChanged
      ? await this.prisma.$transaction(async (tx) => {
          const reservationForLock = await tx.reservation.findUnique({
            where: { id },
          });

          if (!reservationForLock) {
            throw new NotFoundException('Réservation introuvable');
          }

          await tx.$queryRaw`SELECT "id" FROM "Restaurant" WHERE "id" = ${reservationForLock.restaurantId} FOR UPDATE`;

          const currentReservation = await tx.reservation.findUnique({
            where: { id },
          });
          if (!currentReservation) {
            throw new NotFoundException('Réservation introuvable');
          }

          const date = updateReservationDto.date ?? currentReservation.date;
          const howMany =
            updateReservationDto.howMany ?? currentReservation.howMany;
          const tables = await this.findAvailableTables(
            tx,
            currentReservation.restaurantId,
            date,
            howMany,
            currentReservation.id,
          );

          return tx.reservation.update({
            where: { id },
            data: {
              ...updateReservationDto,
              tables: {
                set: tables.map(({ id: tableId }) => ({ id: tableId })),
              },
            },
          });
        })
      : await this.prisma.reservation.update({
          where: { id },
          data: updateReservationDto,
        });

    this.emit('reservation-updated', reservation);
    return reservation;
  }

  async remove(id: string) {
    const reservation = await this.prisma.reservation.delete({
      where: {
        id,
      },
    });

    this.emit('reservation-deleted', {
      id: reservation.id,
    });

    return reservation;
  }

  getEvents() {
    return this.events$.asObservable();
  }

  private async findAvailableTables(
    tx: Prisma.TransactionClient,
    restaurantId: string,
    date: Date,
    howMany: number,
    excludeReservationId?: string,
  ): Promise<TableCapacity[]> {
    const start = new Date(date.getTime() - RESERVATION_DURATION_MS);
    const end = new Date(date.getTime() + RESERVATION_DURATION_MS);
    const availableTables = await tx.table.findMany({
      where: {
        restaurantId,
        reservations: {
          none: {
            date: { gt: start, lt: end },
            ...(excludeReservationId
              ? { id: { not: excludeReservationId } }
              : {}),
          },
        },
      },
      select: {
        id: true,
        maxNumberOfGuests: true,
      },
    });

    const selectedTables = selectTablesForReservation(availableTables, howMany);
    if (!selectedTables) {
      throw new ConflictException({
        code: RESERVATION_ERROR_CODES.NO_TABLES_AVAILABLE,
        message: RESERVATION_ERROR_MESSAGES.NO_TABLES_AVAILABLE,
      });
    }

    return selectedTables;
  }

  private validateGuestOrders(
    guestOrders: CreateReservationDto['guestOrders'],
    menuOptions: unknown,
  ): void {
    const parsedMenu = restaurantMenuOptionsSchema.safeParse(menuOptions);
    if (!parsedMenu.success) {
      throw new Error('Les options du menu du restaurant sont invalides.');
    }

    for (const [guestIndex, order] of guestOrders.entries()) {
      for (const category of menuCategoryKeys) {
        const options = parsedMenu.data[category];
        const choice = order[category];
        if (options.length > 0 && !choice) {
          throw new BadRequestException(
            `Le choix « ${menuCategoryLabels[category]} » du couvert ${guestIndex + 1} est requis.`,
          );
        }
        if (choice && !options.includes(choice)) {
          throw new BadRequestException(
            `Le choix « ${menuCategoryLabels[category]} » du couvert ${guestIndex + 1} est indisponible.`,
          );
        }
      }
    }
  }

  private emit(type: string, data: unknown) {
    this.events$.next({ type, data });
  }
}
