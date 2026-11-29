import { ChangeDetectorRef, Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  menuCategoryKeys,
  menuCategoryLabels,
  MenuCategory,
  RestaurantMenuOptions,
  StaffRole,
  staffRoleLabels,
  UserDto,
} from '@web-temps-reel/shared';
import { RestaurantService } from '../../services/restaurant';
import { StaffService } from '../../services/staff';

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
  staffDraft: { firstName: string; lastName: string; role: StaffRole } = {
    firstName: '',
    lastName: '',
    role: 'waiter',
  };
  readonly staffSaving = signal(false);
  readonly staffMessage = signal('');
  readonly staffFormError = signal('');

  // --- Options du menu ---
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
        this.staffDraft = { firstName: '', lastName: '', role: this.staffDraft.role };
        this.staffSaving.set(false);
      },
      error: () => {
        this.staffFormError.set('Impossible d’ajouter ce membre du personnel.');
        this.staffSaving.set(false);
      },
    });
  }

  removeStaff(user: UserDto): void {
    if (!confirm(`Supprimer ${user.firstName} ${user.lastName} ?`)) return;

    this.staffMessage.set('');
    this.staffFormError.set('');
    this.staffService.deleteUser(user.id).subscribe({
      error: () => this.staffFormError.set('Impossible de supprimer ce membre du personnel.'),
    });
  }

  saveMenu(): void {
    const menuOptions: RestaurantMenuOptions = {
      drink: this.parseChoices(this.menuDraft.drink),
      starter: this.parseChoices(this.menuDraft.starter),
      mainCourse: this.parseChoices(this.menuDraft.mainCourse),
      dessert: this.parseChoices(this.menuDraft.dessert),
    };

    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.restaurantService.updateRestaurant({ menuOptions }).subscribe({
      next: (restaurant) => {
        this.menuDraft = this.toDraft(restaurant.menuOptions);
        this.successMessage = 'Les options du restaurant ont été enregistrées.';
        this.isSaving = false;
        this.changeDetectorRef.markForCheck();
      },
      error: (error: unknown) => {
        console.error('Impossible d’enregistrer le menu du restaurant.', error);
        this.errorMessage = 'Impossible d’enregistrer les options du restaurant.';
        this.isSaving = false;
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  private parseChoices(value: string): string[] {
    return [...new Set(value.split('\n').map((choice) => choice.trim()).filter(Boolean))];
  }

  private toDraft(options: RestaurantMenuOptions): Record<MenuCategory, string> {
    return {
      drink: options.drink.join('\n'),
      starter: options.starter.join('\n'),
      mainCourse: options.mainCourse.join('\n'),
      dessert: options.dessert.join('\n'),
    };
  }
}
