import { z } from 'zod';

export const UserRole = {
  CLIENT: 'client',
  WAITER: 'waiter',
  COOK: 'cook',
  MANAGER: 'manager'
} as const;

export const userRoleSchema = z.enum([
  UserRole.CLIENT,
  UserRole.WAITER,
  UserRole.COOK,
]);

export const createUserSchema = z.object({
  role: userRoleSchema,
  name: z.string().min(1),
});

export const userSchema = createUserSchema.extend({
  id: z.string().uuid(),
});

export type UserRole = z.infer<typeof userRoleSchema>;
export type UserDto = z.infer<typeof userSchema>;
export type CreateUserDto = z.infer<typeof createUserSchema>;