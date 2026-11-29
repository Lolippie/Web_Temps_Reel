import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, OnDestroy, signal } from '@angular/core';
import {
  KITCHEN_POLL_INTERVAL_MS,
  kitchenCategoryOrder,
  menuCategoryLabels,
  orderItemStatusLabels,
  type OrderDto,
  type OrderItemStatus,
  type UserDto,
} from '@web-temps-reel/shared';
import { Subscription, switchMap, timer } from 'rxjs';
import { OrdersService } from '../../services/orders';

/**
 * Board cuisinier : toutes les lignes de commande des types de plats qui lui
 * sont assignés, rafraîchies en short polling (toutes les 30 s).
 */
@Component({
  selector: 'app-kitchen-board',
  imports: [DatePipe],
  templateUrl: './kitchen-board.html',
  styleUrl: './kitchen-board.css',
})
export class KitchenBoard implements OnDestroy {
  private readonly ordersService = inject(OrdersService);

  readonly cook = input.required<UserDto>();

  readonly categoryLabels = menuCategoryLabels;
  readonly statusLabels = orderItemStatusLabels;
  readonly pollSeconds = KITCHEN_POLL_INTERVAL_MS / 1000;

  readonly orders = signal<OrderDto[]>([]);
  readonly lastUpdate = signal<Date | null>(null);
  readonly error = signal('');
  readonly busyItem = signal<string | null>(null);

  /** Une colonne par type de plat du cuisinier (entrée, plat, dessert, boisson). */
  readonly columns = computed(() => {
    const categories = kitchenCategoryOrder.filter((category) =>
      this.cook().categories.includes(category),
    );
    return categories.map((category) => ({
      category,
      items: this.orders().flatMap((order) =>
        order.items
          .filter((item) => item.category === category)
          .map((item) => ({ item, order })),
      ),
    }));
  });

  private polling?: Subscription;

  constructor() {
    // (Re)démarre le short polling quand le profil change.
    effect(() => {
      const cookId = this.cook().id;
      this.polling?.unsubscribe();
      this.polling = timer(0, KITCHEN_POLL_INTERVAL_MS)
        .pipe(switchMap(() => this.ordersService.getKitchenOrders(cookId)))
        .subscribe({
          next: (orders) => this.applyOrders(orders),
          error: () => this.error.set('Impossible de récupérer les commandes.'),
        });
    });
  }

  ngOnDestroy(): void {
    this.polling?.unsubscribe();
  }

  refresh(): void {
    this.ordersService.getKitchenOrders(this.cook().id).subscribe({
      next: (orders) => this.applyOrders(orders),
      error: () => this.error.set('Impossible de récupérer les commandes.'),
    });
  }

  setStatus(itemId: string, status: OrderItemStatus): void {
    this.busyItem.set(itemId);
    this.ordersService.updateItemStatus(itemId, status).subscribe({
      next: () => {
        this.busyItem.set(null);
        this.refresh();
      },
      error: () => {
        this.busyItem.set(null);
        this.error.set('Mise à jour impossible (la ligne a peut-être déjà changé).');
        this.refresh();
      },
    });
  }

  private applyOrders(orders: OrderDto[]): void {
    this.orders.set(orders);
    this.lastUpdate.set(new Date());
    this.error.set('');
  }
}
