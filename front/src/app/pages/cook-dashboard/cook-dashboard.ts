import { Component, signal } from '@angular/core';
import type { UserDto } from '@web-temps-reel/shared';
import { ChatWindow } from '../../components/chat-window/chat-window';
import { ProfileSelector } from '../../components/profile-selector/profile-selector';

@Component({
  selector: 'app-cook-dashboard',
  imports: [ChatWindow, ProfileSelector],
  templateUrl: './cook-dashboard.html',
  styleUrl: './cook-dashboard.css',
})
export class CookDashboard {
  readonly cook = signal<UserDto | null>(null);
}
