import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Subscription } from 'rxjs';
import {
  formatLocalDate,
  formatLocalTime,
  reservationTimeSlots,
  toLocalDateTime,
  type ReservationDto,
  type TableAvailabilityDto,
  type UpdateReservationDto,
} from '@web-temps-reel/shared';
import { ReservationService } from '../../services/reservation';
import { TableAvailabilityService } from '../../services/table-availability';

/** Délai avant de vérifier la disponibilité pendant la saisie. */
const AVAILABILITY_DEBOUNCE_MS = 300;

/**
 * Modification d'une réservation confirmée par un serveur : nom, nombre de
 * personnes, date et heure. La disponibilité du nouveau créneau est suivie en
 * direct (long polling), sans compter les tables actuelles de la réservation.
 */
@Component({
  selector: 'app-reservation-edit-form',
  imports: [DatePipe, FormsModule],
  templateUrl: './reservation-edit-form.html',
  styleUrl: './reservation-edit-form.css',
})
export class ReservationEditForm implements OnInit {
  private readonly reservationService = inject(ReservationService);
  private readonly availabilityService = inject(TableAvailabilityService);

  readonly reservation = input.required<ReservationDto>();
  /** Fermeture du formulaire : message de succès, ou null si abandon. */
  readonly closed = output<string | null>();

  readonly today = formatLocalDate(new Date());
  readonly nameBooker = signal('');
  readonly firstNameBooker = signal('');
  readonly howMany = signal(1);
  readonly day = signal('');
  readonly time = signal('');

  readonly availability = signal<TableAvailabilityDto | null>(null);
  readonly saving = signal(false);
  readonly error = signal('');

  /** Créneaux du jour choisi ; l'heure actuelle de la réservation reste proposée. */
  readonly timeSlots = computed(() => {
    const slots = reservationTimeSlots(this.day(), new Date());
    const original = this.reservation().date;
    const originalTime = formatLocalTime(original);
    return this.day() === formatLocalDate(original) && !slots.includes(originalTime)
      ? [originalTime, ...slots].sort()
      : slots;
  });

  /** Champs réellement modifiés : seuls ceux-là sont envoyés. */
  readonly changes = computed<UpdateReservationDto>(() => {
    const current = this.reservation();
    const changes: UpdateReservationDto = {};
    const nameBooker = this.nameBooker().trim();
    const firstNameBooker = this.firstNameBooker().trim();
    const howMany = Number(this.howMany());

    if (nameBooker !== current.nameBooker) changes.nameBooker = nameBooker;
    if (firstNameBooker !== current.firstNameBooker) changes.firstNameBooker = firstNameBooker;
    if (howMany !== current.howMany) changes.howMany = howMany;
    if (this.time()) {
      const date = toLocalDateTime(this.day(), this.time());
      if (date.getTime() !== current.date.getTime()) changes.date = date;
    }
    return changes;
  });

  readonly hasChanges = computed(() => Object.keys(this.changes()).length > 0);
  /** Nouveau créneau ou nouveau nombre de personnes : les tables seront réattribuées. */
  readonly slotChanged = computed(
    () => this.changes().date !== undefined || this.changes().howMany !== undefined,
  );

  constructor() {
    // Disponibilité du créneau saisi, mise à jour en direct.
    effect((onCleanup) => {
      const day = this.day();
      const time = this.time();
      const howMany = Number(this.howMany());
      const reservationId = untracked(() => this.reservation().id);

      this.availability.set(null);
      if (!day || !time || !Number.isInteger(howMany) || howMany < 1) return;

      let subscription: Subscription | undefined;
      const timer = setTimeout(() => {
        subscription = this.availabilityService
          .watchAvailability(toLocalDateTime(day, time), howMany, reservationId)
          .subscribe((availability) => this.availability.set(availability));
      }, AVAILABILITY_DEBOUNCE_MS);

      onCleanup(() => {
        clearTimeout(timer);
        subscription?.unsubscribe();
      });
    });
  }

  ngOnInit(): void {
    const reservation = this.reservation();
    this.nameBooker.set(reservation.nameBooker);
    this.firstNameBooker.set(reservation.firstNameBooker);
    this.howMany.set(reservation.howMany);
    this.day.set(formatLocalDate(reservation.date));
    this.time.set(formatLocalTime(reservation.date));
  }

  onDayChange(day: string): void {
    this.day.set(day);
    const slots = this.timeSlots();
    if (!slots.includes(this.time())) this.time.set(slots[0] ?? '');
  }

  save(): void {
    this.saving.set(true);
    this.error.set('');
    this.reservationService.updateReservation(this.reservation().id, this.changes()).subscribe({
      next: () => {
        this.saving.set(false);
        this.closed.emit('Réservation modifiée.');
      },
      error: (error: unknown) => {
        const body = error instanceof HttpErrorResponse ? error.error : null;
        this.error.set(
          typeof body?.message === 'string' ? body.message : 'Modification impossible pour le moment.',
        );
        this.saving.set(false);
      },
    });
  }
}
