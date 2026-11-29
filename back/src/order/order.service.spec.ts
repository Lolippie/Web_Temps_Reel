import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ORDER_EVENTS } from '@web-temps-reel/shared';
import { PrismaService } from '../prisma/prisma.service';
import { EventBus } from '../realtime/event-bus';
import { OrderService } from './order.service';

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

describe('OrderService', () => {
  let service: OrderService;
  let events: Array<{ type: string }>;
  let reservationStatus: string;
  let itemStatus: string;

  const orderRecord = (items: Array<Record<string, unknown>>) => ({
    id: 'o-1',
    reservationId: 'r-1',
    waiterId: 'w-1',
    waiterName: 'Lucas Bernard',
    createdAt: new Date(),
    reservation: {
      nameBooker: 'Durand',
      firstNameBooker: 'Paul',
      tables: [{ number: 2 }],
    },
    items: items.map((item, index) => ({
      id: `i-${index}`,
      status: 'TODO',
      removedIngredients: [],
      ...item,
    })),
  });

  const prismaMock = {
    reservation: {
      findUnique: jest.fn(() =>
        Promise.resolve({ id: 'r-1', status: reservationStatus }),
      ),
    },
    user: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === 'cook-1'
            ? { id: 'cook-1', role: 'COOK', categories: ['starter', 'dessert'] }
            : {
                id: 'w-1',
                role: 'WAITER',
                firstName: 'Lucas',
                lastName: 'Bernard',
              },
        ),
      ),
    },
    restaurant: {
      findFirst: jest.fn(() =>
        Promise.resolve({
          menuOptions: {
            drink: ['Eau'],
            starter: [{ name: 'Salade', ingredients: ['tomate', 'noix'] }],
            mainCourse: [],
            dessert: [],
          },
        }),
      ),
    },
    order: {
      create: jest.fn(
        ({
          data,
        }: {
          data: { items: { create: Array<Record<string, unknown>> } };
        }) => Promise.resolve(orderRecord(data.items.create)),
      ),
      findMany: jest.fn(() => Promise.resolve([])),
      findUniqueOrThrow: jest.fn(() =>
        Promise.resolve(
          orderRecord([
            {
              category: 'starter',
              name: 'Salade',
              quantity: 1,
              status: itemStatus,
            },
          ]),
        ),
      ),
    },
    orderItem: {
      findUnique: jest.fn(() =>
        Promise.resolve({ id: 'i-0', orderId: 'o-1', status: itemStatus }),
      ),
      update: jest.fn(({ data }: { data: { status: string } }) => {
        itemStatus = data.status;
        return Promise.resolve({});
      }),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    reservationStatus = 'SEATED';
    itemStatus = 'TODO';
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrderService,
        EventBus,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get(OrderService);
    events = [];
    module
      .get(EventBus)
      .stream('orders')
      .subscribe((event) => events.push(event));
  });

  it('creates an order with removed ingredients and broadcasts it', async () => {
    const order = await service.create({
      reservationId: 'r-1',
      waiterId: 'w-1',
      items: [
        {
          category: 'starter',
          name: 'Salade',
          quantity: 2,
          removedIngredients: ['noix'],
        },
        { category: 'drink', name: 'Eau', quantity: 1, removedIngredients: [] },
      ],
    });

    expect(order.tableNumbers).toEqual([2]);
    expect(order.reservationName).toBe('Paul Durand');
    expect(order.items[0]).toMatchObject({
      name: 'Salade',
      quantity: 2,
      removedIngredients: ['noix'],
      status: 'todo',
    });
    expect(events[0].type).toBe(ORDER_EVENTS.CREATED);
  });

  it('only accepts dishes and ingredients from the menu', async () => {
    await expect(
      service.create({
        reservationId: 'r-1',
        waiterId: 'w-1',
        items: [
          {
            category: 'starter',
            name: 'Pizza',
            quantity: 1,
            removedIngredients: [],
          },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.create({
        reservationId: 'r-1',
        waiterId: 'w-1',
        items: [
          {
            category: 'starter',
            name: 'Salade',
            quantity: 1,
            removedIngredients: ['thon'],
          },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('requires the guests to be seated', async () => {
    reservationStatus = 'CONFIRMED';
    await expect(
      service.create({
        reservationId: 'r-1',
        waiterId: 'w-1',
        items: [
          {
            category: 'drink',
            name: 'Eau',
            quantity: 1,
            removedIngredients: [],
          },
        ],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('filters the kitchen board on the dish types of the cook', async () => {
    await service.findForKitchen('cook-1');

    expect(prismaMock.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          items: {
            some: {
              category: { in: ['starter', 'dessert'] },
              status: { not: 'SERVED' },
            },
          },
        },
      }),
    );
  });

  it('lets the kitchen mark a line ready, then the waiter serve it', async () => {
    const ready = await service.updateItemStatus('i-0', 'ready');
    expect(ready.items[0].status).toBe('ready');
    expect(events[0].type).toBe(ORDER_EVENTS.UPDATED);

    await expect(
      service.updateItemStatus('i-0', 'todo'),
    ).rejects.toBeInstanceOf(ConflictException);
    const served = await service.updateItemStatus('i-0', 'served');
    expect(served.items[0].status).toBe('served');
  });
});
