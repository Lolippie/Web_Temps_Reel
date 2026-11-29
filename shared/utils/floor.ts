import type { ReservationDto } from '../schemas/reservation.schema';
import type { TableDto, TableFloorState } from '../schemas/table.schema';
import { isLate, RESERVED_SOON_MS } from './reservation-timing';

export interface TableFloorInfo {
  state: TableFloorState;
  /** Réservation installée (occupée) ou à venir (réservée bientôt). */
  reservation: ReservationDto | null;
}

/**
 * État d'une table sur le plan de salle :
 * - occupée : une réservation y est installée (ou la table est marquée occupée) ;
 * - réservée bientôt : une réservation confirmée commence dans les 30 minutes
 *   (ou a commencé, client attendu jusqu'à 1 h de retard) ;
 * - libre sinon.
 */
export function getTableFloorInfo(
  table: TableDto,
  reservations: ReservationDto[],
  now: Date,
): TableFloorInfo {
  const onTable = reservations.filter((reservation) => reservation.tableIds.includes(table.id));

  const seated = onTable.find((reservation) => reservation.status === 'seated');
  if (seated || table.occupied) {
    return { state: 'occupied', reservation: seated ?? null };
  }

  const upcoming = onTable
    .filter(
      (reservation) =>
        reservation.status === 'confirmed' &&
        !isLate(reservation, now) &&
        reservation.date.getTime() - now.getTime() <= RESERVED_SOON_MS,
    )
    .sort((a, b) => a.date.getTime() - b.date.getTime())[0];

  if (upcoming) {
    return { state: 'reserved-soon', reservation: upcoming };
  }

  return { state: 'free', reservation: null };
}

export const tableFloorStateLabels: Record<TableFloorState, string> = {
  free: 'Libre',
  occupied: 'Occupée',
  'reserved-soon': 'Réservée bientôt',
};
