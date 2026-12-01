import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { NEVER, of, throwError } from 'rxjs';
import {
  RESERVATION_ERROR_CODES,
  RESERVATION_ERROR_MESSAGES,
  ReservationDto,
} from '@web-temps-reel/shared';
import { ReservationService } from '../../services/reservation';
import { TableAvailabilityService } from '../../services/table-availability';

import { ReservationCreationForm } from './reservation-creation-form';

describe('ReservationCreationForm', () => {
  let component: ReservationCreationForm;
  let fixture: ComponentFixture<ReservationCreationForm>;
  const reservationService = {
    createReservation: vi.fn(),
  };
  const tableAvailabilityService = {
    watchAvailability: vi.fn(() => NEVER),
  };

  beforeEach(async () => {
    reservationService.createReservation.mockReset();
    await TestBed.configureTestingModule({
      imports: [ReservationCreationForm],
      providers: [
        { provide: ReservationService, useValue: reservationService },
        { provide: TableAvailabilityService, useValue: tableAvailabilityService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReservationCreationForm);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('replaces the form with the created reservation details', () => {
    const reservation: ReservationDto = {
      id: 'reservation-id',
      nameBooker: 'Alex',
      firstNameBooker: 'Alex',
      howMany: 2,
      date: new Date('2026-11-03T19:00:00'),
      status: 'confirmed',
      waiterId: null,
      tableIds: ['table-1'],
      seatedAt: null,
    };
    reservationService.createReservation.mockReturnValue(of(reservation));
    component.nameBooker = reservation.nameBooker;
    component.firstNameBooker = reservation.firstNameBooker;
    component.howMany = reservation.howMany;
    component.date = '2026-11-03';
    component.time = '19:00';

    component.createReservation();
    fixture.detectChanges();

    const confirmation = fixture.nativeElement.querySelector('[role="status"]');
    expect(confirmation.textContent).toContain('Alex');
    expect(confirmation.textContent).toContain('Prénom du réservant : Alex');
    expect(confirmation.textContent).toContain('Nombre de personnes : 2');
    expect(confirmation.textContent).toContain('03/11/2026');
    expect(confirmation.textContent).toContain('19:00');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('shows the specific message when no tables are available', () => {
    component.time = '18:00';
    reservationService.createReservation.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              code: RESERVATION_ERROR_CODES.NO_TABLES_AVAILABLE,
              message: RESERVATION_ERROR_MESSAGES.NO_TABLES_AVAILABLE,
            },
          }),
      ),
    );

    component.createReservation();

    expect(component.errorMessage).toBe(RESERVATION_ERROR_MESSAGES.NO_TABLES_AVAILABLE);
    expect(component.isLoading).toBe(false);
  });
});
