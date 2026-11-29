import { Prisma } from '../../generated/prisma/client';

/** Durée d'occupation d'une table autour de l'heure de réservation. */
export const RESERVATION_DURATION_MS = 90 * 60 * 1000;
export const MAX_TABLES_PER_RESERVATION = 3;

export type TableCapacity = Pick<Prisma.TableModel, 'id' | 'maxNumberOfGuests'>;

/** Fenêtre pendant laquelle une réservation existante bloque une table. */
export function reservationOverlapWindow(date: Date): {
  start: Date;
  end: Date;
} {
  return {
    start: new Date(date.getTime() - RESERVATION_DURATION_MS),
    end: new Date(date.getTime() + RESERVATION_DURATION_MS),
  };
}

/**
 * Cherche la plus petite combinaison de tables (au plus 3) pouvant accueillir
 * le groupe, en minimisant le nombre de places perdues.
 */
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
