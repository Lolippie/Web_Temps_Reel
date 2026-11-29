import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import {
  createOrderSchema,
  kitchenQuerySchema,
  updateOrderItemStatusSchema,
  type KitchenQuery,
  type ParsedCreateOrderDto,
  type UpdateOrderItemStatusDto,
} from '@web-temps-reel/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EventBus } from '../realtime/event-bus';
import { OrderService } from './order.service';

@Controller('order')
export class OrderController {
  constructor(
    private readonly orderService: OrderService,
    private readonly events: EventBus,
  ) {}

  @Post()
  create(
    @Body(new ZodValidationPipe(createOrderSchema)) body: ParsedCreateOrderDto,
  ) {
    return this.orderService.create(body);
  }

  /** Commandes en cours (board serveur). */
  @Get()
  findActive() {
    return this.orderService.findActive();
  }

  /** Board cuisinier, interrogé en short polling : GET /order/kitchen?cookId=... */
  @Get('kitchen')
  kitchen(
    @Query(new ZodValidationPipe(kitchenQuerySchema)) query: KitchenQuery,
  ) {
    return this.orderService.findForKitchen(query.cookId);
  }

  /** SSE : nouvelles commandes et avancement des lignes (board serveur). */
  @Sse('events')
  stream() {
    return this.events.stream('orders');
  }

  @Patch('items/:id')
  updateItemStatus(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateOrderItemStatusSchema))
    body: UpdateOrderItemStatusDto,
  ) {
    return this.orderService.updateItemStatus(id, body.status);
  }
}
