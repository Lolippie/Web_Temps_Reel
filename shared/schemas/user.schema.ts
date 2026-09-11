import { z } from 'zod';

export const userSchema = z.object({
  role:z.enum(["manager", "waiter", "cook"]),
  password: z.string().min(8),
  name: z.string().min(1),
});

export type CreateUserDto = z.infer<typeof userSchema>;