import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import {
  TableAvailabilityDto,
  tableAvailabilitySchema,
} from '@web-temps-reel/shared';

/** Délai avant de relancer le long polling après une erreur réseau/serveur. */
const RETRY_DELAY_MS = 3000;

@Injectable({ providedIn: 'root' })
export class TableAvailabilityService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/tables/availability';

  /**
   * Long polling : émet la disponibilité des tables pour un créneau et un
   * nombre de personnes, puis une nouvelle valeur à chaque changement côté
   * serveur. Chaque réponse relance immédiatement une requête avec la
   * dernière `version` connue ; le serveur la garde ouverte jusqu'au
   * prochain changement (ou timeout).
   *
   * `excludeReservationId` : réservation en cours de modification, dont les
   * tables actuelles doivent compter comme libres.
   *
   * Se désabonner annule la requête en cours (le serveur libère l'attente).
   */
  watchAvailability(
    date: Date,
    howMany: number,
    excludeReservationId?: string,
  ): Observable<TableAvailabilityDto> {
    return new Observable<TableAvailabilityDto>((subscriber) => {
      let version: string | undefined;
      let stopped = false;
      let request: Subscription | undefined;
      let retryTimer: ReturnType<typeof setTimeout> | undefined;

      const retryLater = () => {
        retryTimer = setTimeout(poll, RETRY_DELAY_MS);
      };

      const poll = () => {
        if (stopped) return;

        let params = new HttpParams()
          .set('date', date.toISOString())
          .set('howMany', howMany);
        if (version) {
          params = params.set('version', version);
        }
        if (excludeReservationId) {
          params = params.set('excludeReservationId', excludeReservationId);
        }

        request = this.http.get<unknown>(this.apiUrl, { params }).subscribe({
          next: (body) => {
            const result = tableAvailabilitySchema.safeParse(body);
            if (!result.success) {
              console.error('Disponibilité des tables invalide', result.error.issues);
              retryLater();
              return;
            }

            if (result.data.version !== version) {
              version = result.data.version;
              subscriber.next(result.data);
            }
            poll();
          },
          error: () => retryLater(),
        });
      };

      poll();

      return () => {
        stopped = true;
        request?.unsubscribe();
        clearTimeout(retryTimer);
      };
    });
  }
}
