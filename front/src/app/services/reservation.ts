import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  RESERVATION_EVENTS,
  reservationDeletedSchema,
  reservationListSchema,
  reservationSchema,
  type CreateReservationDto,
  type CreateWalkInDto,
  type ReservationDto,
  type UpdateReservationDto,
} from '@web-temps-reel/shared';

/**
 * Réservations synchronisées en temps réel : chargement HTTP puis mises à
 * jour en SSE (GET /reservation/events). Connexion partagée entre les
 * composants qui appellent connect() / disconnect().
 */
@Injectable({ providedIn: 'root' })
export class ReservationService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/reservation';

  private eventSource?: EventSource;
  private hasConnectedOnce = false;
  private consumers = 0;

  private readonly state = signal<ReservationDto[]>([]);
  readonly reservations = this.state.asReadonly();
  readonly loading = signal(false);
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

  createReservation(reservation: CreateReservationDto): Observable<ReservationDto> {
    return this.http.post<unknown>(this.apiUrl, reservation).pipe(map(this.parse));
  }

  updateReservation(id: string, reservation: UpdateReservationDto): Observable<ReservationDto> {
    return this.http.patch<unknown>(`${this.apiUrl}/${id}`, reservation).pipe(map(this.parse));
  }

  deleteReservation(id: string): Observable<unknown> {
    return this.http.delete<unknown>(`${this.apiUrl}/${id}`);
  }

  /** Clients arrivés : la réservation est installée, ses tables occupées. */
  seat(id: string): Observable<ReservationDto> {
    return this.http.post<unknown>(`${this.apiUrl}/${id}/seat`, {}).pipe(map(this.parse));
  }

  /** Clients partis : les tables sont libérées. */
  complete(id: string): Observable<ReservationDto> {
    return this.http.post<unknown>(`${this.apiUrl}/${id}/complete`, {}).pipe(map(this.parse));
  }

  /** Clients sans réservation installés sur des tables libres. */
  createWalkIn(walkIn: CreateWalkInDto): Observable<ReservationDto> {
    return this.http.post<unknown>(`${this.apiUrl}/walk-in`, walkIn).pipe(map(this.parse));
  }

  private readonly parse = (body: unknown) => reservationSchema.parse(body);

  private load(): void {
    this.loading.set(true);
    this.error.set('');

    this.http.get<unknown>(this.apiUrl).subscribe({
      next: (body) => {
        const result = reservationListSchema.safeParse(body);
        if (result.success) {
          this.state.set(result.data);
        } else {
          console.error('Réservations invalides', result.error.issues);
          this.error.set('Les données reçues sont invalides.');
        }
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Impossible de charger les réservations pour le moment.');
        this.loading.set(false);
      },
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
      const result = reservationSchema.safeParse(parseJson(event));
      if (!result.success) return;
      const reservation = result.data;
      this.state.update((list) =>
        list.some(({ id }) => id === reservation.id)
          ? list.map((existing) => (existing.id === reservation.id ? reservation : existing))
          : [...list, reservation],
      );
    };

    this.eventSource.addEventListener(RESERVATION_EVENTS.CREATED, upsert);
    this.eventSource.addEventListener(RESERVATION_EVENTS.UPDATED, upsert);
    this.eventSource.addEventListener(RESERVATION_EVENTS.DELETED, (event) => {
      const result = reservationDeletedSchema.safeParse(parseJson(event));
      if (result.success) {
        this.state.update((list) => list.filter(({ id }) => id !== result.data.id));
      }
    });
  }
}

function parseJson(event: Event): unknown {
  try {
    return JSON.parse((event as MessageEvent).data);
  } catch {
    return null;
  }
}
