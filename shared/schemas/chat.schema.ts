import { z } from 'zod';
import { staffRoleSchema } from './user.schema';

/**
 * Chat temps réel entre serveurs et cuisiniers, échangé en WebSocket.
 *
 * Toutes les trames (dans les deux sens) ont la forme { event, data },
 * format natif de l'adaptateur WebSocket de NestJS.
 */
export const CHAT_WS_PATH = '/chat';
export const CHAT_MESSAGE_MAX_LENGTH = 500;
export const CHAT_HISTORY_LIMIT = 100;

export const CHAT_CLIENT_EVENTS = {
  JOIN: 'chat:join',
  SEND: 'chat:send',
} as const;

export const CHAT_SERVER_EVENTS = {
  HISTORY: 'chat:history',
  MESSAGE: 'chat:message',
  ERROR: 'chat:error',
} as const;

export const CHAT_ERROR_CODES = {
  INVALID_MESSAGE: 'CHAT_INVALID_MESSAGE',
  UNKNOWN_USER: 'CHAT_UNKNOWN_USER',
  NOT_JOINED: 'CHAT_NOT_JOINED',
} as const;

export const chatErrorCodeSchema = z.enum([
  CHAT_ERROR_CODES.INVALID_MESSAGE,
  CHAT_ERROR_CODES.UNKNOWN_USER,
  CHAT_ERROR_CODES.NOT_JOINED,
]);

export const chatMessageSchema = z.object({
  id: z.string(),
  authorId: z.string(),
  authorName: z.string(),
  authorRole: staffRoleSchema,
  /** Contenu déjà censuré selon les mots bannis par le manager. */
  content: z.string(),
  sentAt: z.coerce.date(),
});

// --- Client -> serveur ---

export const chatJoinPayloadSchema = z.object({
  userId: z.string().uuid(),
});

export const chatSendPayloadSchema = z.object({
  content: z.string().trim().min(1).max(CHAT_MESSAGE_MAX_LENGTH),
});

export const chatClientFrameSchema = z.discriminatedUnion('event', [
  z.object({ event: z.literal(CHAT_CLIENT_EVENTS.JOIN), data: chatJoinPayloadSchema }),
  z.object({ event: z.literal(CHAT_CLIENT_EVENTS.SEND), data: chatSendPayloadSchema }),
]);

// --- Serveur -> client ---

export const chatErrorPayloadSchema = z.object({
  code: chatErrorCodeSchema,
  message: z.string(),
});

export const chatServerFrameSchema = z.discriminatedUnion('event', [
  z.object({ event: z.literal(CHAT_SERVER_EVENTS.HISTORY), data: z.array(chatMessageSchema) }),
  z.object({ event: z.literal(CHAT_SERVER_EVENTS.MESSAGE), data: chatMessageSchema }),
  z.object({ event: z.literal(CHAT_SERVER_EVENTS.ERROR), data: chatErrorPayloadSchema }),
]);

// --- Mots bannis (gérés par le manager, en REST) ---

export const bannedWordSchema = z.object({
  id: z.string(),
  word: z.string(),
});

export const bannedWordListSchema = z.array(bannedWordSchema);

export const createBannedWordSchema = z.object({
  word: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[\p{L}\p{N}'-]+$/u, 'Un seul mot, sans espace.'),
});

/** États possibles de la fenêtre de chat. */
export const chatWindowModes = ['minimized', 'normal', 'fullscreen'] as const;

export type ChatErrorCode = z.infer<typeof chatErrorCodeSchema>;
export type ChatMessageDto = z.output<typeof chatMessageSchema>;
export type ChatJoinPayload = z.infer<typeof chatJoinPayloadSchema>;
export type ChatSendPayload = z.infer<typeof chatSendPayloadSchema>;
export type ChatClientFrame = z.infer<typeof chatClientFrameSchema>;
export type ChatServerFrame = z.input<typeof chatServerFrameSchema>;
export type ChatErrorPayload = z.infer<typeof chatErrorPayloadSchema>;
export type BannedWordDto = z.infer<typeof bannedWordSchema>;
export type CreateBannedWordDto = z.infer<typeof createBannedWordSchema>;
export type ChatWindowMode = (typeof chatWindowModes)[number];
export type ChatConnectionStatus = 'connecting' | 'connected' | 'disconnected';
