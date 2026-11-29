import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnDestroy, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  canBeSeated,
  getTableFloorInfo,
  tableFloorStateLabels,
  type ReservationDto,
  type UserDto,
} from '@web-temps-reel/shared';
import { ClockService } from '../../services/clock';
import { ReservationService } from '../../services/reservation';
import { StaffService } from '../../services/staff';
import { TablesService } from '../../services/tables';

/**
 * Plan de salle du serveur : toute la salle, ses tables mises en avant.
 * Il installe les réservations, place des clients sans réservation et
 * libère les tables. Tout est mis à jour en temps réel (SSE).
 */
@Component({
  selector: 'app-table-floor',
  imports: [DatePipe, FormsModule],
  templateUrl: './table-floor.html',
  styleUrl: './table-floor.css',
})
export class TableFloor implements OnInit, OnDestroy {
  private readonly tablesService = inject(TablesService);
  private readonly reservationService = inject(ReservationService);
  private readonly staffService = inject(StaffService);
  private readonly clock = inject(ClockService);

  /** Serveur qui regarde le board. */
  readonly waiter = input.required<UserDto>();
  /** Demande de prise de commande pour une réservation installée. */
  readonly takeOrder = output<string>();

  readonly stateLabels = tableFloorStateLabels;
  readonly loading = this.tablesService.loading;
  readonly message = signal('');
  readonly error = signal('');
  readonly busy = signal(false);

  // Clients sans réservation
  walkInGuests = 2;
  readonly walkInSelection = signal<ReadonlySet<string>>(new Set());

  private readonly waiterNames = computed(
    () => new Map(this.staffService.users().map((user) => [user.id, user.firstName])),
  );

  readonly floor = computed(() => {
    const now = this.clock.now();
    const reservations = this.reservationService.reservations();
    return this.tablesService.tables().map((table) => {
      const info = getTableFloorInfo(table, reservations, now);
      return {
        table,
        ...info,
        mine: table.waiterId === this.waiter().id,
        waiterName: table.waiterId ? (this.waiterNames().get(table.waiterId) ?? '—') : null,
        canSeat: info.reservation !== null && canBeSeated(info.reservation, now),
        selectable: info.state === 'free' && !table.retiring,
      };
    });
  });

  readonly myTableCount = computed(() => this.floor().filter(({ mine }) => mine).length);

  readonly walkInCapacity = computed(() =>
    this.floor()
      .filter(({ table }) => this.walkInSelection().has(table.id))
      .reduce((total, { table }) => total + table.maxNumberOfGuests, 0),
  );

  ngOnInit(): void {
    this.tablesService.connect();
    this.reservationService.connect();
    this.staffService.connect();
  }

  ngOnDestroy(): void {
    this.tablesService.disconnect();
    this.reservationService.disconnect();
    this.staffService.disconnect();
  }

  seat(reservation: ReservationDto): void {
    this.run(this.reservationService.seat(reservation.id), `${reservation.nameBooker} est installé(e).`);
  }

  free(reservation: ReservationDto): void {
    this.run(this.reservationService.complete(reservation.id), 'Table libérée.');
  }

  toggleWalkInTable(tableId: string): void {
    this.walkInSelection.update((selection) => {
      const next = new Set(selection);
      if (next.has(tableId)) next.delete(tableId);
      else next.add(tableId);
      return next;
    });
  }

  seatWalkIn(): void {
    const tableIds = [...this.walkInSelection()];
    this.run(
      this.reservationService.createWalkIn({ howMany: Number(this.walkInGuests), tableIds }),
      'Clients installés.',
      () => this.walkInSelection.set(new Set()),
    );
  }

  private run(
    request: ReturnType<ReservationService['seat']>,
    success: string,
    onSuccess?: () => void,
  ): void {
    this.busy.set(true);
    this.message.set('');
    this.error.set('');
    request.subscribe({
      next: () => {
        this.message.set(success);
        this.busy.set(false);
        onSuccess?.();
      },
      error: (error: unknown) => {
        const body = error instanceof HttpErrorResponse ? error.error : null;
        this.error.set(
          typeof body?.message === 'string' ? body.message : 'Action impossible pour le moment.',
        );
        this.busy.set(false);
      },
    });
  }
}
