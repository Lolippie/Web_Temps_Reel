import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CHAT_HISTORY_LIMIT,
  censorText,
  cookCategoriesSchema,
  normalizeWord,
  type BannedWordDto,
  type ChatMessageDto,
  type UserDto,
} from '@web-temps-reel/shared';
import { Observable, Subject } from 'rxjs';
import type { ChatMessage } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { staffRoleFromDb, staffRoleToDb } from '../user/staff-role.mapper';

@Injectable()
export class ChatService {
  /** Cache des mots bannis (normalisés), chargé au premier besoin. */
  private bannedWords: Set<string> | null = null;
  private readonly bannedWordsChanged$ = new Subject<void>();

  constructor(private readonly prisma: PrismaService) {}

  /** Émet à chaque ajout/suppression de mot banni. */
  get bannedWordsChanged(): Observable<void> {
    return this.bannedWordsChanged$.asObservable();
  }

  /** Serveur ou cuisinier autorisé à utiliser le chat, ou null. */
  async findChatMember(userId: string): Promise<UserDto | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const role = user ? staffRoleFromDb(user.role) : null;
    if (!user || !role) return null;

    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      role,
      categories: cookCategoriesSchema.catch([]).parse(user.categories),
    };
  }

  /** Derniers messages, du plus ancien au plus récent, censurés. */
  async getHistory(): Promise<ChatMessageDto[]> {
    const messages = await this.prisma.chatMessage.findMany({
      orderBy: { sentAt: 'desc' },
      take: CHAT_HISTORY_LIMIT,
    });
    const bannedWords = await this.getBannedWordSet();

    return messages
      .reverse()
      .map((message) => this.toDto(message, bannedWords));
  }

  async postMessage(author: UserDto, content: string): Promise<ChatMessageDto> {
    const message = await this.prisma.chatMessage.create({
      data: {
        authorId: author.id,
        authorName: `${author.firstName} ${author.lastName}`,
        authorRole: staffRoleToDb(author.role),
        content,
      },
    });

    return this.toDto(message, await this.getBannedWordSet());
  }

  listBannedWords(): Promise<BannedWordDto[]> {
    return this.prisma.bannedWord.findMany({
      select: { id: true, word: true },
      orderBy: { word: 'asc' },
    });
  }

  async addBannedWord(word: string): Promise<BannedWordDto> {
    const normalized = normalizeWord(word);
    const existing = await this.prisma.bannedWord.findUnique({
      where: { word: normalized },
    });
    if (existing) {
      throw new ConflictException('Ce mot est déjà banni.');
    }

    const created = await this.prisma.bannedWord.create({
      data: { word: normalized },
      select: { id: true, word: true },
    });
    this.invalidateBannedWords();
    return created;
  }

  async removeBannedWord(id: string): Promise<{ id: string }> {
    const existing = await this.prisma.bannedWord.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Mot banni introuvable');
    }

    await this.prisma.bannedWord.delete({ where: { id } });
    this.invalidateBannedWords();
    return { id };
  }

  private invalidateBannedWords(): void {
    this.bannedWords = null;
    this.bannedWordsChanged$.next();
  }

  private async getBannedWordSet(): Promise<Set<string>> {
    if (!this.bannedWords) {
      const words = await this.prisma.bannedWord.findMany({
        select: { word: true },
      });
      this.bannedWords = new Set(words.map(({ word }) => word));
    }
    return this.bannedWords;
  }

  private toDto(
    message: ChatMessage,
    bannedWords: Set<string>,
  ): ChatMessageDto {
    return {
      id: message.id,
      authorId: message.authorId,
      authorName: message.authorName,
      authorRole: staffRoleFromDb(message.authorRole) ?? 'waiter',
      content: censorText(message.content, bannedWords),
      sentAt: message.sentAt,
    };
  }
}
