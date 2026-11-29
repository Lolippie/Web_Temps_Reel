import {
  allocateTables,
  blockingWindow,
  canBeSeated,
  getTableFloorInfo,
  parseMenuLines,
  pickResponsibleWaiter,
  selectTablesForReservation,
  type AllocatableTable,
  type ReservationDto,
  type TableDto,
} from '@web-temps-reel/shared';

const MIN = 60 * 1000;
const table = (
  id: string,
  maxNumberOfGuests: number,
  waiterId: string | null,
): AllocatableTable => ({ id, maxNumberOfGuests, waiterId });

describe('selectTablesForReservation (shared)', () => {
  it('uses as few tables as possible, then wastes as few seats as possible', () => {
    const tables = [
      table('t2', 2, null),
      table('t4', 4, null),
      table('t6', 6, null),
    ];
    expect(selectTablesForReservation(tables, 4)?.map(({ id }) => id)).toEqual([
      't4',
    ]);
    expect(selectTablesForReservation(tables, 8)?.map(({ id }) => id)).toEqual([
      't2',
      't6',
    ]);
    expect(selectTablesForReservation(tables, 13)).toBeNull();
  });
});

describe('allocateTables (shared)', () => {
  it('books on the waiter who has the most free tables', () => {
    const allocation = allocateTables(
      [
        table('a1', 4, 'alice'),
        table('b1', 4, 'bob'),
        table('b2', 2, 'bob'),
        table('b3', 2, 'bob'),
      ],
      4,
    );
    expect(allocation).toEqual({
      tables: [table('b1', 4, 'bob')],
      waiterId: 'bob',
    });
  });

  it('breaks ties with the waiter who has fewer reservations on the slot', () => {
    const allocation = allocateTables(
      [table('a1', 4, 'alice'), table('b1', 4, 'bob')],
      2,
      new Map([['alice', 3]]),
    );
    expect(allocation?.waiterId).toBe('bob');
  });

  it('falls back to the next waiter, then mixes zones as a last resort', () => {
    const tables = [
      table('a1', 2, 'alice'),
      table('a2', 2, 'alice'),
      table('a3', 2, 'alice'),
      table('b1', 6, 'bob'),
    ];
    // 6 personnes : Alice (3 tables libres) est prioritaire et peut les asseoir (3 x 2).
    expect(allocateTables(tables, 6)?.waiterId).toBe('alice');
    // 8 personnes : aucune zone seule ne suffit -> on mélange les zones.
    const mixed = allocateTables(tables, 8);
    expect(mixed?.tables.map(({ id }) => id).sort()).toEqual(['a1', 'b1']);
  });

  it('gives the reservation to the waiter with the most tables in it', () => {
    expect(
      pickResponsibleWaiter([
        table('a1', 2, 'alice'),
        table('b1', 2, 'bob'),
        table('b2', 2, 'bob'),
      ]),
    ).toBe('bob');
  });
});

describe('reservation timing (shared)', () => {
  const date = new Date('2026-12-01T19:00:00Z');

  it('blocks tables 1 h 30 for small groups and 2 h for groups of 6+', () => {
    const small = blockingWindow(
      { date, howMany: 4, status: 'confirmed', seatedAt: null },
      date,
    );
    const large = blockingWindow(
      { date, howMany: 6, status: 'confirmed', seatedAt: null },
      date,
    );
    expect(small?.end.getTime()).toBe(date.getTime() + 90 * MIN);
    expect(large?.end.getTime()).toBe(date.getTime() + 120 * MIN);
  });

  it('releases a confirmed reservation whose guests are more than 1 h late', () => {
    const late = new Date(date.getTime() + 61 * MIN);
    expect(
      blockingWindow(
        { date, howMany: 2, status: 'confirmed', seatedAt: null },
        late,
      ),
    ).toBeNull();
    expect(
      canBeSeated(
        { date, howMany: 2, status: 'confirmed', seatedAt: null },
        late,
      ),
    ).toBe(false);
  });

  it('allows seating from 30 minutes before the reservation', () => {
    const reservation = {
      date,
      howMany: 2,
      status: 'confirmed' as const,
      seatedAt: null,
    };
    expect(canBeSeated(reservation, new Date(date.getTime() - 31 * MIN))).toBe(
      false,
    );
    expect(canBeSeated(reservation, new Date(date.getTime() - 30 * MIN))).toBe(
      true,
    );
  });
});

describe('getTableFloorInfo (shared)', () => {
  const now = new Date('2026-12-01T18:40:00Z');
  const tableDto: TableDto = {
    id: 't1',
    number: 1,
    maxNumberOfGuests: 4,
    occupied: false,
    waiterId: null,
    retiring: false,
  };
  const reservation = (overrides: Partial<ReservationDto>): ReservationDto => ({
    id: 'r1',
    nameBooker: 'Durand',
    firstNameBooker: 'Paul',
    howMany: 2,
    date: new Date('2026-12-01T19:00:00Z'),
    status: 'confirmed',
    waiterId: null,
    tableIds: ['t1'],
    seatedAt: null,
    ...overrides,
  });

  it('shows "reserved soon" within 30 minutes of a reservation', () => {
    expect(getTableFloorInfo(tableDto, [reservation({})], now).state).toBe(
      'reserved-soon',
    );
    expect(
      getTableFloorInfo(
        tableDto,
        [reservation({ date: new Date('2026-12-01T19:30:00Z') })],
        now,
      ).state,
    ).toBe('free');
  });

  it('shows occupied when a reservation is seated', () => {
    expect(
      getTableFloorInfo(tableDto, [reservation({ status: 'seated' })], now)
        .state,
    ).toBe('occupied');
  });
});

describe('parseMenuLines (shared)', () => {
  it('reads "Dish : ingredient, ingredient" lines', () => {
    expect(
      parseMenuLines('Salade : tomate, œuf\nEau\n\nSalade : doublon'),
    ).toEqual([
      { name: 'Salade', ingredients: ['tomate', 'œuf'] },
      { name: 'Eau', ingredients: [] },
    ]);
  });
});
