import { Global, Module } from '@nestjs/common';
import { EventBus } from './event-bus';
import { TableAvailabilityNotifier } from './table-availability.notifier';

@Global()
@Module({
  providers: [EventBus, TableAvailabilityNotifier],
  exports: [EventBus, TableAvailabilityNotifier],
})
export class RealtimeModule {}
