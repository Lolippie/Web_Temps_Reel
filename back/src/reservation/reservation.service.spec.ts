import {
  RESERVATION_ERROR_CODES,
  RESERVATION_ERROR_MESSAGES,
} from '@web-temps-reel/shared';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { TableAvailabilityNotifier } from '../tables/table-availability.notifier';
import {
  ReservationService,
  selectTablesForReservation,
} from './reservation.service';
jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

describe('ReservationService', () => {
  type MockTransaction = {
    restaurant: {
      findFirst: () => Promise<{
        id: string;
        menuOptions: {
          drink: string[];
          starter: string[];
          mainCourse: string[];
          dessert: string[];
        };
      }>;
    };
    $queryRaw: (
      query: TemplateStringsArray,
      ...values: string[]
    ) => Promise<unknown>;
    table: {
      findMany: (
        args: unknown,
      ) => Promise<Array<{ id: string; maxNumberOfGuests: number }>>;
    };
    reservation: {
      create: (args: ReservationCreateArgs) => Promise<{ id: string }>;
    };
  };
  type ReservationCreateArgs = {
    data: {
      nameBooker: string;
      firstNameBooker: string;
      howMany: number;
      date: Date;
      restaurantId: string;
      tables: { connect: Array<{ id: string }> };
    };
  };
  type TransactionOperation = (tx: MockTransaction) => Promise<unknown>;

  let service: ReservationService;
  let tx: MockTransaction;
  const prismaMock = {
    $transaction: jest.fn((operation: TransactionOperation) => operation(tx)),
  };
  const emptyMenu = {
    drink: [],
    starter: [],
    mainCourse: [],
    dessert: [],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservationService,
        { provide: PrismaService, useValue: prismaMock },
        TableAvailabilityNotifier,
      ],
    }).compile();

    service = module.get<ReservationService>(ReservationService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('selects the smallest number of tables that fits the party', () => {
    const tables = [
      { id: 'table-1', maxNumberOfGuests: 4 },
      { id: 'table-2', maxNumberOfGuests: 4 },
      { id: 'table-3', maxNumberOfGuests: 6 },
      { id: 'table-4', maxNumberOfGuests: 2 },
    ];

    expect(selectTablesForReservation(tables, 10)).toEqual([
      tables[0],
      tables[2],
    ]);
  });

  it('does not allocate more than three tables', () => {
    const tables = Array.from({ length: 4 }, (_, index) => ({
      id: `table-${index}`,
      maxNumberOfGuests: 3,
    }));

    expect(selectTablesForReservation(tables, 10)).toBeNull();
  });

  it('allocates tables and checks the full 90-minute reservation interval', async () => {
    const date = new Date('2026-11-20T18:00:00.000Z');
    const tables = [
      { id: 'table-1', maxNumberOfGuests: 4 },
      { id: 'table-2', maxNumberOfGuests: 6 },
    ];
    let createArgs: ReservationCreateArgs | undefined;
    tx = {
      restaurant: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'restaurant-1',
          menuOptions: emptyMenu,
        }),
      },
      $queryRaw: jest.fn(),
      table: { findMany: jest.fn().mockResolvedValue(tables) },
      reservation: {
        create: jest.fn((args: ReservationCreateArgs) => {
          createArgs = args;
          return Promise.resolve({ id: 'reservation-1' });
        }),
      },
    };

    await service.create({
      nameBooker: 'Alex',
      firstNameBooker: 'Alex',
      howMany: 10,
      date,
    });

    expect(tx.table.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          restaurantId: 'restaurant-1',
          reservations: {
            none: {
              date: {
                gt: new Date('2026-11-20T16:30:00.000Z'),
                lt: new Date('2026-11-20T19:30:00.000Z'),
              },
            },
          },
        },
      }),
    );
    expect(createArgs?.data.tables.connect).toEqual([
      { id: 'table-1' },
      { id: 'table-2' },
    ]);
  });

  it('reports a conflict when the available tables cannot seat the party', async () => {
    tx = {
      restaurant: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'restaurant-1',
          menuOptions: emptyMenu,
        }),
      },
      $queryRaw: jest.fn(),
      table: { findMany: jest.fn().mockResolvedValue([]) },
      reservation: { create: jest.fn() },
    };

    await expect(
      service.create({
        nameBooker: 'Alex',
        firstNameBooker: 'Alex',
        howMany: 2,
        date: new Date('2026-11-20T18:00:00.000Z'),
      }),
    ).rejects.toMatchObject({
      response: {
        code: RESERVATION_ERROR_CODES.NO_TABLES_AVAILABLE,
        message: RESERVATION_ERROR_MESSAGES.NO_TABLES_AVAILABLE,
      },
      status: 409,
    });
    expect(tx.reservation.create).not.toHaveBeenCalled();
  });
});
