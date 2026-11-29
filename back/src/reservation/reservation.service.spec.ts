import { ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  RESERVATION_ERROR_CODES,
  RESERVATION_EVENTS,
  WALK_IN_NAME,
} from '@web-temps-reel/shared';
import { PrismaService } from '../prisma/prisma.service';
import { EventBus } from '../realtime/event-bus';
import { TableAvailabilityNotifier } from '../realtime/table-availability.notifier';
import { TablesService } from '../tables/tables.service';
import { ReservationService } from './reservation.service';

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

const MIN = 60 * 1000;

describe('ReservationService', () => {
  let service: ReservationService;
  let events: Array<{ type: string; data: unknown }>;
  let stored: Record<string, unknown> | null;

  const record = (overrides: Record<string, unknown> = {}) => ({
    id: 'r-1',
    nameBooker: 'Durand',
    firstNameBooker: 'Paul',
    howMany: 4,
    date: new Date(Date.now() + 10 * MIN),
    status: 'CONFIRMED',
    seatedAt: null,
    waiterId: 'bob',
    restaurantId: 'restaurant-1',
    tables: [{ id: 't3' }],
    ...overrides,
  });

  const tx = {
    restaurant: {
      findFirst: jest.fn(() => Promise.resolve({ id: 'restaurant-1' })),
    },
    $queryRaw: jest.fn(() => Promise.resolve([])),
    reservation: {
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve(
          record({
            ...data,
            tables: (data.tables as { connect: { id: string }[] }).connect,
          }),
        ),
      ),
      findUnique: jest.fn(() => Promise.resolve(stored)),
      update: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...stored, ...data }),
      ),
      findMany: jest.fn(() => Promise.resolve([])),
    },
  };
  const prismaMock = {
    ...tx,
    $transaction: jest.fn((operation: (client: typeof tx) => unknown) =>
      operation(tx),
    ),
  };
  const tablesServiceMock = {
    findFreeTables: jest.fn(),
    setOccupied: jest.fn((_db: unknown, ids: string[], occupied: boolean) =>
      Promise.resolve(ids.map((id) => ({ id, occupied }))),
    ),
    publishTables: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    stored = null;
    tablesServiceMock.findFreeTables.mockResolvedValue({
      freeTables: [
        { id: 't1', maxNumberOfGuests: 2, waiterId: 'alice' },
        { id: 't2', maxNumberOfGuests: 4, waiterId: 'bob' },
        { id: 't3', maxNumberOfGuests: 4, waiterId: 'bob' },
      ],
      reservationsByWaiter: new Map(),
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservationService,
        EventBus,
        TableAvailabilityNotifier,
        { provide: PrismaService, useValue: prismaMock },
        { provide: TablesService, useValue: tablesServiceMock },
      ],
    }).compile();

    service = module.get(ReservationService);
    events = [];
    module
      .get(EventBus)
      .stream('reservations')
      .subscribe((event) => events.push(event));
  });

  it('books on the zone of the waiter with the most free tables', async () => {
    const reservation = await service.create({
      nameBooker: 'Durand',
      firstNameBooker: 'Paul',
      howMany: 4,
      date: new Date('2026-12-01T19:00:00Z'),
    });

    expect(reservation.waiterId).toBe('bob');
    expect(reservation.tableIds).toEqual(['t2']);
    expect(reservation.status).toBe('confirmed');
    expect(events[0].type).toBe(RESERVATION_EVENTS.CREATED);
  });

  it('reports a conflict when no tables can seat the party', async () => {
    await expect(
      service.create({
        nameBooker: 'Durand',
        firstNameBooker: 'Paul',
        howMany: 20,
        date: new Date('2026-12-01T19:00:00Z'),
      }),
    ).rejects.toMatchObject({
      response: { code: RESERVATION_ERROR_CODES.NO_TABLES_AVAILABLE },
      status: 409,
    });
    expect(tx.reservation.create).not.toHaveBeenCalled();
  });

  it('seats a reservation and occupies its tables', async () => {
    stored = record();
    const reservation = await service.seat('r-1');

    expect(reservation.status).toBe('seated');
    expect(reservation.seatedAt).toBeInstanceOf(Date);
    expect(tablesServiceMock.setOccupied).toHaveBeenCalledWith(
      tx,
      ['t3'],
      true,
    );
    expect(tablesServiceMock.publishTables).toHaveBeenCalled();
  });

  it('refuses to seat guests more than 30 minutes early', async () => {
    stored = record({ date: new Date(Date.now() + 45 * MIN) });
    await expect(service.seat('r-1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('frees the tables when the guests leave', async () => {
    stored = record({ status: 'SEATED', seatedAt: new Date() });
    const reservation = await service.complete('r-1');

    expect(reservation.status).toBe('completed');
    expect(tablesServiceMock.setOccupied).toHaveBeenCalledWith(
      tx,
      ['t3'],
      false,
    );
  });

  it('seats walk-in guests on free tables', async () => {
    const reservation = await service.createWalkIn({
      howMany: 3,
      tableIds: ['t2'],
    });

    expect(reservation.nameBooker).toBe(WALK_IN_NAME);
    expect(reservation.status).toBe('seated');
    expect(reservation.waiterId).toBe('bob');
    expect(tablesServiceMock.setOccupied).toHaveBeenCalledWith(
      tx,
      ['t2'],
      true,
    );
  });

  it('refuses a walk-in on tables that are not free or too small', async () => {
    await expect(
      service.createWalkIn({ howMany: 5, tableIds: ['t1'] }),
    ).rejects.toMatchObject({
      response: { code: RESERVATION_ERROR_CODES.TABLES_NOT_FREE },
    });
  });

  it('marks guests more than 1 hour late as no-show', async () => {
    tx.reservation.findMany.mockResolvedValueOnce([{ id: 'r-1' }] as never);
    stored = record({ date: new Date(Date.now() - 61 * MIN) });

    expect(await service.markNoShows()).toBe(1);
    expect(tx.reservation.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'NO_SHOW' } }),
    );
    expect(events.at(-1)?.type).toBe(RESERVATION_EVENTS.UPDATED);
  });
});
