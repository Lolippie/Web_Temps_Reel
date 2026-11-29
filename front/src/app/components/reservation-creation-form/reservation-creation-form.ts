import { ChangeDetectorRef, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { debounceTime, distinctUntilChanged, of, Subject, Subscription, switchMap } from 'rxjs';

import {
  CreateReservationDto,
  RESERVATION_ERROR_CODES,
  RESERVATION_ERROR_MESSAGES,
  ReservationDto,
  TableAvailabilityDto,
} from '@web-temps-reel/shared';
import { ReservationService } from '../../services/reservation';
import { TableAvailabilityService } from '../../services/table-availability';

type AvailabilityCriteria = { date: Date; howMany: number };

@Component({
  selector: 'app-reservation-creation-form',
  imports: [DatePipe, FormsModule],
  templateUrl: './reservation-creation-form.html',
  styleUrl: './reservation-creation-form.css',
})
export class ReservationCreationForm implements OnInit, OnDestroy {
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly reservationService = inject(ReservationService);
  private readonly tableAvailabilityService = inject(TableAvailabilityService);
  private readonly subscriptions = new Subscription();
  private readonly availabilityCriteria$ = new Subject<AvailabilityCriteria | null>();

  nameBooker = '';
  firstNameBooker = '';
  howMany = 1;

  // Disponibilité des tables (long polling) pour le créneau et le nombre de personnes
  availability: TableAvailabilityDto | null = null;
  availabilityLoading = false;

  // Date initialisée à aujourd'hui
  today = this.formatDate(new Date());
  date = this.today;

  // Heure initialisée au premier créneau disponible
  time = '';

  // Créneaux disponibles selon la date sélectionnée
  get timeSlots(): string[] {
    const now = new Date();

    const startMinutes =
      this.date === this.today
        ? Math.max(11 * 60, Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15)
        : 11 * 60;

    const endMinutes = 21 * 60 + 30;
    const slots: string[] = [];

    for (let minutes = startMinutes; minutes <= endMinutes; minutes += 15) {
      const hours = Math.floor(minutes / 60);
      const remainingMinutes = minutes % 60;

      slots.push(`${String(hours).padStart(2, '0')}:${String(remainingMinutes).padStart(2, '0')}`);
    }

    return slots;
  }

  isLoading = false;
  errorMessage = '';
  createdReservation: ReservationDto | null = null;

  ngOnInit(): void {
    this.time = this.timeSlots[0] ?? '';
    this.watchAvailability();
    this.refreshAvailability();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  // À appeler lorsque le nombre de personnes change
  onGuestCountChange(): void {
    this.refreshAvailability();
  }

  // À appeler lorsque la date change
  onDateChange(): void {
    const slots = this.timeSlots;

    // Conserver l'heure si elle reste disponible
    if (!slots.includes(this.time)) {
      this.time = slots[0] ?? '';
    }
    this.refreshAvailability();
  }

  // À appeler lorsque l'heure change
  onTimeChange(): void {
    this.refreshAvailability();
  }

  resetForm(): void {
    this.createdReservation = null;
    this.nameBooker = '';
    this.firstNameBooker = '';
    this.howMany = 1;
    this.date = this.today;
    this.time = this.timeSlots[0] ?? '';
    this.errorMessage = '';
    this.refreshAvailability();
  }

  createReservation(): void {
    if (!this.time) {
      this.errorMessage = 'Aucun créneau disponible pour cette date.';
      return;
    }

    const reservation: CreateReservationDto = {
      nameBooker: this.nameBooker,
      firstNameBooker: this.firstNameBooker,
      howMany: this.howMany,
      date: new Date(`${this.date}T${this.time}:00`),
    };

    this.isLoading = true;
    this.errorMessage = '';
    this.createdReservation = null;

    this.reservationService.createReservation(reservation).subscribe({
      next: (createdReservation) => {
        this.createdReservation = createdReservation;
        this.isLoading = false;
        this.refreshAvailability();
        this.changeDetectorRef.markForCheck();
      },
      error: (error) => {
        console.error(error);
        this.errorMessage = this.getErrorMessage(error);
        this.isLoading = false;
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  /** Relance le long polling avec le créneau et le nombre de personnes courants. */
  private refreshAvailability(): void {
    const howMany = Number(this.howMany);
    if (this.createdReservation || !this.time || !Number.isInteger(howMany) || howMany < 1) {
      this.availabilityCriteria$.next(null);
      return;
    }

    this.availabilityCriteria$.next({
      date: new Date(`${this.date}T${this.time}:00`),
      howMany,
    });
  }

  /**
   * À chaque changement de critères, annule le long polling précédent
   * (switchMap) et en démarre un nouveau.
   */
  private watchAvailability(): void {
    this.subscriptions.add(
      this.availabilityCriteria$
        .pipe(
          debounceTime(300),
          distinctUntilChanged(
            (previous, current) =>
              previous?.date.getTime() === current?.date.getTime() &&
              previous?.howMany === current?.howMany,
          ),
          switchMap((criteria) => {
            this.availability = null;
            this.availabilityLoading = criteria !== null;
            this.changeDetectorRef.markForCheck();

            return criteria
              ? this.tableAvailabilityService.watchAvailability(criteria.date, criteria.howMany)
              : of(null);
          }),
        )
        .subscribe((availability) => {
          this.availability = availability;
          this.availabilityLoading = false;
          this.changeDetectorRef.markForCheck();
        }),
    );
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body: unknown = error.error;
      if (
        typeof body === 'object' &&
        body !== null &&
        'code' in body &&
        body.code === RESERVATION_ERROR_CODES.NO_TABLES_AVAILABLE
      ) {
        return RESERVATION_ERROR_MESSAGES.NO_TABLES_AVAILABLE;
      }
    }

    return 'Impossible de créer la réservation.';
  }
}
