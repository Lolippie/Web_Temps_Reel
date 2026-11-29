import { z } from 'zod';
import { menuCategorySchema } from './restaurant.schema';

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

/** Types de plats dont un cuisinier s'occupe (un ou plusieurs). */
export const cookCategoriesSchema = z.array(menuCategorySchema);

export const createUserSchema = z
  .object({
    firstName: z.string().trim().min(1),
    lastName: z.string().trim().min(1),
    role: staffRoleSchema,
    categories: cookCategoriesSchema.default([]),
  })
  .superRefine((user, context) => {
    if (user.role === UserRole.COOK && user.categories.length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Un cuisinier doit être assigné à au moins un type de plat.',
        path: ['categories'],
      });
    }
  })
  // Seuls les cuisiniers ont des types de plats.
  .transform((user) => ({
    ...user,
    categories: user.role === UserRole.COOK ? [...new Set(user.categories)] : [],
  }));

export const updateCookCategoriesSchema = z.object({
  categories: cookCategoriesSchema.min(1),
});

export const userSchema = z.object({
  id: z.string().uuid(),
  firstName: z.string(),
  lastName: z.string(),
  role: staffRoleSchema,
  categories: cookCategoriesSchema,
});

export const userListSchema = z.array(userSchema);

export const userDeletedSchema = z.object({
  id: z.string(),
});

/** Événements SSE émis sur GET /user/events. */
export const USER_EVENTS = {
  CREATED: 'user-created',
  UPDATED: 'user-updated',
  DELETED: 'user-deleted',
} as const;

export type UserDto = z.infer<typeof userSchema>;
export type CreateUserDto = z.input<typeof createUserSchema>;
export type ParsedCreateUserDto = z.output<typeof createUserSchema>;
export type UpdateCookCategoriesDto = z.infer<typeof updateCookCategoriesSchema>;
