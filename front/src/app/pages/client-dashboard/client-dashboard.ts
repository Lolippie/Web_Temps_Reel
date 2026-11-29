import { Component } from '@angular/core';
import { ReservationCreationForm } from '../../components/reservation-creation-form/reservation-creation-form';

@Component({
  selector: 'app-client-dashboard',
  imports: [ReservationCreationForm],
  templateUrl: './client-dashboard.html',
  styleUrl: './client-dashboard.css',
})
export class ClientDashboard {}
