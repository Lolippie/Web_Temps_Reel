import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  {
    path: 'home',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },{
  path: 'waiter',
  loadComponent: () =>
    import('./pages/waiter-dashboard/waiter-dashboard')
      .then(m => m.WaiterDashboard),
  children: [
    {
      path: 'reservation',
      loadComponent: () =>
        import('./pages/reservation/reservation')
          .then(m => m.Reservation)
    }
  ]
},
  {
    path: 'cook-dashboard',
    loadComponent: () =>
      import('./pages/cook-dashboard/cook-dashboard').then((m) => m.CookDashboard),
  },
  {
    path: 'manager-dashboard',
    loadComponent: () =>
      import('./pages/manager-dashboard/manager-dashboard').then((m) => m.ManagerDashboard),
  },
  {
    path: 'client-dashboard',
    loadComponent: () =>
      import('./pages/client-dashboard/client-dashboard').then((m) => m.ClientDashboard),
  },
  {
    path: 'home',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    path: 'orders',
    loadComponent: () => import('./pages/orders/orders').then((m) => m.Orders),
  },
  {
    path: 'users',
    loadComponent: () => import('./pages/users/users').then((m) => m.Users),
  },
  {
    path: 'reservation',
    loadComponent: () => import('./pages/reservation/reservation').then((m) => m.Reservation),
  },
];
