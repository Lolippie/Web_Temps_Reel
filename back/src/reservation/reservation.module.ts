import { Module } from '@nestjs/common';
import { ReservationService } from './reservation.service';
import { ReservationController } from './reservation.controller';
import { RestaurantModule } from 'src/restaurant/restaurant.module';
import { PrismaModule } from 'src/prisma/prisma.module';
import { TablesModule } from 'src/tables/tables.module';

@Module({
  imports: [RestaurantModule, PrismaModule, TablesModule],
  controllers: [ReservationController],
  providers: [ReservationService],
})
export class ReservationModule {}
