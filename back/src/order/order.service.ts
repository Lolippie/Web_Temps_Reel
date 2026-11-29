import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  cookCategoriesSchema,
  menuCategoryLabels,
  menuCategorySchema,
  ORDER_ERROR_CODES,
  ORDER_EVENTS,
  ORDER_ITEM_TRANSITIONS,
  restaurantMenuOptionsSchema,
  WALK_IN_NAME,
  type OrderDto,
  type OrderItemStatus,
  type ParsedCreateOrderDto,
} from '@web-temps-reel/shared';
import {
  OrderItemStatus as DbOrderItemStatus,
  Prisma,
  ReservationStatus,
  Role,
} from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventBus } from '../realtime/event-bus';
import {
  orderItemStatusFromDb,
  orderItemStatusToDb,
} from '../realtime/status.mapper';

const ORDER_INCLUDE = {
  items: { orderBy: { id: 'asc' } },
  reservation: {
    select: {
      nameBooker: true,
      firstNameBooker: true,
      tables: { select: { number: true }, orderBy: { number: 'asc' } },
    },
  },
} satisfies Prisma.OrderInclude;

type OrderRecord = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

@Injectable()
export class OrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventBus,
  ) {}

  /** Le serveur envoie la commande d'une réservation installée. */
  async create(dto: ParsedCreateOrderDto): Promise<OrderDto> {
    const [reservation, waiter, restaurant] = await Promise.all([
      this.prisma.reservation.findUnique({ where: { id: dto.reservationId } }),
      this.prisma.user.findUnique({ where: { id: dto.waiterId } }),
      this.prisma.restaurant.findFirst({ select: { menuOptions: true } }),
    ]);

    if (!reservation) throw new NotFoundException('Réservation introuvable');
    if (reservation.status !== ReservationStatus.SEATED) {
      throw new ConflictException({
        code: ORDER_ERROR_CODES.RESERVATION_NOT_SEATED,
        message: 'Les clients doivent être installés pour commander.',
      });
    }
    if (!waiter || waiter.role !== Role.WAITER) {
      throw new NotFoundException('Serveur introuvable');
    }

    this.validateItems(dto, restaurant?.menuOptions);

    const order = await this.prisma.order.create({
      data: {
        reservationId: reservation.id,
        waiterId: waiter.id,
        waiterName: `${waiter.firstName} ${waiter.lastName}`,
        items: {
          create: dto.items.map((item) => ({
            category: item.category,
            name: item.name,
            quantity: item.quantity,
            removedIngredients: [...new Set(item.removedIngredients)],
          })),
        },
      },
      include: ORDER_INCLUDE,
    });

    return this.publish(ORDER_EVENTS.CREATED, order);
  }

  /** Commandes en cours (au moins une ligne non servie), pour les serveurs. */
  async findActive(): Promise<OrderDto[]> {
    const orders = await this.prisma.order.findMany({
      where: { items: { some: { status: { not: DbOrderItemStatus.SERVED } } } },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
    return orders.map((order) => this.toDto(order));
  }

  /**
   * Board cuisinier (short polling) : les lignes non servies des types de
   * plats dont il s'occupe.
   */
  async findForKitchen(cookId: string): Promise<OrderDto[]> {
    const cook = await this.prisma.user.findUnique({ where: { id: cookId } });
    if (!cook || cook.role !== Role.COOK) {
      throw new NotFoundException('Cuisinier introuvable');
    }
    const categories = cookCategoriesSchema.parse(cook.categories);
    const itemFilter: Prisma.OrderItemWhereInput = {
      category: { in: categories },
      status: { not: DbOrderItemStatus.SERVED },
    };

    const orders = await this.prisma.order.findMany({
      where: { items: { some: itemFilter } },
      include: {
        ...ORDER_INCLUDE,
        items: { where: itemFilter, orderBy: { id: 'asc' } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return orders.map((order) => this.toDto(order));
  }

  /** Avancement d'une ligne : la cuisine prépare, le serveur sert. */
  async updateItemStatus(
    itemId: string,
    status: OrderItemStatus,
  ): Promise<OrderDto> {
    const item = await this.prisma.orderItem.findUnique({
      where: { id: itemId },
    });
    if (!item) throw new NotFoundException('Ligne de commande introuvable');

    const current = orderItemStatusFromDb(item.status);
    if (!ORDER_ITEM_TRANSITIONS[current].includes(status)) {
      throw new ConflictException({
        code: ORDER_ERROR_CODES.INVALID_TRANSITION,
        message: `Impossible de passer de « ${current} » à « ${status} ».`,
      });
    }

    await this.prisma.orderItem.update({
      where: { id: itemId },
      data: { status: orderItemStatusToDb(status) },
    });
    const order = await this.prisma.order.findUniqueOrThrow({
      where: { id: item.orderId },
      include: ORDER_INCLUDE,
    });
    return this.publish(ORDER_EVENTS.UPDATED, order);
  }

  /** Chaque plat doit exister au menu, et seuls ses ingrédients peuvent être retirés. */
  private validateItems(dto: ParsedCreateOrderDto, menuOptions: unknown): void {
    const menu = restaurantMenuOptionsSchema.safeParse(menuOptions);
    if (!menu.success) {
      throw new Error('Le menu du restaurant est invalide.');
    }

    for (const item of dto.items) {
      const dish = menu.data[item.category].find(
        ({ name }) => name === item.name,
      );
      if (!dish) {
        throw new BadRequestException({
          code: ORDER_ERROR_CODES.UNKNOWN_DISH,
          message: `« ${item.name} » n’est pas au menu (${menuCategoryLabels[item.category]}).`,
        });
      }
      const unknown = item.removedIngredients.filter(
        (ingredient) => !dish.ingredients.includes(ingredient),
      );
      if (unknown.length > 0) {
        throw new BadRequestException({
          code: ORDER_ERROR_CODES.UNKNOWN_DISH,
          message: `« ${unknown.join(', ')} » ne fait pas partie de « ${dish.name} ».`,
        });
      }
    }
  }

  private publish(type: string, order: OrderRecord): OrderDto {
    const dto = this.toDto(order);
    this.events.emit('orders', type, dto);
    return dto;
  }

  private toDto(order: OrderRecord): OrderDto {
    const { nameBooker, firstNameBooker, tables } = order.reservation;
    return {
      id: order.id,
      reservationId: order.reservationId,
      reservationName:
        nameBooker === WALK_IN_NAME
          ? WALK_IN_NAME
          : `${firstNameBooker} ${nameBooker}`.trim(),
      tableNumbers: tables.map(({ number }) => number),
      waiterId: order.waiterId,
      waiterName: order.waiterName,
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        id: item.id,
        category: menuCategorySchema.parse(item.category),
        name: item.name,
        quantity: item.quantity,
        removedIngredients: item.removedIngredients,
        status: orderItemStatusFromDb(item.status),
      })),
    };
  }
}
