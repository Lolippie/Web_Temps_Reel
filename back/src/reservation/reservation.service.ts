import { Injectable } from '@nestjs/common';
import { PrismaClient } from '../../generated/prisma/client';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { Subject } from 'rxjs';
import { UpdateReservationDto } from './dto/update-reservation.dto';

@Injectable()
export class ReservationService {
  private readonly prisma = new PrismaClient();
  private readonly events$ = new Subject<any>();

  async create(createReservationDto: CreateReservationDto) {
    const reservation = await this.prisma.reservation.create({
      data: createReservationDto,
    });

    this.emit('reservation-created', reservation);

    return reservation;
  }

  findAll() {
    return this.prisma.reservation.findMany({
      orderBy: {
        id: 'asc',
      },
    });
  }

  getLength(){
    return this.prisma.reservation.count();
  }

  findOne(id: string) {
    return this.prisma.reservation.findUnique({
      where: {
        id,
      },
    });
  }

  async update(id: string, updateReservationDto: UpdateReservationDto) {
    const reservation = await this.prisma.reservation.update({
      where: { id },
      data: updateReservationDto,
    });

    this.emit('reservation-updated', reservation);
    return reservation;
  }

  async remove(id: string) {
    const reservation = await this.prisma.reservation.delete({
      where: {
        id,
      },
    });

    this.emit('reservation-deleted', {
      id: reservation.id,
    });

    return reservation;
  }

  getEvents() {
    return this.events$.asObservable();
  }

  private emit(type: string, data: unknown) {
    this.events$.next({ type, data });
  }
}
