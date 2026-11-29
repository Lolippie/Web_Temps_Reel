
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable, Subject, tap } from 'rxjs';
import {
  ReservationDto,
  reservationDeletedSchema,
  reservationListSchema,
  UpdateReservationDto,
  CreateReservationDto,
  reservationSchema,
} from '@web-temps-reel/shared';

@Injectable({
  providedIn: 'root',
})
export class ReservationService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/reservation';

  private eventSource?: EventSource;
  private hasConnectedOnce = false;

  private readonly reservationCreatedSubject = new Subject<ReservationDto>();
  private readonly reservationUpdatedSubject = new Subject<ReservationDto>();
  private readonly reservationDeletedSubject = new Subject<string>();
  private readonly reconnectSubject = new Subject<void>();

  // Observables accessibles depuis le composant
  reservationCreated$ = this.reservationCreatedSubject.asObservable();
  reservationUpdated$ = this.reservationUpdatedSubject.asObservable();
  reservationDeleted$ = this.reservationDeletedSubject.asObservable();
  reconnect$ = this.reconnectSubject.asObservable();

  // GET : récupérer toutes les réservations
  getReservations(): Observable<unknown> {
    return this.http.get<unknown>(this.apiUrl);
  }

  // GET : récupérer une réservation
  getReservation(id: string): Observable<unknown> {
    return this.http.get<unknown>(`${this.apiUrl}/${id}`);
  }

  // POST : créer une réservation
  createReservation(
    reservation: CreateReservationDto
  ): Observable<ReservationDto> {
    return this.http.post<unknown>(this.apiUrl, reservation).pipe(
      map((body) => reservationSchema.parse(body)),
      tap((created) => this.reservationCreatedSubject.next(created)),
    );
  }

  // PATCH : modifier une réservation
  updateReservation(id: string, reservation: UpdateReservationDto): Observable<ReservationDto> {
    return this.http.patch<unknown>(`${this.apiUrl}/${id}`, reservation).pipe(
      map((body) => reservationSchema.parse(body))
    );
  }
  
  // DELETE : supprimer une réservation
  deleteReservation(id: string): Observable<unknown> {
    return this.http.delete<unknown>(`${this.apiUrl}/${id}`);
  }

  // Connexion SSE
  listenToEvents(): void {
    if (this.eventSource) return;

    this.eventSource = new EventSource(`${this.apiUrl}/events`);

    this.eventSource.onopen = () => {
      if (this.hasConnectedOnce) {
        this.reconnectSubject.next();
      }

      this.hasConnectedOnce = true;
    };

    this.eventSource.addEventListener('reservation-created', (event) => {
      const reservation = this.parseReservation(event);

      if (reservation) {
        this.reservationCreatedSubject.next(reservation);
      }
    });

    this.eventSource.addEventListener('reservation-updated', (event) => {
      const reservation = this.parseReservation(event);

      if (reservation) {
        this.reservationUpdatedSubject.next(reservation);
      }
    });

    this.eventSource.addEventListener('reservation-deleted', (event) => {
      const result = reservationDeletedSchema.safeParse(this.parseJson(event));

      if (result.success) {
        this.reservationDeletedSubject.next(result.data.id);
      }
    });
  }

  private parseJson(event: Event): unknown {
    try {
      return JSON.parse((event as MessageEvent).data);
    } catch {
      return null;
    }
  }

  private parseReservation(event: Event): ReservationDto | null {
    const result = reservationSchema.safeParse(this.parseJson(event));

    if (!result.success) {
      console.error('Événement SSE invalide', result.error.issues);
      return null;
    }

    return result.data;
  }

  // Fermer la connexion SSE
  closeEvents(): void {
    this.eventSource?.close();
    this.eventSource = undefined;
  }

  ngOnDestroy(): void {
    this.closeEvents();
  }
}
