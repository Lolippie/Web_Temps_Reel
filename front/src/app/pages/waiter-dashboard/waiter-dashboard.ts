import { Component, signal } from '@angular/core';
import type { ReservationTab, UserDto } from '@web-temps-reel/shared';
import { ChatWindow } from '../../components/chat-window/chat-window';
import { ProfileSelector } from '../../components/profile-selector/profile-selector';
import { Reservation } from '../reservation/reservation';

@Component({
  selector: 'app-waiter-dashboard',
  imports: [ChatWindow, ProfileSelector, Reservation],
  templateUrl: './waiter-dashboard.html',
  styleUrl: './waiter-dashboard.css',
})
export class WaiterDashboard {
  readonly waiter = signal<UserDto | null>(null);
  readonly tab = signal<ReservationTab>('today');
}
