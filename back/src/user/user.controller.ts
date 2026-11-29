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
  createUserSchema,
  updateCookCategoriesSchema,
  type ParsedCreateUserDto,
  type UpdateCookCategoriesDto,
} from '@web-temps-reel/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EventBus } from '../realtime/event-bus';
import { UserService } from './user.service';

@Controller('user')
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly events: EventBus,
  ) {}

  @Post()
  create(
    @Body(new ZodValidationPipe(createUserSchema)) body: ParsedCreateUserDto,
  ) {
    return this.userService.create(body);
  }

  @Get()
  findAll() {
    return this.userService.findAll();
  }

  // Déclaré avant ':id', sinon GET /user/events est capturé par findOne.
  @Sse('events')
  stream() {
    return this.events.stream('users');
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.userService.findOne(id);
  }

  /** Types de plats d'un cuisinier (manager). */
  @Patch(':id/categories')
  updateCategories(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateCookCategoriesSchema))
    body: UpdateCookCategoriesDto,
  ) {
    return this.userService.updateCategories(id, body.categories);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.userService.remove(id);
  }
}
