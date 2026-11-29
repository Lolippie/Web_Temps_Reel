/** Événement envoyé sur un flux SSE : `type` devient le nom de l'événement. */
export interface SseEvent<T = unknown> {
  type: string;
  data: T;
}

/** Événements SSE émis sur GET /reservation/events. */
export const RESERVATION_EVENTS = {
  CREATED: 'reservation-created',
  UPDATED: 'reservation-updated',
  DELETED: 'reservation-deleted',
} as const;

/** Canaux d'événements temps réel côté back (un flux SSE par canal). */
export type RealtimeChannel = 'reservations' | 'tables' | 'users' | 'orders';
