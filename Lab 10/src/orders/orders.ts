// Orders feature: checkout, history, cancel (customer) and status changes (admin).
// Checkout and cancel run inside a PostgreSQL TRANSACTION: either everything is saved or nothing is.

import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Injectable, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { CurrentUser, User } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { OrderIdPipe } from '../common/pipes/id.pipes';
import { STAGES, trace } from '../common/request-context';
import { CartModule, CartService } from '../cart/cart';
import { CartItem, Order, ORDER_STATUSES, orderCode, OrderItem, OrderStatus, Product } from '../database/entities';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: []
};

export class CheckoutDto {
  @trim() @IsString() @Length(3, 60)
  fullName: string;

  @Matches(/^03\d{9}$/, { message: 'phone must be 11 digits like 03001234567' })
  phone: string;

  @trim() @IsString() @Length(8, 150)
  address: string;

  @trim() @IsString() @Length(2, 40)
  city: string;

  @IsIn(['cod', 'card', 'easypaisa', 'jazzcash'])
  paymentMethod: string;
}

export class UpdateStatusDto {
  @IsIn(ORDER_STATUSES)
  status: OrderStatus;
}

export class OrderQueryDto {
  @IsOptional() @IsIn(ORDER_STATUSES)
  status?: OrderStatus;
}

/** What the API returns: the numeric id plus the KG-xxxx code customers see. */
const present = (order: Order) => ({
  code: orderCode(order.id),
  ...order,
  items: [...(order.items ?? [])]
    .sort((a, b) => a.id - b.id)
    .map(({ productId, name, unitPrice, qty }) => ({ productId, name, unitPrice, qty, lineTotal: unitPrice * qty }))
});

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly cart: CartService
  ) {}

  async checkout(customerId: string, dto: CheckoutDto) {
    const saved = await this.dataSource.transaction(async (manager) => {
      const summary = await this.cart.view(customerId, manager);
      if (summary.lines.length === 0) throw new BadRequestException('Your cart is empty');

      // "stock >= qty" in the WHERE makes this safe even if two people buy the last item at once
      for (const line of summary.lines) {
        const { affected } = await manager
          .createQueryBuilder()
          .update(Product)
          .set({ stock: () => `"stock" - ${line.qty}` })
          .where('id = :id AND stock >= :qty', { id: line.productId, qty: line.qty })
          .execute();
        if (!affected) throw new ConflictException(`Only ${line.available} of ${line.name} left`); // -> ROLLBACK
      }

      const order = manager.create(Order, {
        customerId,
        status: 'pending',
        subtotal: summary.subtotal,
        shippingFee: summary.shippingFee,
        total: summary.total,
        ...dto,
        items: summary.lines.map(({ productId, name, unitPrice, qty }) => manager.create(OrderItem, { productId, name, unitPrice, qty }))
      });
      const result = await manager.save(order);
      await manager.delete(CartItem, { customerId });
      return result;
    });
    return present(await this.findEntity({ id: 'admin', role: 'admin' }, saved.id));
  }

  async list(user: CurrentUser, status?: OrderStatus) {
    const where = { ...(user.role !== 'admin' && { customerId: user.id }), ...(status && { status }) };
    const list = await this.orders.find({ where, order: { id: 'DESC' } });
    return list.map(present);
  }

  private async findEntity(user: CurrentUser, id: number, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(Order) : this.orders;
    const order = await repo.findOne({ where: { id } });
    // other customers get 404, so order numbers cannot be probed
    if (!order || (user.role !== 'admin' && order.customerId !== user.id)) {
      throw new NotFoundException(`Order ${orderCode(id)} was not found`);
    }
    return order;
  }

  async findOne(user: CurrentUser, id: number) {
    return present(await this.findEntity(user, id));
  }

  /** Changes status; stock goes back to the shelf when an order is cancelled. */
  private async changeStatus(user: CurrentUser, id: number, status: OrderStatus, allowed: OrderStatus[]) {
    await this.dataSource.transaction(async (manager) => {
      const order = await this.findEntity(user, id, manager);
      if (!allowed.includes(order.status) || !NEXT[order.status].includes(status)) {
        throw new ConflictException(
          status === 'cancelled'
            ? `A ${order.status} order cannot be cancelled`
            : `Cannot go from ${order.status} to ${status} (allowed: ${NEXT[order.status].join(', ') || 'none'})`
        );
      }
      if (status === 'cancelled') {
        for (const item of order.items) {
          if (item.productId === null) continue; // product was deleted meanwhile
          await manager.increment(Product, { id: item.productId }, 'stock', item.qty);
        }
      }
      await manager.update(Order, { id }, { status });
    });
    return this.findOne(user, id);
  }

  cancel(user: CurrentUser, id: number) {
    return this.changeStatus(user, id, 'cancelled', ['pending', 'confirmed']);
  }

  setStatus(user: CurrentUser, id: number, status: OrderStatus) {
    return this.changeStatus(user, id, status, ORDER_STATUSES);
  }
}

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @Roles('customer')
  checkout(@User() user: CurrentUser, @Body() dto: CheckoutDto) {
    trace(STAGES.controller, `OrdersController.checkout(${user.id})`);
    return this.orders.checkout(user.id, dto);
  }

  @Get()
  @Roles('customer', 'admin')
  list(@User() user: CurrentUser, @Query() query: OrderQueryDto) {
    trace(STAGES.controller, `OrdersController.list(${user.id})`);
    return this.orders.list(user, query.status);
  }

  @Get(':id')
  @Roles('customer', 'admin')
  findOne(@User() user: CurrentUser, @Param('id', OrderIdPipe) id: number) {
    trace(STAGES.controller, `OrdersController.findOne(${orderCode(id)})`);
    return this.orders.findOne(user, id);
  }

  @Post(':id/cancel')
  @Roles('customer', 'admin')
  @HttpCode(200)
  cancel(@User() user: CurrentUser, @Param('id', OrderIdPipe) id: number) {
    trace(STAGES.controller, `OrdersController.cancel(${orderCode(id)})`);
    return this.orders.cancel(user, id);
  }

  @Patch(':id/status')
  @Roles('admin')
  setStatus(@User() user: CurrentUser, @Param('id', OrderIdPipe) id: number, @Body() dto: UpdateStatusDto) {
    trace(STAGES.controller, `OrdersController.setStatus(${orderCode(id)} -> ${dto.status})`);
    return this.orders.setStatus(user, id, dto.status);
  }
}

@Module({
  imports: [CartModule],
  controllers: [OrdersController],
  providers: [OrdersService]
})
export class OrdersModule {}
