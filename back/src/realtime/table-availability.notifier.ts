import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';

/**
 * Signale les changements d'occupation des tables (création, modification,
 * suppression de réservation) aux requêtes de long polling en attente.
 *
 * Un compteur de version évite de rater un changement survenu entre le calcul
 * de la disponibilité et la mise en attente de la requête.
 */
@Injectable()
export class TableAvailabilityNotifier {
  private readonly changes$ = new Subject<number>();
  private version = 0;

  get currentVersion(): number {
    return this.version;
  }

  notifyChange(): void {
    this.version++;
    this.changes$.next(this.version);
  }

  /**
   * Résout `true` dès qu'un changement postérieur à `sinceVersion` survient,
   * `false` si le délai expire ou si le client se déconnecte.
   */
  waitForChange(
    sinceVersion: number,
    timeoutMs: number,
    signal: AbortSignal,
  ): Promise<boolean> {
    if (this.version > sinceVersion) {
      return Promise.resolve(true);
    }
    if (signal.aborted || timeoutMs <= 0) {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      const finish = (changed: boolean) => {
        subscription.unsubscribe();
        clearTimeout(timer);
        signal.removeEventListener('abort', onAbort);
        resolve(changed);
      };
      const onAbort = () => finish(false);

      const subscription = this.changes$.subscribe(() => finish(true));
      const timer = setTimeout(() => finish(false), timeoutMs);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }
}
