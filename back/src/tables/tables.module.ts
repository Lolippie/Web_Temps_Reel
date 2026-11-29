import { Module } from '@nestjs/common';
import { TablesService } from './tables.service';
import { TablesController } from './tables.controller';
import { TableAvailabilityNotifier } from './table-availability.notifier';

@Module({
  controllers: [TablesController],
  providers: [TablesService, TableAvailabilityNotifier],
  exports: [TableAvailabilityNotifier],
})
export class TablesModule {}
