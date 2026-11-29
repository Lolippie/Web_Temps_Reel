import { Component, signal } from '@angular/core';
import { UserDto } from '@web-temps-reel/shared';
import { ProfileSelector } from '../../components/profile-selector/profile-selector';

@Component({
  selector: 'app-cook-dashboard',
  imports: [ProfileSelector],
  templateUrl: './cook-dashboard.html',
  styleUrl: './cook-dashboard.css',
})
export class CookDashboard {
  readonly cook = signal<UserDto | null>(null);
}
