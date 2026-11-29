import { z } from 'zod';

export const menuCategoryKeys = [
  'drink',
  'starter',
  'mainCourse',
  'dessert',
] as const;

export const menuCategoryLabels: Record<(typeof menuCategoryKeys)[number], string> = {
  drink: 'Boisson',
  starter: 'Entrée',
  mainCourse: 'Plat',
  dessert: 'Dessert',
};

const menuChoicesSchema = z.array(z.string().trim().min(1));

export const restaurantMenuOptionsSchema = z.object({
  drink: menuChoicesSchema,
  starter: menuChoicesSchema,
  mainCourse: menuChoicesSchema,
  dessert: menuChoicesSchema,
});

export const guestOrderSchema = z.object({
  drink: z.string().nullable(),
  starter: z.string().nullable(),
  mainCourse: z.string().nullable(),
  dessert: z.string().nullable(),
});

export const restaurantSchema = z.object({
  id: z.string(),
  menuOptions: restaurantMenuOptionsSchema,
});

export const updateRestaurantSchema = z.object({
  menuOptions: restaurantMenuOptionsSchema,
});

export type MenuCategory = (typeof menuCategoryKeys)[number];
export type RestaurantMenuOptions = z.infer<typeof restaurantMenuOptionsSchema>;
export type GuestOrder = z.infer<typeof guestOrderSchema>;
export type RestaurantDto = z.infer<typeof restaurantSchema>;
export type UpdateRestaurantDto = z.infer<typeof updateRestaurantSchema>;
