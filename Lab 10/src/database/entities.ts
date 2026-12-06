// TypeORM entities = the PostgreSQL tables of the Kaarigar store.
//
//   products  1 ──< reviews        (a review belongs to one product; deleted with it)
//   products  1 ──< cart_items     (cart line per customer + product)
//   orders    1 ──< order_items >── products   (item keeps name + price; product may be deleted later)

import {
  Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany,
  PrimaryColumn, PrimaryGeneratedColumn, Unique, UpdateDateColumn
} from 'typeorm';

@Entity('products')
@Check('"price" > 0')
@Check('"stock" >= 0')
export class Product {
  @PrimaryGeneratedColumn()
  id: number;

  @Index({ unique: true })
  @Column({ length: 80 })
  name: string;

  @Index()
  @Column({ length: 40 })
  category: string;

  @Column({ length: 60 })
  origin: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'int' })
  price: number; // whole rupees

  @Column({ type: 'int', default: 0 })
  stock: number;

  @Column({ type: 'varchar', length: 120, nullable: true })
  image: string | null;

  @OneToMany(() => Review, (review) => review.product)
  reviews: Review[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('reviews')
@Unique('one_review_per_customer', ['productId', 'customerId'])
@Check('"rating" BETWEEN 1 AND 5')
export class Review {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  productId: number;

  @ManyToOne(() => Product, (product) => product.reviews, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'productId' })
  product: Product;

  @Column({ length: 30 })
  customerId: string;

  @Column({ type: 'smallint' })
  rating: number;

  @Column({ length: 300 })
  comment: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

@Entity('cart_items')
@Check('"qty" BETWEEN 1 AND 10')
export class CartItem {
  @PrimaryColumn({ length: 30 })
  customerId: string;

  @PrimaryColumn({ type: 'int' })
  productId: number;

  @ManyToOne(() => Product, { onDelete: 'CASCADE', eager: true })
  @JoinColumn({ name: 'productId' })
  product: Product;

  @Column({ type: 'int' })
  qty: number;
}

export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
export const ORDER_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

@Entity('orders')
export class Order {
  // numbering starts at 1001 (see SeedService); shown to customers as KG-1001
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ length: 30 })
  customerId: string;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: OrderStatus;

  @Column({ type: 'int' })
  subtotal: number;

  @Column({ type: 'int' })
  shippingFee: number;

  @Column({ type: 'int' })
  total: number;

  @Column({ length: 60 })
  fullName: string;

  @Column({ length: 11 })
  phone: string;

  @Column({ length: 150 })
  address: string;

  @Column({ length: 40 })
  city: string;

  @Column({ length: 12 })
  paymentMethod: string;

  @OneToMany(() => OrderItem, (item) => item.order, { cascade: ['insert'], eager: true })
  items: OrderItem[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('order_items')
export class OrderItem {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Order, (order) => order.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order: Order;

  // keeps pointing at the product while it exists; becomes NULL if the product is deleted
  @Column({ type: 'int', nullable: true })
  productId: number | null;

  @ManyToOne(() => Product, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'productId' })
  product: Product | null;

  @Column({ length: 80 })
  name: string; // copied at purchase time

  @Column({ type: 'int' })
  unitPrice: number; // copied at purchase time

  @Column({ type: 'int' })
  qty: number;
}

export const ENTITIES = [Product, Review, CartItem, Order, OrderItem];

/** KG-1001 <-> 1001 */
export const orderCode = (id: number) => `KG-${id}`;
