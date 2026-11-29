import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Sse,
} from '@nestjs/common';
import {
  createReservationSchema,
  createWalkInSchema,
  updateReservationSchema,
  type CreateReservationDto,
  type CreateWalkInDto,
  type UpdateReservationDto,
} from '@web-temps-reel/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EventBus } from '../realtime/event-bus';
import { ReservationService } from './reservation.service';

@Controller('reservation')
export class ReservationController {
  constructor(
    private readonly reservationService: ReservationService,
    private readonly events: EventBus,
  ) {}

  @Post()
  create(
    @Body(new ZodValidationPipe(createReservationSchema))
    body: CreateReservationDto,
  ) {
    return this.reservationService.create(body);
  }

  /** Clients sans réservation installés par un serveur. */
  @Post('walk-in')
  createWalkIn(
    @Body(new ZodValidationPipe(createWalkInSchema)) body: CreateWalkInDto,
  ) {
    return this.reservationService.createWalkIn(body);
  }

  @Get()
  findAll() {
    return this.reservationService.findAll();
  }

  // Doit être déclaré avant ':id', sinon GET /reservation/events est capturé par findOne.
  @Sse('events')
  stream() {
    return this.events.stream('reservations');
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.reservationService.findOne(id);
  }

  @Post(':id/seat')
  seat(@Param('id') id: string) {
    return this.reservationService.seat(id);
  }

  @Post(':id/complete')
  complete(@Param('id') id: string) {
    return this.reservationService.complete(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateReservationSchema))
    body: UpdateReservationDto,
  ) {
    return this.reservationService.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.reservationService.remove(id);
  }
}
