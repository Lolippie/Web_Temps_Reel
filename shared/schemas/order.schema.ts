import { z } from 'zod';
import { menuCategorySchema } from './restaurant.schema';

/**
 * Commandes : le serveur choisit une réservation installée (donc ses tables)
 * et les plats commandés. Les cuisiniers récupèrent les lignes de leurs types
 * de plats en short polling ; les serveurs suivent l'avancement en SSE.
 */
export const KITCHEN_POLL_INTERVAL_MS = 30_000;

export const ORDER_ERROR_CODES = {
  RESERVATION_NOT_SEATED: 'ORDER_RESERVATION_NOT_SEATED',
  UNKNOWN_DISH: 'ORDER_UNKNOWN_DISH',
  INVALID_TRANSITION: 'ORDER_INVALID_TRANSITION',
} as const;

/** Avancement d'une ligne de commande. */
export const orderItemStatusSchema = z.enum(['todo', 'in_progress', 'ready', 'served']);

export const orderItemStatusLabels: Record<OrderItemStatus, string> = {
  todo: 'À préparer',
  in_progress: 'En préparation',
  ready: 'Prêt',
  served: 'Servi',
};

/** Transitions autorisées : la cuisine prépare, le serveur sert. */
export const ORDER_ITEM_TRANSITIONS: Record<OrderItemStatus, OrderItemStatus[]> = {
  todo: ['in_progress', 'ready'],
  in_progress: ['ready'],
  ready: ['served'],
  served: [],
};

export const createOrderItemSchema = z.object({
  category: menuCategorySchema,
  name: z.string().trim().min(1),
  quantity: z.number().int().positive().max(50),
  /** Ingrédients retirés (allergies, préférences). */
  removedIngredients: z.array(z.string().trim().min(1)).default([]),
});

export const createOrderSchema = z.object({
  reservationId: z.string(),
  /** Serveur qui prend la commande (profil sélectionné sur le board). */
  waiterId: z.string(),
  items: z.array(createOrderItemSchema).min(1),
});

export const updateOrderItemStatusSchema = z.object({
  status: orderItemStatusSchema,
});

export const kitchenQuerySchema = z.object({
  cookId: z.string(),
});

export const orderItemSchema = z.object({
  id: z.string(),
  category: menuCategorySchema,
  name: z.string(),
  quantity: z.number().int().positive(),
  removedIngredients: z.array(z.string()),
  status: orderItemStatusSchema,
});

export const orderSchema = z.object({
  id: z.string(),
  reservationId: z.string(),
  reservationName: z.string(),
  tableNumbers: z.array(z.number().int()),
  waiterId: z.string().nullable(),
  waiterName: z.string(),
  createdAt: z.coerce.date(),
  items: z.array(orderItemSchema),
});

export const orderListSchema = z.array(orderSchema);

/** Événements SSE émis sur GET /order/events (suivi côté serveurs). */
export const ORDER_EVENTS = {
  CREATED: 'order-created',
  UPDATED: 'order-updated',
} as const;

export type OrderItemStatus = z.infer<typeof orderItemStatusSchema>;
export type CreateOrderItemDto = z.input<typeof createOrderItemSchema>;
export type CreateOrderDto = z.input<typeof createOrderSchema>;
export type ParsedCreateOrderDto = z.output<typeof createOrderSchema>;
export type UpdateOrderItemStatusDto = z.infer<typeof updateOrderItemStatusSchema>;
export type KitchenQuery = z.infer<typeof kitchenQuerySchema>;
export type OrderItemDto = z.infer<typeof orderItemSchema>;
export type OrderDto = z.output<typeof orderSchema>;

/** Une commande est active tant qu'il reste une ligne non servie. */
export function isOrderActive(order: Pick<OrderDto, 'items'>): boolean {
  return order.items.some((item) => item.status !== 'served');
}
