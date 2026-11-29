import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  cookCategoriesSchema,
  USER_EVENTS,
  type MenuCategory,
  type ParsedCreateUserDto,
  type UserDto,
} from '@web-temps-reel/shared';
import { Role, type User } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventBus } from '../realtime/event-bus';
import { TablesService } from '../tables/tables.service';
import {
  STAFF_ROLES_IN_DB,
  staffRoleFromDb,
  staffRoleToDb,
} from './staff-role.mapper';

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tablesService: TablesService,
    private readonly events: EventBus,
  ) {}

  async create(dto: ParsedCreateUserDto): Promise<UserDto> {
    const user = await this.prisma.user.create({
      data: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        role: staffRoleToDb(dto.role),
        categories: dto.categories,
      },
    });
    return this.publish(USER_EVENTS.CREATED, user);
  }

  async findAll(): Promise<UserDto[]> {
    const users = await this.prisma.user.findMany({
      where: { role: { in: STAFF_ROLES_IN_DB } },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    return users.map((user) => this.toDto(user));
  }

  async findOne(id: string): Promise<UserDto> {
    return this.toDto(await this.findUser(id));
  }

  /** Types de plats dont s'occupe un cuisinier. */
  async updateCategories(
    id: string,
    categories: MenuCategory[],
  ): Promise<UserDto> {
    const user = await this.findUser(id);
    if (user.role !== Role.COOK) {
      throw new BadRequestException(
        'Seuls les cuisiniers ont des types de plats.',
      );
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: { categories: [...new Set(categories)] },
    });
    return this.publish(USER_EVENTS.UPDATED, updated);
  }

  /** Supprime un membre du personnel ; les tables d'un serveur sont réparties. */
  async remove(id: string): Promise<{ id: string }> {
    const user = await this.findUser(id);
    if (user.role === Role.WAITER) {
      await this.tablesService.redistributeTablesOf(id);
    }
    await this.prisma.user.delete({ where: { id } });

    this.events.emit('users', USER_EVENTS.DELETED, { id });
    return { id };
  }

  private async findUser(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('Membre du personnel introuvable');
    }
    return user;
  }

  private publish(type: string, user: User): UserDto {
    const dto = this.toDto(user);
    this.events.emit('users', type, dto);
    return dto;
  }

  private toDto(user: User): UserDto {
    const categories = cookCategoriesSchema.safeParse(user.categories);
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      role: staffRoleFromDb(user.role) ?? 'waiter',
      categories: categories.success ? categories.data : [],
    };
  }
}
