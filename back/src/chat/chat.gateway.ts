import { OnModuleDestroy } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import {
  CHAT_CLIENT_EVENTS,
  CHAT_ERROR_CODES,
  CHAT_SERVER_EVENTS,
  CHAT_WS_PATH,
  chatJoinPayloadSchema,
  chatSendPayloadSchema,
  type ChatErrorCode,
  type ChatServerFrame,
  type UserDto,
} from '@web-temps-reel/shared';
import { Subscription } from 'rxjs';
import { WebSocket } from 'ws';
import { ChatService } from './chat.service';

/**
 * Chat serveurs / cuisiniers en WebSocket (ws://<hôte>/chat).
 * Trames JSON { event, data } décrites dans le package shared.
 */
@WebSocketGateway({ path: CHAT_WS_PATH })
export class ChatGateway implements OnGatewayDisconnect, OnModuleDestroy {
  /** Clients ayant rejoint le chat, avec le profil choisi. */
  private readonly members = new Map<WebSocket, UserDto>();
  private readonly subscription: Subscription;

  constructor(private readonly chatService: ChatService) {
    // Mot banni ajouté/retiré : on renvoie l'historique censuré à tout le monde.
    this.subscription = this.chatService.bannedWordsChanged.subscribe(() => {
      void this.broadcastHistory();
    });
  }

  onModuleDestroy(): void {
    this.subscription.unsubscribe();
  }

  handleDisconnect(client: WebSocket): void {
    this.members.delete(client);
  }

  @SubscribeMessage(CHAT_CLIENT_EVENTS.JOIN)
  async join(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: unknown,
  ): Promise<void> {
    const payload = chatJoinPayloadSchema.safeParse(data);
    const member = payload.success
      ? await this.chatService.findChatMember(payload.data.userId)
      : null;

    if (!member) {
      this.members.delete(client);
      this.sendError(
        client,
        CHAT_ERROR_CODES.UNKNOWN_USER,
        'Profil inconnu : seuls les serveurs et cuisiniers peuvent utiliser le chat.',
      );
      return;
    }

    this.members.set(client, member);
    this.send(client, {
      event: CHAT_SERVER_EVENTS.HISTORY,
      data: await this.chatService.getHistory(),
    });
  }

  @SubscribeMessage(CHAT_CLIENT_EVENTS.SEND)
  async sendMessage(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: unknown,
  ): Promise<void> {
    const author = this.members.get(client);
    if (!author) {
      this.sendError(
        client,
        CHAT_ERROR_CODES.NOT_JOINED,
        'Sélectionnez votre profil avant d’écrire.',
      );
      return;
    }

    const payload = chatSendPayloadSchema.safeParse(data);
    if (!payload.success) {
      this.sendError(
        client,
        CHAT_ERROR_CODES.INVALID_MESSAGE,
        'Message vide ou trop long.',
      );
      return;
    }

    const message = await this.chatService.postMessage(
      author,
      payload.data.content,
    );
    this.broadcast({ event: CHAT_SERVER_EVENTS.MESSAGE, data: message });
  }

  private async broadcastHistory(): Promise<void> {
    if (this.members.size === 0) return;
    this.broadcast({
      event: CHAT_SERVER_EVENTS.HISTORY,
      data: await this.chatService.getHistory(),
    });
  }

  private broadcast(frame: ChatServerFrame): void {
    for (const client of this.members.keys()) {
      this.send(client, frame);
    }
  }

  private sendError(
    client: WebSocket,
    code: ChatErrorCode,
    message: string,
  ): void {
    this.send(client, {
      event: CHAT_SERVER_EVENTS.ERROR,
      data: { code, message },
    });
  }

  private send(client: WebSocket, frame: ChatServerFrame): void {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(frame));
    }
  }
}
