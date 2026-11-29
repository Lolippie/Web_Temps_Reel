import { z } from 'zod';
import { guestOrderSchema } from './restaurant.schema';

export const RESERVATION_ERROR_CODES = {
  NO_TABLES_AVAILABLE: 'RESERVATION_NO_TABLES_AVAILABLE',
} as const;

export const RESERVATION_ERROR_MESSAGES = {
  NO_TABLES_AVAILABLE:
    'Aucune combinaison de tables disponible pour cette date et cette heure (maximum 3 tables).',
} as const;

export const createReservationSchema = z.object({
  nameBooker: z.string(),
  firstNameBooker: z.string().trim().min(1),
  howMany: z.number().int().positive(),
  date: z.coerce.date(),
  guestOrders: z.array(guestOrderSchema),
}).superRefine((reservation, context) => {
  if (reservation.guestOrders.length !== reservation.howMany) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Une commande doit être fournie pour chaque couvert.',
      path: ['guestOrders'],
    });
  }
});

export const reservationSchema = createReservationSchema.extend({
  id: z.string(),
});

export const reservationListSchema = z.array(reservationSchema);

export const reservationDeletedSchema = z.object({
  id: z.string(),
});

export const updateReservationSchema = z.object({
  nameBooker: z.string().optional(),
  firstNameBooker: z.string().trim().min(1).optional(),
  howMany: z.number().int().positive().optional(),
  date: z.coerce.date().optional(),
  guestOrders: z.array(guestOrderSchema).optional(),
});

export type ReservationDto = z.output<typeof reservationSchema>;
export type CreateReservationDto = z.input<typeof createReservationSchema>;
export type UpdateReservationDto = z.input<typeof updateReservationSchema>;