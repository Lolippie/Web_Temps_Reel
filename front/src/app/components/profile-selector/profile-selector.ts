import {
  Component,
  computed,
  effect,
  inject,
  input,
  OnDestroy,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { StaffRole, staffRoleLabels, UserDto } from '@web-temps-reel/shared';
import { StaffService } from '../../services/staff';

/**
 * Sélection, sans authentification, du membre du personnel qui regarde le
 * board, parmi les profils enregistrés par le manager (mis à jour en SSE).
 * Le choix est mémorisé dans le navigateur.
 */
@Component({
  selector: 'app-profile-selector',
  templateUrl: './profile-selector.html',
  styleUrl: './profile-selector.css',
})
export class ProfileSelector implements OnInit, OnDestroy {
  private readonly staffService = inject(StaffService);

  readonly role = input.required<StaffRole>();
  readonly selected = output<UserDto | null>();

  readonly selectedId = signal('');
  readonly loading = this.staffService.loading;
  readonly error = this.staffService.error;
  readonly roleLabel = computed(() => staffRoleLabels[this.role()].toLowerCase());
  readonly candidates = computed(() =>
    this.staffService.users().filter((user) => user.role === this.role()),
  );
  readonly current = computed(
    () => this.candidates().find((user) => user.id === this.selectedId()) ?? null,
  );

  constructor() {
    // Prévient le board à chaque changement (sélection, profil supprimé...).
    effect(() => this.selected.emit(this.current()));
  }

  ngOnInit(): void {
    this.staffService.connect();
    this.selectedId.set(this.readStoredId());
  }

  ngOnDestroy(): void {
    this.staffService.disconnect();
  }

  select(id: string): void {
    this.selectedId.set(id);
    this.storeId(id);
  }

  private get storageKey(): string {
    return `profile:${this.role()}`;
  }

  private readStoredId(): string {
    try {
      return localStorage.getItem(this.storageKey) ?? '';
    } catch {
      return '';
    }
  }

  private storeId(id: string): void {
    try {
      if (id) {
        localStorage.setItem(this.storageKey, id);
      } else {
        localStorage.removeItem(this.storageKey);
      }
    } catch {
      // Stockage indisponible (navigation privée...) : le choix n'est pas mémorisé.
    }
  }
}
