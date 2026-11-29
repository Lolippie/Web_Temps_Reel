import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { UserRole } from '@web-temps-reel/shared';
import { RoleSelector } from './components/role-selector/role-selector';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet, RoleSelector],
  templateUrl: './app.html',
  styleUrl: './app.css'
})

export class App {
  currentRole: UserRole = UserRole.CLIENT;

  onRoleChange(role: UserRole): void {
    this.currentRole = role;
  }
}
