import type {
  AllocatableTable,
  TableAllocation,
  TableCapacity,
} from '../schemas/table.schema';

export const MAX_TABLES_PER_RESERVATION = 3;

/**
 * Cherche la plus petite combinaison de tables (au plus 3) pouvant accueillir
 * le groupe, en minimisant le nombre de places perdues.
 */
export function selectTablesForReservation<T extends TableCapacity>(
  tables: T[],
  guestCount: number,
): T[] | null {
  for (let tableCount = 1; tableCount <= MAX_TABLES_PER_RESERVATION; tableCount++) {
    let bestCombination: T[] | null = null;
    let bestCapacity = Number.POSITIVE_INFINITY;

    const search = (start: number, selected: T[], capacity: number) => {
      if (selected.length === tableCount) {
        if (capacity >= guestCount && capacity < bestCapacity) {
          bestCombination = selected;
          bestCapacity = capacity;
        }
        return;
      }

      for (let index = start; index < tables.length; index++) {
        search(index + 1, [...selected, tables[index]], capacity + tables[index].maxNumberOfGuests);
      }
    };

    search(0, [], 0);
    if (bestCombination) {
      return bestCombination;
    }
  }

  return null;
}

/**
 * Serveur responsable d'un ensemble de tables : celui qui en a le plus.
 * Égalité : celui qui a le moins de réservations sur le créneau.
 */
export function pickResponsibleWaiter(
  tables: AllocatableTable[],
  reservationsByWaiter: ReadonlyMap<string, number> = new Map(),
): string | null {
  const tableCount = new Map<string, number>();
  for (const { waiterId } of tables) {
    if (waiterId) tableCount.set(waiterId, (tableCount.get(waiterId) ?? 0) + 1);
  }

  let best: string | null = null;
  for (const [waiterId, count] of tableCount) {
    if (
      best === null ||
      count > tableCount.get(best)! ||
      (count === tableCount.get(best)! &&
        (reservationsByWaiter.get(waiterId) ?? 0) < (reservationsByWaiter.get(best) ?? 0))
    ) {
      best = waiterId;
    }
  }
  return best;
}

/**
 * Attribue des tables à une réservation :
 * 1. on essaie d'abord la zone du serveur qui a le plus de tables libres
 *    (égalité : le moins de réservations sur le créneau), puis le suivant... ;
 * 2. les tables sans serveur viennent en dernier ;
 * 3. en dernier recours, on mélange les zones.
 * Le serveur responsable est celui qui a le plus de tables dans la réservation.
 */
export function allocateTables(
  freeTables: AllocatableTable[],
  guestCount: number,
  reservationsByWaiter: ReadonlyMap<string, number> = new Map(),
): TableAllocation | null {
  const zones = new Map<string, AllocatableTable[]>();
  const unassigned: AllocatableTable[] = [];
  for (const table of freeTables) {
    if (table.waiterId) {
      zones.set(table.waiterId, [...(zones.get(table.waiterId) ?? []), table]);
    } else {
      unassigned.push(table);
    }
  }

  const rankedZones = [...zones.entries()].sort(
    ([waiterA, tablesA], [waiterB, tablesB]) =>
      tablesB.length - tablesA.length ||
      (reservationsByWaiter.get(waiterA) ?? 0) - (reservationsByWaiter.get(waiterB) ?? 0),
  );

  for (const [waiterId, tables] of rankedZones) {
    const selected = selectTablesForReservation(tables, guestCount);
    if (selected) return { tables: selected, waiterId };
  }

  const selectedUnassigned = selectTablesForReservation(unassigned, guestCount);
  if (selectedUnassigned) return { tables: selectedUnassigned, waiterId: null };

  const mixed = selectTablesForReservation(freeTables, guestCount);
  if (!mixed) return null;
  return { tables: mixed, waiterId: pickResponsibleWaiter(mixed, reservationsByWaiter) };
}
