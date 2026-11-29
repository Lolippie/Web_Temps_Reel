import { Injectable } from '@nestjs/common';
import type { RealtimeChannel, SseEvent } from '@web-temps-reel/shared';
import { filter, map, Observable, Subject } from 'rxjs';

/**
 * Bus d'événements temps réel : les services publient, les contrôleurs SSE
 * diffusent le canal qui les concerne. Évite les dépendances croisées entre
 * modules (une réservation qui occupe des tables, un serveur supprimé...).
 */
@Injectable()
export class EventBus {
  private readonly events$ = new Subject<{
    channel: RealtimeChannel;
    event: SseEvent;
  }>();

  emit(channel: RealtimeChannel, type: string, data: unknown): void {
    this.events$.next({ channel, event: { type, data } });
  }

  stream(channel: RealtimeChannel): Observable<SseEvent> {
    return this.events$.pipe(
      filter((message) => message.channel === channel),
      map((message) => message.event),
    );
  }
}
