import { DatePipe } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CHAT_MESSAGE_MAX_LENGTH,
  staffRoleLabels,
  type ChatWindowMode,
  type UserDto,
} from '@web-temps-reel/shared';
import { ChatService } from '../../services/chat';

/**
 * Fenêtre de chat serveurs / cuisiniers, ancrée en bas à droite.
 * Elle peut être réduite (barre de titre seule) ou passée en plein écran.
 */
@Component({
  selector: 'app-chat-window',
  imports: [DatePipe, FormsModule],
  templateUrl: './chat-window.html',
  styleUrl: './chat-window.css',
})
export class ChatWindow implements OnDestroy {
  private readonly chatService = inject(ChatService);
  private readonly messageList = viewChild<ElementRef<HTMLElement>>('messageList');

  /** Membre du personnel qui utilise le chat (profil choisi sur le board). */
  readonly user = input.required<UserDto>();

  readonly maxLength = CHAT_MESSAGE_MAX_LENGTH;
  readonly roleLabels = staffRoleLabels;
  readonly messages = this.chatService.messages;
  readonly status = this.chatService.status;
  readonly error = this.chatService.error;

  readonly mode = signal<ChatWindowMode>('minimized');
  readonly unread = signal(0);
  draft = '';

  readonly statusLabel = computed(() => {
    switch (this.status()) {
      case 'connected':
        return 'En ligne';
      case 'connecting':
        return 'Connexion...';
      default:
        return 'Hors ligne';
    }
  });

  private lastSeenCount = 0;

  constructor() {
    // (Re)connexion au chat quand le profil change.
    effect(() => {
      const user = this.user();
      untracked(() => this.chatService.connect(user));
    });

    // Messages non lus quand la fenêtre est réduite.
    effect(() => {
      const messages = this.messages();
      const mode = this.mode();
      const userId = untracked(() => this.user().id);

      untracked(() => {
        if (mode !== 'minimized' || messages.length < this.lastSeenCount) {
          this.unread.set(0);
        } else {
          const fresh = messages
            .slice(this.lastSeenCount)
            .filter((message) => message.authorId !== userId).length;
          this.unread.update((count) => count + fresh);
        }
        this.lastSeenCount = messages.length;
      });
    });

    // Fait défiler jusqu'au dernier message.
    afterRenderEffect(() => {
      this.messages();
      this.mode();
      const list = this.messageList()?.nativeElement;
      if (list) list.scrollTop = list.scrollHeight;
    });
  }

  ngOnDestroy(): void {
    this.chatService.disconnect();
  }

  toggleMinimized(): void {
    this.mode.update((mode) => (mode === 'minimized' ? 'normal' : 'minimized'));
  }

  toggleFullscreen(): void {
    this.mode.update((mode) => (mode === 'fullscreen' ? 'normal' : 'fullscreen'));
  }

  send(): void {
    if (this.chatService.send(this.draft)) {
      this.draft = '';
    }
  }

  isMine(authorId: string): boolean {
    return authorId === this.user().id;
  }
}
