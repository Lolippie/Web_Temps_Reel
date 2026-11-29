import { Injectable, signal } from '@angular/core';
import {
  CHAT_CLIENT_EVENTS,
  CHAT_SERVER_EVENTS,
  CHAT_WS_PATH,
  chatServerFrameSchema,
  type ChatClientFrame,
  type ChatConnectionStatus,
  type ChatMessageDto,
  type UserDto,
} from '@web-temps-reel/shared';

const RECONNECT_BASE_DELAY_MS = 1000;
const RECONNECT_MAX_DELAY_MS = 15000;

/**
 * Client WebSocket du chat serveurs / cuisiniers.
 * Trames { event, data } décrites dans le package shared ; reconnexion
 * automatique avec délai croissant si la connexion tombe.
 */
@Injectable({ providedIn: 'root' })
export class ChatService {
  private socket?: WebSocket;
  private user: UserDto | null = null;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private reconnectAttempts = 0;

  readonly messages = signal<ChatMessageDto[]>([]);
  readonly status = signal<ChatConnectionStatus>('disconnected');
  readonly error = signal('');

  /** Ouvre (ou rouvre) le chat au nom de ce membre du personnel. */
  connect(user: UserDto): void {
    if (this.user?.id === user.id && this.socket) return;

    this.disconnect();
    this.user = user;
    this.open();
  }

  disconnect(): void {
    this.user = null;
    clearTimeout(this.reconnectTimer);
    this.reconnectAttempts = 0;

    if (this.socket) {
      this.socket.onclose = null;
      this.socket.close();
      this.socket = undefined;
    }
    this.messages.set([]);
    this.status.set('disconnected');
    this.error.set('');
  }

  send(content: string): boolean {
    const text = content.trim();
    if (!text || this.socket?.readyState !== WebSocket.OPEN) return false;

    this.sendFrame({ event: CHAT_CLIENT_EVENTS.SEND, data: { content: text } });
    return true;
  }

  private open(): void {
    if (!this.user || typeof WebSocket === 'undefined') return;

    const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new WebSocket(`${protocol}://${location.host}/api${CHAT_WS_PATH}`);
    this.socket = socket;
    this.status.set('connecting');

    socket.onopen = () => {
      this.reconnectAttempts = 0;
      this.status.set('connected');
      this.error.set('');
      if (this.user) {
        this.sendFrame({ event: CHAT_CLIENT_EVENTS.JOIN, data: { userId: this.user.id } });
      }
    };

    socket.onmessage = (event) => this.handleFrame(event.data);

    socket.onclose = () => {
      this.socket = undefined;
      this.status.set('disconnected');
      this.scheduleReconnect();
    };
  }

  private handleFrame(raw: unknown): void {
    let json: unknown;
    try {
      json = JSON.parse(String(raw));
    } catch {
      return;
    }

    const result = chatServerFrameSchema.safeParse(json);
    if (!result.success) {
      console.error('Trame de chat invalide', result.error.issues);
      return;
    }

    const frame = result.data;
    switch (frame.event) {
      case CHAT_SERVER_EVENTS.HISTORY:
        this.messages.set(frame.data);
        break;
      case CHAT_SERVER_EVENTS.MESSAGE:
        this.messages.update((messages) => [...messages, frame.data]);
        break;
      case CHAT_SERVER_EVENTS.ERROR:
        this.error.set(frame.data.message);
        break;
    }
  }

  private scheduleReconnect(): void {
    if (!this.user) return;

    const delay = Math.min(
      RECONNECT_BASE_DELAY_MS * 2 ** this.reconnectAttempts,
      RECONNECT_MAX_DELAY_MS,
    );
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => this.open(), delay);
  }

  private sendFrame(frame: ChatClientFrame): void {
    this.socket?.send(JSON.stringify(frame));
  }
}
