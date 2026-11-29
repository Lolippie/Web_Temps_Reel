import { z } from 'zod';

export const UserRole = {
  CLIENT: 'client',
  WAITER: 'waiter',
  COOK: 'cook',
  MANAGER: 'manager',
} as const;

export type UserRole = (typeof UserRole)[keyof typeof UserRole];

/** Rôles du personnel que le manager peut enregistrer. */
export const staffRoleSchema = z.enum([UserRole.WAITER, UserRole.COOK]);
export type StaffRole = z.infer<typeof staffRoleSchema>;

export const staffRoleLabels: Record<StaffRole, string> = {
  waiter: 'Serveur',
  cook: 'Cuisinier',
};

export const createUserSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  role: staffRoleSchema,
});

export const userSchema = createUserSchema.extend({
  id: z.string().uuid(),
});

export const userListSchema = z.array(userSchema);

export const userDeletedSchema = z.object({
  id: z.string(),
});

/** Événements SSE émis sur GET /user/events. */
export const USER_EVENTS = {
  CREATED: 'user-created',
  DELETED: 'user-deleted',
} as const;

export type UserDto = z.infer<typeof userSchema>;
export type CreateUserDto = z.infer<typeof createUserSchema>;
