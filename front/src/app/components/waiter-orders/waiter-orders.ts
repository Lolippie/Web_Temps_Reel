import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ORDER_TAKING_STEPS,
  menuCategoryLabels,
  orderItemStatusLabels,
  type MenuItem,
  type OrderDraftLine,
  type OrderItemDto,
  type RestaurantMenuOptions,
  type UserDto,
  type MenuCategory,
  type OrderTakingStepKey,
} from '@web-temps-reel/shared';
import { OrdersService } from '../../services/orders';
import { ReservationService } from '../../services/reservation';
import { RestaurantService } from '../../services/restaurant';
import { TablesService } from '../../services/tables';

/**
 * Prise de commande par le serveur : il choisit une réservation installée
 * (donc ses tables), les plats et leurs quantités, et peut retirer des
 * ingrédients. Il suit ensuite l'avancement en cuisine (SSE) et sert les plats.
 */
@Component({
  selector: 'app-waiter-orders',
  imports: [DatePipe, FormsModule, NgTemplateOutlet],
  templateUrl: './waiter-orders.html',
  styleUrl: './waiter-orders.css',
})
export class WaiterOrders implements OnInit, OnDestroy {
  private readonly ordersService = inject(OrdersService);
  private readonly reservationService = inject(ReservationService);
  private readonly tablesService = inject(TablesService);
  private readonly restaurantService = inject(RestaurantService);

  readonly waiter = input.required<UserDto>();
  /** Réservation présélectionnée depuis le plan de salle. */
  readonly reservationId = input<string | null>(null);

  readonly categoryLabels = menuCategoryLabels;
  readonly statusLabels = orderItemStatusLabels;
  readonly menu = signal<RestaurantMenuOptions | null>(null);

  // --- Étapes : boissons + entrées, plats, desserts, puis récapitulatif ---
  readonly steps: ReadonlyArray<{ key: OrderTakingStepKey; label: string }> = [
    ...ORDER_TAKING_STEPS.map(({ key, label }) => ({ key, label })),
    { key: 'summary', label: 'Récapitulatif' },
  ];
  readonly stepIndex = signal(0);
  readonly currentStep = computed(() => this.steps[this.stepIndex()]);
  readonly isSummary = computed(() => this.currentStep().key === 'summary');

  /** Catégories du menu de l'étape courante. */
  readonly menuSections = computed(() => {
    const menu = this.menu();
    const step = ORDER_TAKING_STEPS[this.stepIndex()];
    return menu && step
      ? step.categories.map((category) => ({ category, items: menu[category] }))
      : [];
  });

  /** Lignes saisies, regroupées par étape (pour la barre d'étapes et le récapitulatif). */
  readonly linesByStep = computed(() =>
    ORDER_TAKING_STEPS.map((step) => ({
      key: step.key,
      label: step.label,
      lines: this.lines().filter((line) =>
        (step.categories as readonly MenuCategory[]).includes(line.category),
      ),
    })),
  );
  readonly currentStepLines = computed(
    () => this.linesByStep()[this.stepIndex()]?.lines ?? [],
  );

  readonly selectedReservationId = signal('');
  readonly lines = signal<OrderDraftLine[]>([]);
  readonly sending = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  private nextKey = 1;

  private readonly tableNumbers = computed(
    () => new Map(this.tablesService.tables().map(({ id, number }) => [id, number])),
  );

  /** Réservations installées, celles du serveur en premier. */
  readonly seatedReservations = computed(() =>
    this.reservationService
      .reservations()
      .filter(({ status }) => status === 'seated')
      .map((reservation) => ({
        reservation,
        label: `${reservation.tableIds
          .map((id) => `T${this.tableNumbers().get(id) ?? '?'}`)
          .join(', ')} · ${reservation.firstNameBooker} ${reservation.nameBooker} (${reservation.howMany} pers.)`,
        mine: reservation.waiterId === this.waiter().id,
      }))
      .sort((a, b) => Number(b.mine) - Number(a.mine) || a.label.localeCompare(b.label)),
  );

  readonly orders = computed(() =>
    [...this.ordersService.orders()].sort(
      (a, b) =>
        Number(b.waiterId === this.waiter().id) - Number(a.waiterId === this.waiter().id) ||
        a.createdAt.getTime() - b.createdAt.getTime(),
    ),
  );

  constructor() {
    effect(() => {
      const id = this.reservationId();
      if (id) untracked(() => this.selectedReservationId.set(id));
    });
  }

  ngOnInit(): void {
    this.ordersService.connect();
    this.reservationService.connect();
    this.tablesService.connect();
    this.restaurantService.getRestaurant().subscribe({
      next: (restaurant) => this.menu.set(restaurant.menuOptions),
      error: () => this.error.set('Impossible de charger le menu.'),
    });
  }

  ngOnDestroy(): void {
    this.ordersService.disconnect();
    this.reservationService.disconnect();
    this.tablesService.disconnect();
  }

  categoryLabel(category: MenuCategory): string {
    return menuCategoryLabels[category];
  }

  goToStep(index: number): void {
    this.stepIndex.set(Math.min(Math.max(index, 0), this.steps.length - 1));
  }

  addLine(category: MenuCategory, item: MenuItem): void {
    this.lines.update((lines) => [
      ...lines,
      {
        key: this.nextKey++,
        category,
        name: item.name,
        quantity: 1,
        ingredients: item.ingredients,
        removedIngredients: [],
      },
    ]);
  }

  removeLine(key: number): void {
    this.lines.update((lines) => lines.filter((line) => line.key !== key));
  }

  setQuantity(key: number, quantity: number): void {
    this.lines.update((lines) =>
      lines.map((line) =>
        line.key === key ? { ...line, quantity: Math.max(1, Math.floor(quantity) || 1) } : line,
      ),
    );
  }

  toggleIngredient(key: number, ingredient: string): void {
    this.lines.update((lines) =>
      lines.map((line) =>
        line.key !== key
          ? line
          : {
              ...line,
              removedIngredients: line.removedIngredients.includes(ingredient)
                ? line.removedIngredients.filter((removed) => removed !== ingredient)
                : [...line.removedIngredients, ingredient],
            },
      ),
    );
  }

  send(): void {
    this.sending.set(true);
    this.message.set('');
    this.error.set('');

    this.ordersService
      .createOrder({
        reservationId: this.selectedReservationId(),
        waiterId: this.waiter().id,
        items: this.lines().map(({ category, name, quantity, removedIngredients }) => ({
          category,
          name,
          quantity,
          removedIngredients,
        })),
      })
      .subscribe({
        next: () => {
          this.message.set('Commande envoyée en cuisine.');
          this.lines.set([]);
          this.stepIndex.set(0);
          this.sending.set(false);
        },
        error: (error: unknown) => {
          const body = error instanceof HttpErrorResponse ? error.error : null;
          this.error.set(typeof body?.message === 'string' ? body.message : 'Envoi impossible.');
          this.sending.set(false);
        },
      });
  }

  serve(item: OrderItemDto): void {
    this.ordersService.updateItemStatus(item.id, 'served').subscribe({
      error: () => this.error.set('Impossible de marquer ce plat comme servi.'),
    });
  }
}
