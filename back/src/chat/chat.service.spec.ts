import { ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { censorText } from '@web-temps-reel/shared';
import { PrismaService } from '../prisma/prisma.service';
import { ChatService } from './chat.service';

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

describe('censorText (shared)', () => {
  it('masks banned words regardless of case and accents', () => {
    expect(
      censorText('Ce plat est NUL, vraiment débile !', ['nul', 'debile']),
    ).toBe('Ce plat est ***, vraiment ****** !');
  });

  it('only masks whole words', () => {
    expect(censorText('annulé', ['nul'])).toBe('annulé');
  });
});

describe('ChatService', () => {
  let service: ChatService;
  let bannedWords: Array<{ id: string; word: string }>;

  const prismaMock = {
    bannedWord: {
      findMany: jest.fn(() => Promise.resolve(bannedWords)),
      findUnique: jest.fn(
        ({ where }: { where: { word?: string; id?: string } }) =>
          Promise.resolve(
            bannedWords.find(
              (banned) => banned.word === where.word || banned.id === where.id,
            ) ?? null,
          ),
      ),
      create: jest.fn(({ data }: { data: { word: string } }) => {
        const created = { id: `w-${data.word}`, word: data.word };
        bannedWords.push(created);
        return Promise.resolve(created);
      }),
    },
    chatMessage: {
      create: jest.fn(({ data }: { data: Record<string, string> }) =>
        Promise.resolve({ id: 'm-1', sentAt: new Date(), ...data }),
      ),
    },
  };

  beforeEach(async () => {
    bannedWords = [];
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get(ChatService);
  });

  it('censors messages with the words banned by the manager', async () => {
    await service.addBannedWord('Débile');

    const message = await service.postMessage(
      {
        id: 'u-1',
        firstName: 'Léa',
        lastName: 'Martin',
        role: 'cook',
        categories: ['starter'],
      },
      'Commande débile en table 4',
    );

    expect(bannedWords[0].word).toBe('debile');
    expect(message.content).toBe('Commande ****** en table 4');
    expect(message.authorName).toBe('Léa Martin');
    expect(message.authorRole).toBe('cook');
  });

  it('rejects a word that is already banned', async () => {
    await service.addBannedWord('nul');
    await expect(service.addBannedWord('NUL')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('notifies when the banned words change', async () => {
    const listener = jest.fn();
    service.bannedWordsChanged.subscribe(listener);

    await service.addBannedWord('nul');

    expect(listener).toHaveBeenCalledTimes(1);
  });
});
