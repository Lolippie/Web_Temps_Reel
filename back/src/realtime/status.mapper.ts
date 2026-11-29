import type {
  OrderItemStatus,
  ReservationStatus,
} from '@web-temps-reel/shared';
import {
  OrderItemStatus as DbOrderItemStatus,
  ReservationStatus as DbReservationStatus,
} from '../../generated/prisma/client';

/** Correspondance statuts shared (minuscules) <-> enums Prisma (majuscules). */
const RESERVATION_TO_DB: Record<ReservationStatus, DbReservationStatus> = {
  confirmed: DbReservationStatus.CONFIRMED,
  seated: DbReservationStatus.SEATED,
  completed: DbReservationStatus.COMPLETED,
  no_show: DbReservationStatus.NO_SHOW,
};

const ORDER_ITEM_TO_DB: Record<OrderItemStatus, DbOrderItemStatus> = {
  todo: DbOrderItemStatus.TODO,
  in_progress: DbOrderItemStatus.IN_PROGRESS,
  ready: DbOrderItemStatus.READY,
  served: DbOrderItemStatus.SERVED,
};

const invert = <K extends string, V extends string>(
  record: Record<K, V>,
): Record<V, K> =>
  Object.fromEntries(
    Object.entries(record).map(([key, value]) => [value, key]),
  ) as Record<V, K>;

const RESERVATION_FROM_DB = invert(RESERVATION_TO_DB);
const ORDER_ITEM_FROM_DB = invert(ORDER_ITEM_TO_DB);

export const reservationStatusToDb = (status: ReservationStatus) =>
  RESERVATION_TO_DB[status];
export const reservationStatusFromDb = (status: DbReservationStatus) =>
  RESERVATION_FROM_DB[status];
export const orderItemStatusToDb = (status: OrderItemStatus) =>
  ORDER_ITEM_TO_DB[status];
export const orderItemStatusFromDb = (status: DbOrderItemStatus) =>
  ORDER_ITEM_FROM_DB[status];

/** Réservations qui peuvent encore bloquer des tables. */
export const ACTIVE_RESERVATION_STATUSES: DbReservationStatus[] = [
  DbReservationStatus.CONFIRMED,
  DbReservationStatus.SEATED,
];
