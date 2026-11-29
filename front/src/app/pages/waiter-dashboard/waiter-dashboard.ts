import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import type { UserDto, WaiterTab } from '@web-temps-reel/shared';
import { ChatWindow } from '../../components/chat-window/chat-window';
import { ProfileSelector } from '../../components/profile-selector/profile-selector';
import { TableFloor } from '../../components/table-floor/table-floor';
import { WaiterOrders } from '../../components/waiter-orders/waiter-orders';
import { OrdersService } from '../../services/orders';
import { Reservation } from '../reservation/reservation';

@Component({
  selector: 'app-waiter-dashboard',
  imports: [ChatWindow, ProfileSelector, Reservation, TableFloor, WaiterOrders],
  templateUrl: './waiter-dashboard.html',
  styleUrl: './waiter-dashboard.css',
})
export class WaiterDashboard implements OnInit, OnDestroy {
  private readonly ordersService = inject(OrdersService);

  readonly waiter = signal<UserDto | null>(null);
  readonly tab = signal<WaiterTab>('floor');
  /** Réservation choisie depuis le plan de salle pour prendre la commande. */
  readonly orderReservationId = signal<string | null>(null);

  /** Plats prêts en cuisine pour les commandes de ce serveur. */
  readonly readyCount = computed(() => {
    const waiterId = this.waiter()?.id;
    return this.ordersService
      .orders()
      .filter((order) => order.waiterId === waiterId)
      .flatMap((order) => order.items)
      .filter((item) => item.status === 'ready').length;
  });

  ngOnInit(): void {
    this.ordersService.connect();
  }

  ngOnDestroy(): void {
    this.ordersService.disconnect();
  }

  openOrder(reservationId: string): void {
    this.orderReservationId.set(reservationId);
    this.tab.set('orders');
  }
}
