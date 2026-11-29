import { Component, computed, signal } from '@angular/core';
import { menuCategoryLabels, type UserDto } from '@web-temps-reel/shared';
import { ChatWindow } from '../../components/chat-window/chat-window';
import { KitchenBoard } from '../../components/kitchen-board/kitchen-board';
import { ProfileSelector } from '../../components/profile-selector/profile-selector';

@Component({
  selector: 'app-cook-dashboard',
  imports: [ChatWindow, KitchenBoard, ProfileSelector],
  templateUrl: './cook-dashboard.html',
  styleUrl: './cook-dashboard.css',
})
export class CookDashboard {
  readonly cook = signal<UserDto | null>(null);

  readonly categoriesLabel = computed(
    () =>
      this.cook()
        ?.categories.map((category) => menuCategoryLabels[category])
        .join(', ') ?? '',
  );
}
