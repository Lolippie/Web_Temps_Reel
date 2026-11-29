import { Injectable, NotFoundException } from '@nestjs/common';
import {
  USER_EVENTS,
  type CreateUserDto,
  type SseEvent,
  type UserDto,
} from '@web-temps-reel/shared';
import { Observable, Subject } from 'rxjs';
import type { User } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  STAFF_ROLES_IN_DB,
  staffRoleFromDb,
  staffRoleToDb,
} from './staff-role.mapper';

@Injectable()
export class UserService {
  private readonly events$ = new Subject<SseEvent>();

  constructor(private readonly prisma: PrismaService) {}

  async create(createUserDto: CreateUserDto): Promise<UserDto> {
    const user = await this.prisma.user.create({
      data: { ...createUserDto, role: staffRoleToDb(createUserDto.role) },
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

  getEvents(): Observable<SseEvent> {
    return this.events$.asObservable();
  }

  private toDto(user: User): UserDto {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      role: staffRoleFromDb(user.role) ?? 'waiter',
    };
  }
}
