import { Module } from '@nestjs/common';
import { UserModule } from './user/user.module';
import { OrderModule } from './order/order.module';
import { ReservationModule } from './reservation/reservation.module';
import { TablesModule } from './tables/tables.module';
import { RestaurantModule } from './restaurant/restaurant.module';
import { PrismaModule } from './prisma/prisma.module';
import { ChatModule } from './chat/chat.module';
import { RealtimeModule } from './realtime/realtime.module';

@Module({
  imports: [
    UserModule,
    OrderModule,
    ReservationModule,
    TablesModule,
    RestaurantModule,
    PrismaModule,
    RealtimeModule,
    ChatModule,
  ],
})
export class AppModule {}
