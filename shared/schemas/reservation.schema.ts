import { z } from 'zod';

export const RESERVATION_ERROR_CODES = {
  NO_TABLES_AVAILABLE: 'RESERVATION_NO_TABLES_AVAILABLE',
  INVALID_STATUS: 'RESERVATION_INVALID_STATUS',
  TABLES_NOT_FREE: 'RESERVATION_TABLES_NOT_FREE',
  PAST_DATE: 'RESERVATION_PAST_DATE',
} as const;

export const RESERVATION_ERROR_MESSAGES = {
  NO_TABLES_AVAILABLE:
    'Aucune combinaison de tables disponible pour cette date et cette heure (maximum 3 tables).',
  INVALID_STATUS: 'Cette action n’est pas possible pour le statut actuel de la réservation.',
  TABLES_NOT_FREE: 'Ces tables ne sont pas libres ou n’ont pas assez de places.',
  PAST_DATE: 'Cette date et cette heure sont déjà passées.',
} as const;

/** Cycle de vie d'une réservation. */
export const reservationStatusSchema = z.enum(['confirmed', 'seated', 'completed', 'no_show']);

export const reservationStatusLabels: Record<ReservationStatus, string> = {
  confirmed: 'Confirmée',
  seated: 'Installée',
  completed: 'Terminée',
  no_show: 'Absente',
};

/** Nom utilisé pour les clients installés sans réservation. */
export const WALK_IN_NAME = 'Sans réservation';

export const createReservationSchema = z.object({
  nameBooker: z.string().trim().min(1),
  firstNameBooker: z.string().trim().min(1),
  howMany: z.number().int().positive(),
  date: z.coerce.date(),
});

/** Clients sans réservation installés directement par un serveur. */
export const createWalkInSchema = z.object({
  howMany: z.number().int().positive(),
  tableIds: z.array(z.string()).min(1).max(3),
});

export const reservationSchema = createReservationSchema.extend({
  id: z.string(),
  status: reservationStatusSchema,
  /** Serveur qui a le plus de tables dans la réservation. */
  waiterId: z.string().nullable(),
  tableIds: z.array(z.string()),
  seatedAt: z.coerce.date().nullable(),
});

export const reservationListSchema = z.array(reservationSchema);

export const reservationDeletedSchema = z.object({
  id: z.string(),
});

export const updateReservationSchema = createReservationSchema.partial();

export type ReservationStatus = z.infer<typeof reservationStatusSchema>;
export type ReservationDto = z.output<typeof reservationSchema>;
export type CreateReservationDto = z.input<typeof createReservationSchema>;
export type UpdateReservationDto = z.input<typeof updateReservationSchema>;
export type CreateWalkInDto = z.infer<typeof createWalkInSchema>;
