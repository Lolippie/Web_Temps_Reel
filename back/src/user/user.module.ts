import { Module } from '@nestjs/common';
import { TablesModule } from '../tables/tables.module';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
  imports: [TablesModule],
  controllers: [UserController],
  providers: [UserService],
})
export class UserModule {}
