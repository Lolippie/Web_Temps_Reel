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
