import { Injectable, NotFoundException } from '@nestjs/common';
import {
  StaffRole,
  USER_EVENTS,
  UserDto,
  type CreateUserDto,
} from '@web-temps-reel/shared';
import { Observable, Subject } from 'rxjs';
import { Role } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type UserEvent = { type: string; data: unknown };

const ROLE_TO_DB: Record<StaffRole, Role> = {
  waiter: Role.WAITER,
  cook: Role.COOK,
};

const ROLE_FROM_DB: Partial<Record<Role, StaffRole>> = {
  [Role.WAITER]: 'waiter',
  [Role.COOK]: 'cook',
};

const STAFF_ROLES_IN_DB = Object.values(ROLE_TO_DB);

@Injectable()
export class UserService {
  private readonly events$ = new Subject<UserEvent>();

  constructor(private readonly prisma: PrismaService) {}

  async create(createUserDto: CreateUserDto): Promise<UserDto> {
    const user = await this.prisma.user.create({
      data: { ...createUserDto, role: ROLE_TO_DB[createUserDto.role] },
    });

    const dto = this.toDto(user);
    this.events$.next({ type: USER_EVENTS.CREATED, data: dto });
    return dto;
  }

  async findAll(): Promise<UserDto[]> {
    const users = await this.prisma.user.findMany({
      where: { role: { in: STAFF_ROLES_IN_DB } },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    return users.map((user) => this.toDto(user));
  }

  async findOne(id: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('Membre du personnel introuvable');
    }
    return this.toDto(user);
  }

  async remove(id: string): Promise<{ id: string }> {
    await this.findOne(id);
    await this.prisma.user.delete({ where: { id } });

    this.events$.next({ type: USER_EVENTS.DELETED, data: { id } });
    return { id };
  }

  getEvents(): Observable<UserEvent> {
    return this.events$.asObservable();
  }

  private toDto(user: {
    id: string;
    firstName: string;
    lastName: string;
    role: Role;
  }): UserDto {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      role: ROLE_FROM_DB[user.role] ?? 'waiter',
    };
  }
}
