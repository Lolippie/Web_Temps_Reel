import { Component, signal } from '@angular/core';
import { UserDto } from '@web-temps-reel/shared';
import { ProfileSelector } from '../../components/profile-selector/profile-selector';
import { Reservation } from '../reservation/reservation';

type ReservationTab = 'all' | 'today';

@Component({
  selector: 'app-waiter-dashboard',
  imports: [ProfileSelector, Reservation],
  templateUrl: './waiter-dashboard.html',
  styleUrl: './waiter-dashboard.css',
})
export class WaiterDashboard {
  readonly waiter = signal<UserDto | null>(null);
  readonly tab = signal<ReservationTab>('today');
}
