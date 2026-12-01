import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  Sse,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  createTableSchema,
  tableAvailabilityQuerySchema,
  updateTableSchema,
  type CreateTableDto,
  type TableAvailabilityQuery,
  type UpdateTableDto,
} from '@web-temps-reel/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EventBus } from '../realtime/event-bus';
import { TablesService } from './tables.service';

@Controller('tables')
export class TablesController {
  constructor(
    private readonly tablesService: TablesService,
    private readonly events: EventBus,
  ) {}

  @Get()
  findAll() {
    return this.tablesService.findAll();
  }

  @Post()
  create(@Body(new ZodValidationPipe(createTableSchema)) body: CreateTableDto) {
    return this.tablesService.create(body);
  }

  /** SSE : création, modification (occupation, zone, retrait), suppression. */
  @Sse('events')
  stream() {
    return this.events.stream('tables');
  }

  /**
   * Long polling de disponibilité :
   * GET /tables/availability?date=<ISO>&howMany=<n>&version=<dernière version reçue>
   * (&excludeReservationId=<id> quand un serveur modifie une réservation)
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
      {
        date: query.date,
        howMany: query.howMany,
        excludeReservationId: query.excludeReservationId,
      },
      query.version,
      abortController.signal,
    );
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateTableSchema)) body: UpdateTableDto,
  ) {
    return this.tablesService.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.tablesService.remove(id);
  }
}
