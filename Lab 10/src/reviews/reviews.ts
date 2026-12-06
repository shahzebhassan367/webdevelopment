// Reviews feature: DTO + service + controller + module in one file (small feature).

import { Body, ConflictException, Controller, Get, Injectable, Module, Param, Post } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Transform } from 'class-transformer';
import { IsInt, IsString, Length, Max, Min } from 'class-validator';
import { Repository } from 'typeorm';
import { CurrentUser, User } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { PositiveIntPipe } from '../common/pipes/id.pipes';
import { STAGES, trace } from '../common/request-context';
import { OrderItem, Review } from '../database/entities';
import { ProductsModule } from '../products/products.module';
import { ProductsService } from '../products/products.service';

export class CreateReviewDto {
  @IsInt() @Min(1) @Max(5)
  rating: number;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString() @Length(5, 300)
  comment: string;
}

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    @InjectRepository(OrderItem) private readonly orderItems: Repository<OrderItem>,
    private readonly products: ProductsService
  ) {}

  async forProduct(productId: number) {
    await this.products.findOne(productId); // 404 if the product does not exist
    const reviews = await this.reviews.find({ where: { productId }, order: { id: 'DESC' } });
    const breakdown = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: reviews.filter((r) => r.rating === stars).length }));
    return { count: reviews.length, breakdown, reviews };
  }

  async add(productId: number, customerId: string, dto: CreateReviewDto) {
    await this.products.findOne(productId);
    if (await this.reviews.existsBy({ productId, customerId })) {
      throw new ConflictException('You have already reviewed this product');
    }
    const bought = await this.orderItems
      .createQueryBuilder('i')
      .innerJoin('i.order', 'o')
      .where('i.productId = :productId AND o.customerId = :customerId', { productId, customerId })
      .andWhere("o.status <> 'cancelled'")
      .getExists();
    const review = await this.reviews.save(this.reviews.create({ productId, customerId, ...dto }));
    return { ...review, verifiedBuyer: bought };
  }
}

@Controller('products/:productId/reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  list(@Param('productId', PositiveIntPipe) productId: number) {
    trace(STAGES.controller, `ReviewsController.list(${productId})`);
    return this.reviews.forProduct(productId);
  }

  @Post()
  @Roles('customer')
  add(@Param('productId', PositiveIntPipe) productId: number, @User() user: CurrentUser, @Body() dto: CreateReviewDto) {
    trace(STAGES.controller, `ReviewsController.add(${productId}) by ${user.id}`);
    return this.reviews.add(productId, user.id, dto);
  }
}

@Module({
  imports: [ProductsModule],
  controllers: [ReviewsController],
  providers: [ReviewsService]
})
export class ReviewsModule {}
