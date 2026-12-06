import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Page } from '../common/interceptors/response.interceptor';
import { OrderItem, Product, Review } from '../database/entities';
import { CreateProductDto, ProductQueryDto, UpdateProductDto } from './dto/product.dto';

const SORT: Record<string, [string, 'ASC' | 'DESC']> = {
  newest: ['p.id', 'DESC'],
  price: ['p.price', 'ASC'],
  '-price': ['p.price', 'DESC'],
  name: ['p.name', 'ASC']
};

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    @InjectRepository(OrderItem) private readonly orderItems: Repository<OrderItem>
  ) {}

  /** Average rating + count for many products in ONE grouped query (no N+1). */
  private async ratings(ids: number[]) {
    if (ids.length === 0) return new Map<number, { rating: number; reviewCount: number }>();
    const rows: { productId: number; avg: string; count: string }[] = await this.reviews
      .createQueryBuilder('r')
      .select('r.productId', 'productId')
      .addSelect('AVG(r.rating)', 'avg')
      .addSelect('COUNT(*)', 'count')
      .where({ productId: In(ids) })
      .groupBy('r.productId')
      .getRawMany();
    return new Map(rows.map((r) => [Number(r.productId), { rating: Math.round(Number(r.avg) * 10) / 10, reviewCount: Number(r.count) }]));
  }

  private async withRatings(list: Product[]) {
    const ratings = await this.ratings(list.map((p) => p.id));
    return list.map((p) => ({ ...p, inStock: p.stock > 0, ...(ratings.get(p.id) ?? { rating: 0, reviewCount: 0 }) }));
  }

  async findAll(query: ProductQueryDto) {
    const { q, category, minPrice, maxPrice, inStock, sort = 'newest', page = 1, limit = 6 } = query;
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      throw new BadRequestException('minPrice cannot be greater than maxPrice');
    }

    // filtering, sorting and paging all happen inside PostgreSQL
    const qb = this.products.createQueryBuilder('p');
    if (q) qb.andWhere('(p.name ILIKE :q OR p.origin ILIKE :q OR p.description ILIKE :q)', { q: `%${q}%` });
    if (category) qb.andWhere('p.category = :category', { category });
    if (minPrice !== undefined) qb.andWhere('p.price >= :minPrice', { minPrice });
    if (maxPrice !== undefined) qb.andWhere('p.price <= :maxPrice', { maxPrice });
    if (inStock) qb.andWhere('p.stock > 0');
    const [column, direction] = SORT[sort];
    qb.orderBy(column, direction).addOrderBy('p.id', 'ASC').skip((page - 1) * limit).take(limit);

    const [rows, total] = await qb.getManyAndCount();
    return new Page(await this.withRatings(rows), { total, page, limit, pages: Math.max(Math.ceil(total / limit), 1) });
  }

  async categories() {
    const rows: { category: string; products: string; fromPrice: number }[] = await this.products
      .createQueryBuilder('p')
      .select('p.category', 'category')
      .addSelect('COUNT(*)', 'products')
      .addSelect('MIN(p.price)', 'fromPrice')
      .groupBy('p.category')
      .orderBy('p.category')
      .getRawMany();
    return rows.map((r) => ({ category: r.category, products: Number(r.products), fromPrice: Number(r.fromPrice) }));
  }

  async findOne(id: number) {
    const product = await this.products.findOneBy({ id });
    if (!product) throw new NotFoundException(`Product ${id} was not found`);
    return product;
  }

  async details(id: number) {
    const [product] = await this.withRatings([await this.findOne(id)]);
    return product;
  }

  private async assertNameFree(name: string, exceptId?: number) {
    const clash = await this.products.createQueryBuilder('p').where('LOWER(p.name) = LOWER(:name)', { name }).getOne();
    if (clash && clash.id !== exceptId) throw new ConflictException(`A product called "${name}" already exists`);
  }

  async create(dto: CreateProductDto) {
    await this.assertNameFree(dto.name);
    const saved = await this.products.save(this.products.create({ description: '', image: null, ...dto }));
    return this.details(saved.id);
  }

  async update(id: number, dto: UpdateProductDto) {
    const product = await this.findOne(id);
    if (Object.keys(dto).length === 0) throw new BadRequestException('Send at least one field to change');
    if (dto.name) await this.assertNameFree(dto.name, id);
    await this.products.save(this.products.merge(product, dto));
    return this.details(id);
  }

  async remove(id: number) {
    const product = await this.findOne(id);
    const open = await this.orderItems
      .createQueryBuilder('i')
      .innerJoin('i.order', 'o')
      .where('i.productId = :id', { id })
      .andWhere('o.status IN (:...open)', { open: ['pending', 'confirmed', 'shipped'] })
      .getCount();
    if (open > 0) throw new ConflictException(`${product.name} is part of an open order and cannot be deleted`);

    // reviews and cart lines go with it (ON DELETE CASCADE); old order items keep name + price
    await this.products.delete(id);
    return product;
  }
}
