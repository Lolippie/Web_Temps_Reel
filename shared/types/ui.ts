import type { MenuCategory } from '../schemas/restaurant.schema';

/** Onglets du board serveur. */
export type WaiterTab = 'floor' | 'orders' | 'today' | 'all';

/** Ligne de commande en cours de saisie par le serveur. */
export interface OrderDraftLine {
  key: number;
  category: MenuCategory;
  name: string;
  quantity: number;
  /** Ingrédients du plat, pour proposer leur retrait. */
  ingredients: string[];
  removedIngredients: string[];
}

/** Étapes de la prise de commande : boissons + entrées, plats, puis desserts. */
export const ORDER_TAKING_STEPS = [
  { key: 'starters', label: 'Boissons & entrées', categories: ['drink', 'starter'] },
  { key: 'mains', label: 'Plats', categories: ['mainCourse'] },
  { key: 'desserts', label: 'Desserts', categories: ['dessert'] },
] as const satisfies ReadonlyArray<{ key: string; label: string; categories: readonly MenuCategory[] }>;

export type OrderTakingStepKey = (typeof ORDER_TAKING_STEPS)[number]['key'] | 'summary';

/** Niveau du plan de salle du serveur : ses tables, puis le reste de la salle. */
export type FloorLevelKey = 'mine' | 'others';
