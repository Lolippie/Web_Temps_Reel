import { Component, EventEmitter, Output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-role-selector',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './role-selector.html',
  styleUrl: './role-selector.css',
})
export class RoleSelector {

}
