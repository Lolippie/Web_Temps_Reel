import { z } from 'zod';

export const menuCategoryKeys = ['drink', 'starter', 'mainCourse', 'dessert'] as const;

export const menuCategorySchema = z.enum(menuCategoryKeys);

export const menuCategoryLabels: Record<(typeof menuCategoryKeys)[number], string> = {
  drink: 'Boisson',
  starter: 'Entrée',
  mainCourse: 'Plat',
  dessert: 'Dessert',
};

/** Ordre d'affichage côté cuisine : entrée, plat, dessert, boisson. */
export const kitchenCategoryOrder = ['starter', 'mainCourse', 'dessert', 'drink'] as const;

/**
 * Plat (ou boisson) du menu, avec ses ingrédients que le serveur peut retirer
 * (allergies...). Les anciens menus stockés en simples chaînes restent lisibles.
 */
export const menuItemSchema = z.preprocess(
  (value) => (typeof value === 'string' ? { name: value, ingredients: [] } : value),
  z.object({
    name: z.string().trim().min(1),
    ingredients: z.array(z.string().trim().min(1)),
  }),
);

const menuChoicesSchema = z.array(menuItemSchema);

export const restaurantMenuOptionsSchema = z.object({
  drink: menuChoicesSchema,
  starter: menuChoicesSchema,
  mainCourse: menuChoicesSchema,
  dessert: menuChoicesSchema,
});

export const restaurantSchema = z.object({
  id: z.string(),
  menuOptions: restaurantMenuOptionsSchema,
});

export const updateRestaurantSchema = z.object({
  menuOptions: restaurantMenuOptionsSchema,
});

export type MenuCategory = z.infer<typeof menuCategorySchema>;
export type MenuItem = z.output<typeof menuItemSchema>;
export type RestaurantMenuOptions = z.output<typeof restaurantMenuOptionsSchema>;
export type RestaurantDto = z.output<typeof restaurantSchema>;
export type UpdateRestaurantDto = z.output<typeof updateRestaurantSchema>;
