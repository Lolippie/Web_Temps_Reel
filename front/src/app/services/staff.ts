import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  CreateUserDto,
  MenuCategory,
  StaffRole,
  USER_EVENTS,
  UserDto,
  userDeletedSchema,
  userListSchema,
  userSchema,
} from '@web-temps-reel/shared';

/**
 * Liste du personnel (serveurs, cuisiniers) synchronisée en temps réel :
 * chargement initial en HTTP puis mises à jour reçues en SSE (GET /user/events).
 * La connexion SSE est partagée entre les composants qui appellent connect().
 */
@Injectable({ providedIn: 'root' })
export class StaffService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/user';

  private eventSource?: EventSource;
  private hasConnectedOnce = false;
  private consumers = 0;

  private readonly usersState = signal<UserDto[]>([]);
  readonly users = this.usersState.asReadonly();
  readonly loading = signal(false);
  readonly error = signal('');

  usersByRole(role: StaffRole) {
    return computed(() => this.usersState().filter((user) => user.role === role));
  }

  /** Démarre la synchronisation ; à associer à un disconnect(). */
  connect(): void {
    this.consumers++;
    if (this.consumers > 1) return;

    this.load();
    this.listenToEvents();
  }

  disconnect(): void {
    this.consumers = Math.max(0, this.consumers - 1);
    if (this.consumers > 0) return;

    this.eventSource?.close();
    this.eventSource = undefined;
    this.hasConnectedOnce = false;
  }

  createUser(user: CreateUserDto): Observable<UserDto> {
    return this.http.post<unknown>(this.apiUrl, user).pipe(
      map((body) => userSchema.parse(body)),
    );
  }

  /** Types de plats d'un cuisinier. */
  updateCookCategories(id: string, categories: MenuCategory[]): Observable<UserDto> {
    return this.http
      .patch<unknown>(`${this.apiUrl}/${id}/categories`, { categories })
      .pipe(map((body) => userSchema.parse(body)));
  }

  deleteUser(id: string): Observable<unknown> {
    return this.http.delete<unknown>(`${this.apiUrl}/${id}`);
  }

  private load(): void {
    this.loading.set(true);
    this.error.set('');

    this.http.get<unknown>(this.apiUrl).subscribe({
      next: (body) => {
        const result = userListSchema.safeParse(body);
        if (result.success) {
          this.usersState.set(result.data);
        } else {
          console.error('Liste du personnel invalide', result.error.issues);
          this.error.set('Les données du personnel reçues sont invalides.');
        }
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Impossible de charger le personnel.');
        this.loading.set(false);
      },
    });
  }

  private listenToEvents(): void {
    if (typeof EventSource === 'undefined') return;

    this.eventSource = new EventSource(`${this.apiUrl}/events`);

    // Après une coupure, on recharge la liste pour ne rien manquer.
    this.eventSource.onopen = () => {
      if (this.hasConnectedOnce) this.load();
      this.hasConnectedOnce = true;
    };

    const upsert = (event: Event) => {
      const result = userSchema.safeParse(this.parseJson(event));
      if (!result.success) return;

      const user = result.data;
      this.usersState.update((users) =>
        users.some((existing) => existing.id === user.id)
          ? users.map((existing) => (existing.id === user.id ? user : existing))
          : [...users, user],
      );
    };
    this.eventSource.addEventListener(USER_EVENTS.CREATED, upsert);
    this.eventSource.addEventListener(USER_EVENTS.UPDATED, upsert);

    this.eventSource.addEventListener(USER_EVENTS.DELETED, (event) => {
      const result = userDeletedSchema.safeParse(this.parseJson(event));
      if (!result.success) return;

      this.usersState.update((users) => users.filter((user) => user.id !== result.data.id));
    });
  }

  private parseJson(event: Event): unknown {
    try {
      return JSON.parse((event as MessageEvent).data);
    } catch {
      return null;
    }
  }
}
