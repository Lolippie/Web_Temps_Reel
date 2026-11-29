import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  isOrderActive,
  ORDER_EVENTS,
  orderListSchema,
  orderSchema,
  type CreateOrderDto,
  type OrderDto,
  type OrderItemStatus,
} from '@web-temps-reel/shared';

/**
 * Commandes en cours côté serveurs : chargement HTTP puis suivi en SSE
 * (GET /order/events) — nouvelles commandes et lignes prêtes en cuisine.
 */
@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/order';

  private eventSource?: EventSource;
  private hasConnectedOnce = false;
  private consumers = 0;

  private readonly state = signal<OrderDto[]>([]);
  readonly orders = this.state.asReadonly();
  readonly error = signal('');

  connect(): void {
    this.consumers++;
    if (this.consumers > 1) return;

    this.load();
    this.listenToEvents();
  }

  disconnect(): void {
    this.consumers = Math.max(0, this.consumers - 1);
    if (this.consumers > 0) return;

    this.eventSource?.close();
    this.eventSource = undefined;
    this.hasConnectedOnce = false;
  }

  createOrder(order: CreateOrderDto): Observable<OrderDto> {
    return this.http.post<unknown>(this.apiUrl, order).pipe(map((body) => orderSchema.parse(body)));
  }

  updateItemStatus(itemId: string, status: OrderItemStatus): Observable<OrderDto> {
    return this.http
      .patch<unknown>(`${this.apiUrl}/items/${itemId}`, { status })
      .pipe(map((body) => orderSchema.parse(body)));
  }

  /** Board cuisinier : lignes de ses types de plats (appelé en short polling). */
  getKitchenOrders(cookId: string): Observable<OrderDto[]> {
    return this.http
      .get<unknown>(`${this.apiUrl}/kitchen`, { params: new HttpParams().set('cookId', cookId) })
      .pipe(map((body) => orderListSchema.parse(body)));
  }

  private load(): void {
    this.error.set('');
    this.http.get<unknown>(this.apiUrl).subscribe({
      next: (body) => {
        const result = orderListSchema.safeParse(body);
        if (result.success) this.state.set(result.data);
        else this.error.set('Les commandes reçues sont invalides.');
      },
      error: () => this.error.set('Impossible de charger les commandes.'),
    });
  }

  private listenToEvents(): void {
    if (typeof EventSource === 'undefined') return;

    this.eventSource = new EventSource(`${this.apiUrl}/events`);
    this.eventSource.onopen = () => {
      if (this.hasConnectedOnce) this.load();
      this.hasConnectedOnce = true;
    };

    const upsert = (event: Event) => {
      let json: unknown = null;
      try {
        json = JSON.parse((event as MessageEvent).data);
      } catch {
        return;
      }
      const result = orderSchema.safeParse(json);
      if (!result.success) return;

      const order = result.data;
      this.state.update((list) => {
        const others = list.filter(({ id }) => id !== order.id);
        // Une commande entièrement servie quitte la liste.
        return isOrderActive(order)
          ? [...others, order].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          : others;
      });
    };

    this.eventSource.addEventListener(ORDER_EVENTS.CREATED, upsert);
    this.eventSource.addEventListener(ORDER_EVENTS.UPDATED, upsert);
  }
}
