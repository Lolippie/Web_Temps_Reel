import { ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { EventBus } from '../realtime/event-bus';
import { TableAvailabilityNotifier } from '../realtime/table-availability.notifier';
import { TablesService } from './tables.service';

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

type TableRow = {
  id: string;
  number: number;
  maxNumberOfGuests: number;
  waiterId: string | null;
  occupied: boolean;
  retiring: boolean;
};
type ReservationRow = {
  date: Date;
  howMany: number;
  status: 'CONFIRMED' | 'SEATED';
  seatedAt: Date | null;
  waiterId: string | null;
  tables: { id: string }[];
};

describe('TablesService', () => {
  let service: TablesService;
  let notifier: TableAvailabilityNotifier;
  let tables: TableRow[];
  let reservations: ReservationRow[];

  const row = (
    id: string,
    number: number,
    seats: number,
    waiterId: string | null = null,
  ) => ({
    id,
    number,
    maxNumberOfGuests: seats,
    waiterId,
    occupied: false,
    retiring: false,
  });

  const prismaMock = {
    restaurant: {
      findFirst: jest.fn(() => Promise.resolve({ id: 'restaurant-1' })),
    },
    table: {
      findMany: jest.fn(
        ({ where }: { where?: { retiring?: boolean; waiterId?: string } }) =>
          Promise.resolve(
            tables.filter(
              (table) =>
                (where?.retiring === undefined ||
                  table.retiring === where.retiring) &&
                (where?.waiterId === undefined ||
                  table.waiterId === where.waiterId),
            ),
          ),
      ),
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(tables.find((table) => table.id === where.id) ?? null),
      ),
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<TableRow>;
        }) => {
          const table = tables.find((t) => t.id === where.id)!;
          Object.assign(table, data);
          return Promise.resolve(table);
        },
      ),
      delete: jest.fn(() => Promise.resolve({})),
    },
    reservation: {
      findMany: jest.fn(() => Promise.resolve(reservations)),
    },
    user: {
      findMany: jest.fn(() =>
        Promise.resolve([
          { id: 'bob', _count: { tables: 2 } },
          { id: 'carla', _count: { tables: 0 } },
        ]),
      ),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    tables = [
      row('t1', 1, 2, 'alice'),
      row('t2', 2, 4, 'alice'),
      row('t3', 3, 4, 'bob'),
    ];
    reservations = [];

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TablesService,
        TableAvailabilityNotifier,
        EventBus,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get(TablesService);
    notifier = module.get(TableAvailabilityNotifier);
  });

  it('excludes tables blocked by an overlapping reservation', async () => {
    reservations = [
      {
        date: new Date('2026-12-01T19:00:00Z'),
        howMany: 2,
        status: 'CONFIRMED',
        seatedAt: null,
        waiterId: 'alice',
        tables: [{ id: 't2' }],
      },
    ];

    // 20:00 chevauche 19:00 -> 20:30 (petit groupe : 1 h 30)
    const overlapping = await service.findFreeTables(
      prismaMock as never,
      new Date('2026-12-01T20:00:00Z'),
      2,
      { now: new Date('2026-12-01T12:00:00Z') },
    );
    expect(overlapping.freeTables.map(({ id }) => id)).toEqual(['t1', 't3']);
    expect(overlapping.reservationsByWaiter.get('alice')).toBe(1);

    // 20:30 ne chevauche plus
    const after = await service.findFreeTables(
      prismaMock as never,
      new Date('2026-12-01T20:30:00Z'),
      2,
      { now: new Date('2026-12-01T12:00:00Z') },
    );
    expect(after.freeTables.map(({ id }) => id)).toEqual(['t1', 't2', 't3']);
  });

  it('suggests the zone of the waiter with the most free tables', async () => {
    const availability = await service.getAvailability({
      date: new Date('2026-12-01T19:00:00Z'),
      howMany: 3,
    });
    expect(availability.available).toBe(true);
    expect(availability.suggestedTables?.map(({ id }) => id)).toEqual(['t2']);
    expect(availability.freeSeats).toBe(10);
  });

  it('puts a table with upcoming reservations in retirement instead of deleting it', async () => {
    reservations = [
      {
        date: new Date(Date.now() + 60 * 60 * 1000),
        howMany: 2,
        status: 'CONFIRMED',
        seatedAt: null,
        waiterId: null,
        tables: [{ id: 't1' }],
      },
    ];

    await expect(service.remove('t1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tables[0].retiring).toBe(true);
    expect(prismaMock.table.delete).not.toHaveBeenCalled();
  });

  it('shares a deleted waiter tables with the waiters who have the fewest', async () => {
    await service.redistributeTablesOf('alice');

    // carla (0 table) reçoit t1, puis carla (1) et bob (2) : carla reçoit t2
    expect(tables.find(({ id }) => id === 't1')?.waiterId).toBe('carla');
    expect(tables.find(({ id }) => id === 't2')?.waiterId).toBe('carla');
  });

  it('holds the long polling request until the availability changes', async () => {
    const criteria = { date: new Date('2026-12-01T19:00:00Z'), howMany: 2 };
    const initial = await service.getAvailability(criteria);
    const pending = service.waitForAvailability(
      criteria,
      initial.version,
      new AbortController().signal,
    );

    await new Promise((resolve) => setImmediate(resolve));
    tables = tables.filter(({ id }) => id !== 't1');
    notifier.notifyChange();

    const result = await pending;
    expect(result.version).not.toBe(initial.version);
  });

  it('ignores the reservation being modified when checking availability', async () => {
    await service.getAvailability({
      date: new Date('2026-12-01T19:00:00Z'),
      howMany: 2,
      excludeReservationId: 'r-1',
    });

    const [[query]] = prismaMock.reservation.findMany.mock.calls as unknown as [
      [{ where: { id?: unknown } }],
    ];
    expect(query.where.id).toEqual({ not: 'r-1' });
  });

  it('releases the long polling request when the client disconnects', async () => {
    const criteria = { date: new Date('2026-12-01T19:00:00Z'), howMany: 2 };
    const initial = await service.getAvailability(criteria);
    const abortController = new AbortController();
    const pending = service.waitForAvailability(
      criteria,
      initial.version,
      abortController.signal,
    );

    await new Promise((resolve) => setImmediate(resolve));
    abortController.abort();

    expect((await pending).version).toBe(initial.version);
  });
});
