import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import {
  RESERVATION_ERROR_CODES,
  RESERVATION_EVENTS,
  type SseEvent,
  RESERVATION_ERROR_MESSAGES,
} from '@web-temps-reel/shared';
import { Subject } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateReservationDto,
  UpdateReservationDto,
} from '@web-temps-reel/shared';
import {
  reservationOverlapWindow,
  selectTablesForReservation,
  TableCapacity,
} from '../tables/table-allocation';
import { TableAvailabilityNotifier } from '../tables/table-availability.notifier';

export { selectTablesForReservation };

@Injectable()
export class ReservationService {
  private readonly events$ = new Subject<SseEvent>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly tableAvailability: TableAvailabilityNotifier,
  ) {}

  async create(createReservationDto: CreateReservationDto) {
    const reservation = await this.prisma.$transaction(async (tx) => {
      const restaurant = await tx.restaurant.findFirst({
        select: { id: true },
      });

      if (!restaurant) {
        throw new NotFoundException('Aucun restaurant trouvé');
      }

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

    this.emit(RESERVATION_EVENTS.CREATED, reservation);
    this.tableAvailability.notifyChange();
    return reservation;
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

    this.emit(RESERVATION_EVENTS.UPDATED, reservation);
    if (allocationChanged) {
      this.tableAvailability.notifyChange();
    }
    return reservation;
  }

  async remove(id: string) {
    const reservation = await this.prisma.reservation.delete({
      where: {
        id,
      },
    });

    this.emit(RESERVATION_EVENTS.DELETED, {
      id: reservation.id,
    });
    this.tableAvailability.notifyChange();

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
    const { start, end } = reservationOverlapWindow(date);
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

  private emit(type: string, data: unknown) {
    this.events$.next({ type, data });
  }
}
