import type { ReservationDto } from '@web-temps-reel/shared';
import type { Reservation } from '../../generated/prisma/client';
import { reservationStatusFromDb } from '../realtime/status.mapper';

/** Sélection Prisma nécessaire pour construire un ReservationDto. */
export const RESERVATION_WITH_TABLES = {
  tables: { select: { id: true } },
} as const;

export function toReservationDto(
  reservation: Reservation & { tables: { id: string }[] },
): ReservationDto {
  return {
    id: reservation.id,
    nameBooker: reservation.nameBooker,
    firstNameBooker: reservation.firstNameBooker,
    howMany: reservation.howMany,
    date: reservation.date,
    status: reservationStatusFromDb(reservation.status),
    waiterId: reservation.waiterId,
    tableIds: reservation.tables.map(({ id }) => id),
    seatedAt: reservation.seatedAt,
  };
}
