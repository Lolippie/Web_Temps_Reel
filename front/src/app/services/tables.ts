import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  TABLE_EVENTS,
  tableDeletedSchema,
  tableListSchema,
  tableSchema,
  type CreateTableDto,
  type TableDto,
  type UpdateTableDto,
} from '@web-temps-reel/shared';

/**
 * Tables de la salle synchronisées en temps réel (SSE GET /tables/events) :
 * occupation, zone du serveur, retrait, ajout et suppression.
 */
@Injectable({ providedIn: 'root' })
export class TablesService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/tables';

  private eventSource?: EventSource;
  private hasConnectedOnce = false;
  private consumers = 0;

  private readonly state = signal<TableDto[]>([]);
  readonly tables = this.state.asReadonly();
  readonly loading = signal(false);
  readonly error = signal('');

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

  createTable(table: CreateTableDto): Observable<TableDto> {
    return this.http.post<unknown>(this.apiUrl, table).pipe(map((body) => tableSchema.parse(body)));
  }

  updateTable(id: string, update: UpdateTableDto): Observable<TableDto> {
    return this.http
      .patch<unknown>(`${this.apiUrl}/${id}`, update)
      .pipe(map((body) => tableSchema.parse(body)));
  }

  /** Refusé (409) si la table a des réservations à venir : elle passe en retrait. */
  deleteTable(id: string): Observable<unknown> {
    return this.http.delete<unknown>(`${this.apiUrl}/${id}`);
  }

  private load(): void {
    this.loading.set(true);
    this.error.set('');

    this.http.get<unknown>(this.apiUrl).subscribe({
      next: (body) => {
        const result = tableListSchema.safeParse(body);
        if (result.success) {
          this.state.set(result.data);
        } else {
          this.error.set('Les données des tables sont invalides.');
        }
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Impossible de charger les tables.');
        this.loading.set(false);
      },
    });
  }

  private listenToEvents(): void {
    if (typeof EventSource === 'undefined') return;

    this.eventSource = new EventSource(`${this.apiUrl}/events`);
    this.eventSource.onopen = () => {
      if (this.hasConnectedOnce) this.load();
      this.hasConnectedOnce = true;
    };

    const upsert = (event: Event) => {
      const result = tableSchema.safeParse(parseJson(event));
      if (!result.success) return;
      const table = result.data;
      this.state.update((list) =>
        (list.some(({ id }) => id === table.id)
          ? list.map((existing) => (existing.id === table.id ? table : existing))
          : [...list, table]
        ).sort((a, b) => a.number - b.number),
      );
    };

    this.eventSource.addEventListener(TABLE_EVENTS.CREATED, upsert);
    this.eventSource.addEventListener(TABLE_EVENTS.UPDATED, upsert);
    this.eventSource.addEventListener(TABLE_EVENTS.DELETED, (event) => {
      const result = tableDeletedSchema.safeParse(parseJson(event));
      if (result.success) {
        this.state.update((list) => list.filter(({ id }) => id !== result.data.id));
      }
    });
  }
}

function parseJson(event: Event): unknown {
  try {
    return JSON.parse((event as MessageEvent).data);
  } catch {
    return null;
  }
}
