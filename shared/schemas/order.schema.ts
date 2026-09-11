import { z } from 'zod';
import { userSchema } from './user.schema';

const mealSchema = z.object({
  name: z.string(),
  quantity: z.number(),
  price: z.number(),
  description: z.string()
})

export const orderSchema = z.object({
  meal: z.array(mealSchema).min(1),
  table: z.number(),
  waiter : userSchema,
  status : z.enum(["validation", "in progress", "ready", "served", "canceled"]),
  date: z.date()
});

export type LoginDto = z.infer<typeof orderSchema>;