/** Premier et dernier créneau de réservation, en minutes depuis minuit. */
export const RESERVATION_FIRST_SLOT_MINUTES = 11 * 60;
export const RESERVATION_LAST_SLOT_MINUTES = 21 * 60 + 30;
export const RESERVATION_SLOT_STEP_MINUTES = 15;

const pad = (value: number) => String(value).padStart(2, '0');

/** Date locale au format des champs `<input type="date">` : "2026-12-01". */
export function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Heure locale au format des créneaux : "19:30". */
export function formatLocalTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Date locale construite à partir d'un jour ("2026-12-01") et d'une heure ("19:30"). */
export function toLocalDateTime(day: string, time: string): Date {
  return new Date(`${day}T${time}:00`);
}

/**
 * Créneaux de réservation d'un jour, toutes les 15 minutes de 11h00 à 21h30.
 * Pour aujourd'hui, seuls les créneaux à venir sont proposés.
 */
export function reservationTimeSlots(day: string, now: Date): string[] {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const start =
    day === formatLocalDate(now)
      ? Math.max(
          RESERVATION_FIRST_SLOT_MINUTES,
          Math.ceil(nowMinutes / RESERVATION_SLOT_STEP_MINUTES) * RESERVATION_SLOT_STEP_MINUTES,
        )
      : RESERVATION_FIRST_SLOT_MINUTES;

  const slots: string[] = [];
  for (
    let minutes = start;
    minutes <= RESERVATION_LAST_SLOT_MINUTES;
    minutes += RESERVATION_SLOT_STEP_MINUTES
  ) {
    slots.push(`${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`);
  }
  return slots;
}
