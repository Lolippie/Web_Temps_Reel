import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  const prismaMock = {
    user: {
      create: jest.fn((args: { data: Record<string, string> }) =>
        Promise.resolve({ id: 'user-1', ...args.data }),
      ),
      findUnique: jest.fn(() =>
        Promise.resolve({
          id: 'user-1',
          firstName: 'Léa',
          lastName: 'Martin',
          role: 'COOK',
        }),
      ),
      delete: jest.fn(() => Promise.resolve({})),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
  });

  it('creates a staff member and broadcasts it over SSE', async () => {
    const events: unknown[] = [];
    service.getEvents().subscribe((event) => events.push(event));

    const user = await service.create({
      firstName: 'Léa',
      lastName: 'Martin',
      role: 'cook',
    });

    expect(prismaMock.user.create).toHaveBeenCalledWith({
      data: { firstName: 'Léa', lastName: 'Martin', role: 'COOK' },
    });
    expect(user).toEqual({
      id: 'user-1',
      firstName: 'Léa',
      lastName: 'Martin',
      role: 'cook',
    });
    expect(events).toEqual([{ type: 'user-created', data: user }]);
  });

  it('broadcasts deletions over SSE', async () => {
    const events: unknown[] = [];
    service.getEvents().subscribe((event) => events.push(event));

    await service.remove('user-1');

    expect(events).toEqual([{ type: 'user-deleted', data: { id: 'user-1' } }]);
  });
});
