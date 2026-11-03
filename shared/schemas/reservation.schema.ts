import { z } from 'zod';

export const createReservationSchema = z.object({
  nameBooker: z.string(),
  howMany: z.number(),
  date: z.coerce.date(),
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
  howMany: z.number().optional(),
  date: z.coerce.date().optional(),
});

export type ReservationDto = z.output<typeof reservationSchema>;
export type CreateReservationDto = z.input<typeof createReservationSchema>;
export type UpdateReservationDto = z.input<typeof updateReservationSchema>;