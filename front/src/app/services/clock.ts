import { DestroyRef, inject, Injectable, signal } from '@angular/core';

const TICK_MS = 30_000;

/**
 * Heure courante rafraîchie toutes les 30 s, pour les états qui dépendent du
 * temps (table « réservée bientôt », réservation à installer...).
 */
@Injectable({ providedIn: 'root' })
export class ClockService {
  private readonly nowState = signal(new Date());
  readonly now = this.nowState.asReadonly();

  constructor() {
    const timer = setInterval(() => this.nowState.set(new Date()), TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
