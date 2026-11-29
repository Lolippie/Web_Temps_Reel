import type { ReservationStatus } from '../schemas/reservation.schema';

const MINUTE = 60 * 1000;

/** À partir de ce nombre de personnes, le groupe est considéré comme grand. */
export const LARGE_GROUP_MIN_GUESTS = 6;
/** Durée d'occupation des tables une fois les clients installés. */
export const LARGE_GROUP_DURATION_MS = 120 * MINUTE;
export const SMALL_GROUP_DURATION_MS = 90 * MINUTE;
/** Délai d'attente d'un client en retard avant de le passer absent. */
export const NO_SHOW_DELAY_MS = 60 * MINUTE;
/** Une table est « réservée bientôt » dans les 30 minutes avant la réservation. */
export const RESERVED_SOON_MS = 30 * MINUTE;
/** Fenêtre (avant l'heure) pendant laquelle on peut installer une réservation. */
export const SEAT_EARLY_MS = RESERVED_SOON_MS;

/** Le plus long blocage possible : sert à borner les recherches en base. */
export const MAX_BLOCKING_DURATION_MS = Math.max(LARGE_GROUP_DURATION_MS, SMALL_GROUP_DURATION_MS);

export function stayDurationMs(howMany: number): number {
  return howMany >= LARGE_GROUP_MIN_GUESTS ? LARGE_GROUP_DURATION_MS : SMALL_GROUP_DURATION_MS;
}

export interface TimedReservation {
  date: Date;
  howMany: number;
  status: ReservationStatus;
  seatedAt: Date | null;
}

export interface TimeWindow {
  start: Date;
  end: Date;
}

/** Une réservation confirmée dont le client n'est pas venu dans l'heure. */
export function isLate(reservation: TimedReservation, now: Date): boolean {
  return (
    reservation.status === 'confirmed' &&
    now.getTime() > reservation.date.getTime() + NO_SHOW_DELAY_MS
  );
}

/**
 * Période pendant laquelle une réservation bloque ses tables, ou null si elle
 * n'en bloque plus (terminée, absente, ou client toujours pas arrivé après 1 h).
 * - Confirmée : de l'heure de réservation jusqu'à la fin du repas prévu.
 * - Installée : de l'installation jusqu'à la fin du repas prévu, et au moins
 *   tant que le serveur n'a pas libéré la table.
 */
export function blockingWindow(reservation: TimedReservation, now: Date): TimeWindow | null {
  const duration = stayDurationMs(reservation.howMany);

  if (reservation.status === 'confirmed') {
    if (isLate(reservation, now)) return null;
    return {
      start: reservation.date,
      end: new Date(reservation.date.getTime() + duration),
    };
  }

  if (reservation.status === 'seated') {
    const start = reservation.seatedAt ?? reservation.date;
    const plannedEnd = start.getTime() + duration;
    return { start, end: new Date(Math.max(plannedEnd, now.getTime())) };
  }

  return null;
}

/** Créneau demandé par une nouvelle réservation. */
export function requestedWindow(date: Date, howMany: number): TimeWindow {
  return { start: date, end: new Date(date.getTime() + stayDurationMs(howMany)) };
}

export function windowsOverlap(a: TimeWindow, b: TimeWindow): boolean {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime();
}

/** Peut-on installer cette réservation maintenant ? */
export function canBeSeated(reservation: TimedReservation, now: Date): boolean {
  return (
    reservation.status === 'confirmed' &&
    now.getTime() >= reservation.date.getTime() - SEAT_EARLY_MS &&
    !isLate(reservation, now)
  );
}
