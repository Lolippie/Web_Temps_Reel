import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { EventBus } from '../realtime/event-bus';
import { TablesService } from '../tables/tables.service';
import { UserService } from './user.service';

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

describe('UserService', () => {
  let service: UserService;
  let events: unknown[];
  let role: 'WAITER' | 'COOK';

  const prismaMock = {
    user: {
      create: jest.fn((args: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'user-1', ...args.data }),
      ),
      findUnique: jest.fn(() =>
        Promise.resolve({
          id: 'user-1',
          firstName: 'Léa',
          lastName: 'Martin',
          role,
          categories: ['starter'],
        }),
      ),
      update: jest.fn((args: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: 'user-1',
          firstName: 'Léa',
          lastName: 'Martin',
          role,
          ...args.data,
        }),
      ),
      delete: jest.fn(() => Promise.resolve({})),
    },
  };
  const tablesServiceMock = { redistributeTablesOf: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    role = 'COOK';
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        EventBus,
        { provide: PrismaService, useValue: prismaMock },
        { provide: TablesService, useValue: tablesServiceMock },
      ],
    }).compile();

    service = module.get(UserService);
    events = [];
    module
      .get(EventBus)
      .stream('users')
      .subscribe((event) => events.push(event));
  });

  it('creates a cook with the dish types and broadcasts it over SSE', async () => {
    const user = await service.create({
      firstName: 'Léa',
      lastName: 'Martin',
      role: 'cook',
      categories: ['starter', 'dessert'],
    });

    expect(prismaMock.user.create).toHaveBeenCalledWith({
      data: {
        firstName: 'Léa',
        lastName: 'Martin',
        role: 'COOK',
        categories: ['starter', 'dessert'],
      },
    });
    expect(user.categories).toEqual(['starter', 'dessert']);
    expect(events).toEqual([{ type: 'user-created', data: user }]);
  });

  it('updates the dish types of a cook only', async () => {
    const cook = await service.updateCategories('user-1', ['mainCourse']);
    expect(cook.categories).toEqual(['mainCourse']);

    role = 'WAITER';
    await expect(
      service.updateCategories('user-1', ['mainCourse']),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('shares the tables of a deleted waiter before deleting him', async () => {
    role = 'WAITER';
    await service.remove('user-1');

    expect(tablesServiceMock.redistributeTablesOf).toHaveBeenCalledWith(
      'user-1',
    );
    expect(events).toEqual([{ type: 'user-deleted', data: { id: 'user-1' } }]);
  });
});
