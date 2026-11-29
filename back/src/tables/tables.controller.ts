import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  tableAvailabilityQuerySchema,
  type TableAvailabilityQuery,
} from '@web-temps-reel/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TablesService } from './tables.service';

@Controller('tables')
export class TablesController {
  constructor(private readonly tablesService: TablesService) {}

  @Get()
  findAll() {
    return this.tablesService.findAll();
  }

  /**
   * Long polling de disponibilité :
   * GET /tables/availability?date=<ISO>&howMany=<n>&version=<dernière version reçue>
   */
  @Get('availability')
  availability(
    @Query(new ZodValidationPipe(tableAvailabilityQuerySchema))
    query: TableAvailabilityQuery,
    @Res({ passthrough: true }) response: Response,
  ) {
    // Annule l'attente si le client ferme la connexion avant la réponse.
    const abortController = new AbortController();
    response.on('close', () => abortController.abort());

    return this.tablesService.waitForAvailability(
      { date: query.date, howMany: query.howMany },
      query.version,
      abortController.signal,
    );
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.tablesService.findOne(id);
  }
}
