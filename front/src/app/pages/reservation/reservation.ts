
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject, input } from '@angular/core';
import { Subscription } from 'rxjs';
import {
  ReservationDto,
  reservationListSchema,
} from '@web-temps-reel/shared';
import { ReservationService } from '../../services/reservation';


@Component({
  selector: 'app-reservation',
  imports: [CommonModule],
  templateUrl: './reservation.html',
  styleUrl: './reservation.css',
})
export class Reservation implements OnInit, OnDestroy {
  private readonly reservationService = inject(ReservationService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private subscriptions = new Subscription();

  /** N'affiche que les réservations du jour. */
  readonly todayOnly = input(false);

  reservations: ReservationDto[] = [];
  isLoading = false;
  errorMessage = '';

  ngOnInit(): void {
    this.loadReservations();
    this.listenToEvents();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.reservationService.closeEvents();
  }

  /** Réservations affichées, triées par date (filtrées sur aujourd'hui si demandé). */
  get displayedReservations(): ReservationDto[] {
    const list = this.todayOnly()
      ? this.reservations.filter((reservation) => this.isToday(new Date(reservation.date)))
      : this.reservations;

    return [...list].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }

  get totalReservations(): number {
    return this.displayedReservations.length;
  }

  get totalGuests(): number {
    return this.displayedReservations.reduce(
      (total, reservation) => total + reservation.howMany,
      0
    );
  }

  private isToday(date: Date): boolean {
    const now = new Date();
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    );
  }

  private listenToEvents(): void {
    this.reservationService.listenToEvents();

    this.subscriptions.add(
      this.reservationService.reservationCreated$.subscribe((reservation) => {
        if (!this.reservations.some((r) => r.id === reservation.id)) {
          this.reservations = [...this.reservations, reservation];
          this.changeDetectorRef.markForCheck();
        }
      })
    );

    this.subscriptions.add(
      this.reservationService.reservationUpdated$.subscribe((updated) => {
        this.reservations = this.reservations.map((r) =>
          r.id === updated.id ? updated : r
        );
        this.changeDetectorRef.markForCheck();
      })
    );

    this.subscriptions.add(
      this.reservationService.reservationDeleted$.subscribe((id) => {
        this.reservations = this.reservations.filter((r) => r.id !== id);
        this.changeDetectorRef.markForCheck();
      })
    );

    this.subscriptions.add(
      this.reservationService.reconnect$.subscribe(() => {
        this.loadReservations(false);
      })
    );
  }

  private loadReservations(showLoader = true): void {
    this.isLoading = showLoader;
    this.errorMessage = '';

    this.subscriptions.add(
      this.reservationService.getReservations().subscribe({
        next: (body) => {
          const result = reservationListSchema.safeParse(body);

          if (result.success) {
            this.reservations = result.data;
          } else {
            console.error('Réponse invalide', result.error.issues);
            this.errorMessage = 'Les données reçues sont invalides.';
          }

          this.isLoading = false;
          this.changeDetectorRef.markForCheck();
        },
        error: () => {
          this.isLoading = false;
          this.errorMessage =
            'Impossible de charger les réservations pour le moment.';
          this.changeDetectorRef.markForCheck();
        },
      })
    );
  }
}
