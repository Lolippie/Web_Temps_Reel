import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { RoleSelector } from './components/role-selector/role-selector';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet, RoleSelector],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {}
