import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateRestaurantDto } from './dto/update-restaurant.dto';

@Injectable()
export class RestaurantService {
  constructor(private readonly prisma: PrismaService) {}

  async findOne() {
    const restaurant = await this.prisma.restaurant.findFirst();

    if (!restaurant) {
      throw new NotFoundException('Restaurant introuvable');
    }

    return restaurant;
  }

  async update(dto: UpdateRestaurantDto) {
    const restaurant = await this.findOne();

    return this.prisma.restaurant.update({
      where: { id: restaurant.id },
      data: dto,
    });
  }
}