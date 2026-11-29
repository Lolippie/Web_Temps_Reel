import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Sse,
} from '@nestjs/common';
import { ReservationService } from './reservation.service';
import type {
  CreateReservationDto,
  UpdateReservationDto,
} from '@web-temps-reel/shared';
import { Observable } from 'rxjs';
import {
  createReservationSchema,
  type SseEvent,
  updateReservationSchema,
} from '@web-temps-reel/shared';
import { ZodValidationPipe } from 'src/common/zod-validation.pipe';

@Controller('reservation')
export class ReservationController {
  constructor(private readonly reservationService: ReservationService) {}

  @Post()
  create(
    @Body(new ZodValidationPipe(createReservationSchema))
    body: CreateReservationDto,
  ) {
    return this.reservationService.create(body);
  }

  @Get()
  findAll() {
    return this.reservationService.findAll();
  }

  // Doit être déclaré avant ':id', sinon GET /reservation/events est capturé par findOne.
  @Sse('events')
  events(): Observable<SseEvent> {
    return this.reservationService.getEvents();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.reservationService.findOne(id);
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
