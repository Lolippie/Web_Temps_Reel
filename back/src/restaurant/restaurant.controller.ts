import { Controller, Get, Body, Patch } from '@nestjs/common';
import { RestaurantService } from './restaurant.service';
import type { UpdateRestaurantDto } from '@web-temps-reel/shared';
import { updateRestaurantSchema } from '@web-temps-reel/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

@Controller('restaurant')
export class RestaurantController {
  constructor(
    private readonly restaurantService: RestaurantService,
  ) {}

  @Get()
  findOne() {
    return this.restaurantService.findOne();
  }

  @Patch()
  update(
    @Body(new ZodValidationPipe(updateRestaurantSchema)) dto: UpdateRestaurantDto,
  ) {
    return this.restaurantService.update(dto);
  }
}
