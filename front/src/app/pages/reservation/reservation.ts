import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import { reservationStatusLabels, type ReservationDto } from '@web-temps-reel/shared';
import { ReservationEditForm } from '../../components/reservation-edit-form/reservation-edit-form';
import { ReservationService } from '../../services/reservation';
import { StaffService } from '../../services/staff';
import { TablesService } from '../../services/tables';

@Component({
  selector: 'app-reservation',
  imports: [DatePipe, ReservationEditForm],
  templateUrl: './reservation.html',
  styleUrl: './reservation.css',
})
export class Reservation implements OnInit, OnDestroy {
  private readonly reservationService = inject(ReservationService);
  private readonly tablesService = inject(TablesService);
  private readonly staffService = inject(StaffService);

  /** N'affiche que les réservations du jour. */
  readonly todayOnly = input(false);
  /** Le serveur peut modifier ou annuler les réservations pas encore installées. */
  readonly manageable = input(false);

  readonly statusLabels = reservationStatusLabels;
  readonly editingId = signal<string | null>(null);
  readonly busyId = signal<string | null>(null);
  readonly actionMessage = signal('');
  readonly actionError = signal('');
  readonly isLoading = this.reservationService.loading;
  readonly errorMessage = this.reservationService.error;

  /** Réservations affichées, triées par date (filtrées sur aujourd'hui si demandé). */
  readonly displayedReservations = computed(() => {
    const list = this.todayOnly()
      ? this.reservationService.reservations().filter(({ date }) => isToday(date))
      : this.reservationService.reservations();
    return [...list].sort((a, b) => a.date.getTime() - b.date.getTime());
  });

  readonly totalReservations = computed(() => this.displayedReservations().length);
  readonly totalGuests = computed(() =>
    this.displayedReservations().reduce((total, { howMany }) => total + howMany, 0),
  );

  private readonly tableNumbers = computed(
    () => new Map(this.tablesService.tables().map(({ id, number }) => [id, number])),
  );
  private readonly waiterNames = computed(
    () =>
      new Map(
        this.staffService.users().map(({ id, firstName, lastName }) => [id, `${firstName} ${lastName}`]),
      ),
  );

  ngOnInit(): void {
    this.reservationService.connect();
    this.tablesService.connect();
    this.staffService.connect();
  }

  ngOnDestroy(): void {
    this.reservationService.disconnect();
    this.tablesService.disconnect();
    this.staffService.disconnect();
  }

  /** Seules les réservations confirmées (clients pas encore installés) se modifient. */
  canManage(reservation: ReservationDto): boolean {
    return this.manageable() && reservation.status === 'confirmed';
  }

  startEdit(reservation: ReservationDto): void {
    this.clearMessages();
    this.editingId.set(reservation.id);
  }

  onEditClosed(message: string | null): void {
    this.editingId.set(null);
    if (message) this.actionMessage.set(message);
  }

  cancelReservation(reservation: ReservationDto): void {
    const label = `${reservation.firstNameBooker} ${reservation.nameBooker} (${reservation.howMany} pers.)`;
    if (!confirm(`Annuler la réservation de ${label} ?`)) return;

    this.clearMessages();
    this.busyId.set(reservation.id);
    this.reservationService.deleteReservation(reservation.id).subscribe({
      next: () => {
        this.busyId.set(null);
        if (this.editingId() === reservation.id) this.editingId.set(null);
        this.actionMessage.set(`Réservation de ${label} annulée.`);
      },
      error: (error: unknown) => {
        const body = error instanceof HttpErrorResponse ? error.error : null;
        this.busyId.set(null);
        this.actionError.set(
          typeof body?.message === 'string' ? body.message : 'Annulation impossible pour le moment.',
        );
      },
    });
  }

  private clearMessages(): void {
    this.actionMessage.set('');
    this.actionError.set('');
  }

  tablesOf(reservation: ReservationDto): string {
    const numbers = reservation.tableIds
      .map((id) => this.tableNumbers().get(id))
      .filter((number) => number !== undefined)
      .sort((a, b) => a - b);
    return numbers.length > 0 ? numbers.map((number) => `T${number}`).join(', ') : '—';
  }

  waiterOf(reservation: ReservationDto): string {
    return (reservation.waiterId && this.waiterNames().get(reservation.waiterId)) || '—';
  }
}

function isToday(date: Date): boolean {
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}
