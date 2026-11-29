import { Injectable, NotFoundException } from '@nestjs/common';
import {
  TABLE_AVAILABILITY_LONG_POLL_TIMEOUT_MS,
  TableAvailabilityDto,
} from '@web-temps-reel/shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  reservationOverlapWindow,
  selectTablesForReservation,
} from './table-allocation';
import { TableAvailabilityNotifier } from './table-availability.notifier';

export type AvailabilityCriteria = {
  date: Date;
  howMany: number;
};

@Injectable()
export class TablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: TableAvailabilityNotifier,
  ) {}

  findAll() {
    return this.prisma.table.findMany({
      orderBy: { maxNumberOfGuests: 'asc' },
    });
  }

  async findOne(id: string) {
    const table = await this.prisma.table.findUnique({ where: { id } });
    if (!table) {
      throw new NotFoundException('Table introuvable');
    }
    return table;
  }

  /** Disponibilité instantanée des tables pour un créneau et un groupe. */
  async getAvailability({
    date,
    howMany,
  }: AvailabilityCriteria): Promise<TableAvailabilityDto> {
    const restaurant = await this.prisma.restaurant.findFirst({
      select: { id: true },
    });
    if (!restaurant) {
      throw new NotFoundException('Aucun restaurant trouvé');
    }

    const { start, end } = reservationOverlapWindow(date);
    const freeTables = await this.prisma.table.findMany({
      where: {
        restaurantId: restaurant.id,
        reservations: { none: { date: { gt: start, lt: end } } },
      },
      select: { id: true, maxNumberOfGuests: true },
      orderBy: [{ maxNumberOfGuests: 'asc' }, { id: 'asc' }],
    });

    const suggestedTables = selectTablesForReservation(freeTables, howMany);
    const freeSeats = freeTables.reduce(
      (total, table) => total + table.maxNumberOfGuests,
      0,
    );

    return {
      date,
      howMany,
      available: suggestedTables !== null,
      freeTables,
      freeSeats,
      suggestedTables,
      version: freeTables.map(({ id }) => id).join(',') || 'none',
    };
  }

  /**
   * Long polling : attend que la disponibilité diffère de `knownVersion`
   * (ou expire après le timeout), puis renvoie l'état courant.
   * Sans `knownVersion`, répond immédiatement.
   */
  async waitForAvailability(
    criteria: AvailabilityCriteria,
    knownVersion: string | undefined,
    signal: AbortSignal,
  ): Promise<TableAvailabilityDto> {
    const deadline = Date.now() + TABLE_AVAILABILITY_LONG_POLL_TIMEOUT_MS;

    let notifierVersion = this.notifier.currentVersion;
    let availability = await this.getAvailability(criteria);

    while (
      knownVersion !== undefined &&
      availability.version === knownVersion &&
      !signal.aborted
    ) {
      const changed = await this.notifier.waitForChange(
        notifierVersion,
        deadline - Date.now(),
        signal,
      );
      if (!changed) {
        break;
      }

      notifierVersion = this.notifier.currentVersion;
      availability = await this.getAvailability(criteria);
    }

    return availability;
  }
}
