import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { TableAvailabilityNotifier } from './table-availability.notifier';
import { TablesService } from './tables.service';

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

describe('TablesService', () => {
  let service: TablesService;
  let notifier: TableAvailabilityNotifier;
  let freeTables: Array<{ id: string; maxNumberOfGuests: number }>;

  const prismaMock = {
    restaurant: {
      findFirst: jest.fn(() => Promise.resolve({ id: 'restaurant-1' })),
    },
    table: {
      findMany: jest.fn(() => Promise.resolve(freeTables)),
    },
  };

  beforeEach(async () => {
    freeTables = [
      { id: 'table-2', maxNumberOfGuests: 2 },
      { id: 'table-4', maxNumberOfGuests: 4 },
    ];

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TablesService,
        TableAvailabilityNotifier,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get(TablesService);
    notifier = module.get(TableAvailabilityNotifier);
  });

  it('computes the availability for a party', async () => {
    const availability = await service.getAvailability({
      date: new Date('2026-12-01T19:00:00.000Z'),
      howMany: 5,
    });

    expect(availability.available).toBe(true);
    expect(availability.freeSeats).toBe(6);
    expect(availability.suggestedTables?.map(({ id }) => id)).toEqual([
      'table-2',
      'table-4',
    ]);
  });

  it('reports unavailability when no combination fits', async () => {
    const availability = await service.getAvailability({
      date: new Date('2026-12-01T19:00:00.000Z'),
      howMany: 7,
    });

    expect(availability.available).toBe(false);
    expect(availability.suggestedTables).toBeNull();
  });

  it('answers immediately when the client has no version', async () => {
    const result = await service.waitForAvailability(
      { date: new Date(), howMany: 2 },
      undefined,
      new AbortController().signal,
    );

    expect(result.version).toBe('table-2,table-4');
  });

  it('holds the request until the availability changes', async () => {
    const criteria = { date: new Date(), howMany: 2 };
    const pending = service.waitForAvailability(
      criteria,
      'table-2,table-4',
      new AbortController().signal,
    );

    await new Promise((resolve) => setImmediate(resolve));
    freeTables = [{ id: 'table-4', maxNumberOfGuests: 4 }];
    notifier.notifyChange();

    const result = await pending;
    expect(result.version).toBe('table-4');
    expect(result.available).toBe(true);
  });

  it('releases the request when the client disconnects', async () => {
    const abortController = new AbortController();
    const pending = service.waitForAvailability(
      { date: new Date(), howMany: 2 },
      'table-2,table-4',
      abortController.signal,
    );

    await new Promise((resolve) => setImmediate(resolve));
    abortController.abort();

    const result = await pending;
    expect(result.version).toBe('table-2,table-4');
  });
});
