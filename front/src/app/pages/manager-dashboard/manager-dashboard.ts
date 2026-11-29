import { ChangeDetectorRef, Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import {
  formatMenuLine,
  kitchenCategoryOrder,
  menuCategoryKeys,
  menuCategoryLabels,
  parseMenuLines,
  staffRoleLabels,
  TABLE_ERROR_MESSAGES,
  type BannedWordDto,
  type CreateTableDto,
  type CreateUserDto,
  type MenuCategory,
  type RestaurantMenuOptions,
  type StaffRole,
  type TableDto,
  type UserDto,
} from '@web-temps-reel/shared';
import { ChatModerationService } from '../../services/chat-moderation';
import { RestaurantService } from '../../services/restaurant';
import { StaffService } from '../../services/staff';
import { TablesService } from '../../services/tables';

@Component({
  selector: 'app-manager-dashboard',
  imports: [FormsModule],
  templateUrl: './manager-dashboard.html',
  styleUrl: './manager-dashboard.css',
})
export class ManagerDashboard implements OnInit, OnDestroy {
  private readonly restaurantService = inject(RestaurantService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly staffService = inject(StaffService);
  private readonly tablesService = inject(TablesService);
  private readonly chatModeration = inject(ChatModerationService);

  readonly categoryLabels = menuCategoryLabels;
  /** Types de plats, dans l'ordre de la cuisine. */
  readonly dishTypes = kitchenCategoryOrder.map((key) => ({ key, label: menuCategoryLabels[key] }));

  // --- Personnel (synchronisé en SSE) ---
  readonly staffRoles = (Object.keys(staffRoleLabels) as StaffRole[]).map((role) => ({
    role,
    label: staffRoleLabels[role],
  }));
  readonly staffLoading = this.staffService.loading;
  readonly staffError = this.staffService.error;
  readonly staffByRole = computed(() =>
    this.staffRoles.map(({ role, label }) => ({
      role,
      label,
      users: this.staffService.users().filter((user) => user.role === role),
    })),
  );
  readonly waiters = computed(() =>
    this.staffService.users().filter((user) => user.role === 'waiter'),
  );
  staffDraft: Required<CreateUserDto> = this.emptyStaffDraft('waiter');
  readonly staffSaving = signal(false);
  readonly staffMessage = signal('');
  readonly staffFormError = signal('');

  // --- Salle (synchronisée en SSE) ---
  readonly tables = this.tablesService.tables;
  readonly tablesLoading = this.tablesService.loading;
  tableDraft: CreateTableDto = { number: 1, maxNumberOfGuests: 4, waiterId: null };
  readonly tableMessage = signal('');
  readonly tableError = signal('');
  readonly tableCountByWaiter = computed(() => {
    const counts = new Map<string, number>();
    for (const { waiterId } of this.tables()) {
      if (waiterId) counts.set(waiterId, (counts.get(waiterId) ?? 0) + 1);
    }
    return counts;
  });

  // --- Mots bannis du chat ---
  readonly bannedWords = signal<BannedWordDto[]>([]);
  readonly bannedWordsLoading = signal(true);
  readonly bannedWordError = signal('');
  bannedWordDraft = '';

  // --- Menu ---
  readonly categories = menuCategoryKeys.map((key) => ({
    key,
    label: menuCategoryLabels[key],
  }));
  menuDraft: Record<MenuCategory, string> = {
    drink: '',
    starter: '',
    mainCourse: '',
    dessert: '',
  };
  isLoading = true;
  isSaving = false;
  errorMessage = '';
  successMessage = '';

  ngOnInit(): void {
    this.staffService.connect();
    this.tablesService.connect();
    this.loadBannedWords();

    this.restaurantService.getRestaurant().subscribe({
      next: (restaurant) => {
        this.menuDraft = this.toDraft(restaurant.menuOptions);
        this.isLoading = false;
        this.changeDetectorRef.markForCheck();
      },
      error: (error: unknown) => {
        console.error('Impossible de charger le menu du restaurant.', error);
        this.errorMessage = 'Impossible de charger les options du restaurant.';
        this.isLoading = false;
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  ngOnDestroy(): void {
    this.staffService.disconnect();
    this.tablesService.disconnect();
  }

  // --- Personnel ---

  toggleDraftCategory(category: MenuCategory): void {
    const categories = this.staffDraft.categories;
    this.staffDraft.categories = categories.includes(category)
      ? categories.filter((existing) => existing !== category)
      : [...categories, category];
  }

  addStaff(): void {
    this.staffSaving.set(true);
    this.staffMessage.set('');
    this.staffFormError.set('');

    // La liste se met à jour via l'événement SSE user-created.
    this.staffService.createUser(this.staffDraft).subscribe({
      next: (user) => {
        this.staffMessage.set(
          `${user.firstName} ${user.lastName} a été ajouté(e) (${staffRoleLabels[user.role]}).`,
        );
        this.staffDraft = this.emptyStaffDraft(this.staffDraft.role);
        this.staffSaving.set(false);
      },
      error: () => {
        this.staffFormError.set(
          this.staffDraft.role === 'cook' && this.staffDraft.categories.length === 0
            ? 'Choisissez au moins un type de plat pour le cuisinier.'
            : 'Impossible d’ajouter ce membre du personnel.',
        );
        this.staffSaving.set(false);
      },
    });
  }

  toggleCookCategory(cook: UserDto, category: MenuCategory): void {
    const categories = cook.categories.includes(category)
      ? cook.categories.filter((existing) => existing !== category)
      : [...cook.categories, category];
    if (categories.length === 0) {
      this.staffFormError.set('Un cuisinier doit garder au moins un type de plat.');
      return;
    }

    this.staffFormError.set('');
    this.staffService.updateCookCategories(cook.id, categories).subscribe({
      error: () => this.staffFormError.set('Impossible de modifier les types de plats.'),
    });
  }

  removeStaff(user: UserDto): void {
    const tables = this.tableCountByWaiter().get(user.id) ?? 0;
    const detail = tables > 0 ? ` Ses ${tables} table(s) seront réparties entre les autres serveurs.` : '';
    if (!confirm(`Supprimer ${user.firstName} ${user.lastName} ?${detail}`)) return;

    this.staffMessage.set('');
    this.staffFormError.set('');
    this.staffService.deleteUser(user.id).subscribe({
      error: () => this.staffFormError.set('Impossible de supprimer ce membre du personnel.'),
    });
  }

  // --- Salle ---

  addTable(): void {
    this.tableMessage.set('');
    this.tableError.set('');
    this.tablesService.createTable(this.tableDraft).subscribe({
      next: (table) => {
        this.tableMessage.set(`Table ${table.number} ajoutée.`);
        this.tableDraft = { ...this.tableDraft, number: this.nextTableNumber() };
      },
      error: (error: unknown) => this.tableError.set(this.errorMessageOf(error, 'Ajout impossible.')),
    });
  }

  assignWaiter(table: TableDto, waiterId: string): void {
    this.updateTable(table, { waiterId: waiterId || null });
  }

  setCapacity(table: TableDto, value: number): void {
    const maxNumberOfGuests = Math.floor(value);
    if (maxNumberOfGuests >= 1 && maxNumberOfGuests !== table.maxNumberOfGuests) {
      this.updateTable(table, { maxNumberOfGuests });
    }
  }

  reactivate(table: TableDto): void {
    this.updateTable(table, { retiring: false });
  }

  removeTable(table: TableDto): void {
    if (!confirm(`Supprimer la table ${table.number} ?`)) return;

    this.tableMessage.set('');
    this.tableError.set('');
    this.tablesService.deleteTable(table.id).subscribe({
      next: () => this.tableMessage.set(`Table ${table.number} supprimée.`),
      error: (error: unknown) =>
        this.tableError.set(
          error instanceof HttpErrorResponse && error.status === 409
            ? TABLE_ERROR_MESSAGES.HAS_RESERVATIONS
            : 'Suppression impossible.',
        ),
    });
  }

  private updateTable(table: TableDto, update: Parameters<TablesService['updateTable']>[1]): void {
    this.tableError.set('');
    this.tablesService.updateTable(table.id, update).subscribe({
      error: (error: unknown) =>
        this.tableError.set(this.errorMessageOf(error, `Modification de la table ${table.number} impossible.`)),
    });
  }

  private nextTableNumber(): number {
    return Math.max(0, ...this.tables().map(({ number }) => number)) + 1;
  }

  // --- Mots bannis ---

  addBannedWord(): void {
    this.bannedWordError.set('');
    this.chatModeration.addBannedWord({ word: this.bannedWordDraft }).subscribe({
      next: (bannedWord) => {
        this.bannedWords.update((words) =>
          [...words, bannedWord].sort((a, b) => a.word.localeCompare(b.word)),
        );
        this.bannedWordDraft = '';
      },
      error: (error: unknown) => {
        this.bannedWordError.set(
          error instanceof HttpErrorResponse && error.status === 409
            ? 'Ce mot est déjà banni.'
            : 'Mot invalide : un seul mot, sans espace.',
        );
      },
    });
  }

  removeBannedWord(bannedWord: BannedWordDto): void {
    this.bannedWordError.set('');
    this.chatModeration.removeBannedWord(bannedWord.id).subscribe({
      next: () =>
        this.bannedWords.update((words) => words.filter((word) => word.id !== bannedWord.id)),
      error: () => this.bannedWordError.set('Impossible de retirer ce mot.'),
    });
  }

  private loadBannedWords(): void {
    this.chatModeration.getBannedWords().subscribe({
      next: (words) => {
        this.bannedWords.set(words);
        this.bannedWordsLoading.set(false);
      },
      error: () => {
        this.bannedWordError.set('Impossible de charger les mots bannis.');
        this.bannedWordsLoading.set(false);
      },
    });
  }

  // --- Menu ---

  saveMenu(): void {
    const menuOptions: RestaurantMenuOptions = {
      drink: parseMenuLines(this.menuDraft.drink),
      starter: parseMenuLines(this.menuDraft.starter),
      mainCourse: parseMenuLines(this.menuDraft.mainCourse),
      dessert: parseMenuLines(this.menuDraft.dessert),
    };

    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.restaurantService.updateRestaurant({ menuOptions }).subscribe({
      next: (restaurant) => {
        this.menuDraft = this.toDraft(restaurant.menuOptions);
        this.successMessage = 'Le menu a été enregistré.';
        this.isSaving = false;
        this.changeDetectorRef.markForCheck();
      },
      error: (error: unknown) => {
        console.error('Impossible d’enregistrer le menu du restaurant.', error);
        this.errorMessage = 'Impossible d’enregistrer le menu.';
        this.isSaving = false;
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  private toDraft(options: RestaurantMenuOptions): Record<MenuCategory, string> {
    const lines = (category: MenuCategory) => options[category].map(formatMenuLine).join('\n');
    return {
      drink: lines('drink'),
      starter: lines('starter'),
      mainCourse: lines('mainCourse'),
      dessert: lines('dessert'),
    };
  }

  private emptyStaffDraft(role: StaffRole): Required<CreateUserDto> {
    return { firstName: '', lastName: '', role, categories: [] };
  }

  private errorMessageOf(error: unknown, fallback: string): string {
    const body = error instanceof HttpErrorResponse ? error.error : null;
    return typeof body?.message === 'string' ? body.message : fallback;
  }
}
