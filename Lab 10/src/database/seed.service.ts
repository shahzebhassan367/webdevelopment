import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Product, Review } from './entities';

const CATALOGUE: Partial<Product>[] = [
  { name: 'Multani Blue Pottery Vase', category: 'Pottery', origin: 'Multan', price: 3800, stock: 14, image: 'images/vase.svg',
    description: 'Hand-thrown and painted with cobalt and turquoise glaze in the kashi-kari style of Multan.' },
  { name: 'Hala Ajrak Shawl', category: 'Textiles', origin: 'Hala, Sindh', price: 4500, stock: 20, image: 'images/ajrak.svg',
    description: 'Block-printed cotton ajrak dyed with indigo and madder in up to 16 stages.' },
  { name: 'Peshawari Chappal', category: 'Footwear', origin: 'Peshawar', price: 6200, stock: 9, image: 'images/chappal.svg',
    description: 'Full-grain leather with a tyre-rubber sole and hand-stitched straps.' },
  { name: 'Truck-Art Kettle', category: 'Home Decor', origin: 'Karachi', price: 2900, stock: 25, image: 'images/kettle.svg',
    description: 'A steel kettle hand-painted by truck artists in bright floral motifs.' },
  { name: 'Onyx Marble Bowl', category: 'Home Decor', origin: 'Chagai, Balochistan', price: 3400, stock: 7, image: 'images/onyx.svg',
    description: 'Carved from a single block of green onyx and hand-polished.' },
  { name: 'Swati Embroidered Cushion', category: 'Textiles', origin: 'Swat', price: 1800, stock: 30, image: 'images/cushion.svg',
    description: 'Cushion cover with dense Swati embroidery on black cotton.' },
  { name: 'Camel-Skin Lamp', category: 'Home Decor', origin: 'Multan', price: 5600, stock: 5, image: 'images/lamp.svg',
    description: 'Translucent camel-skin shade painted with naqashi work.' },
  { name: 'Chitrali Pakol Cap', category: 'Textiles', origin: 'Chitral', price: 1500, stock: 40, image: 'images/pakol.svg',
    description: 'Rolled-brim woollen cap hand-made from Chitrali patti wool.' }
];

const REVIEWS: [number, string, number, string][] = [
  [0, 'ayesha', 5, 'The blue is even richer in person.'],
  [2, 'hamza', 4, 'Proper Peshawari quality, took a week to soften.'],
  [1, 'sana', 5, 'Colours did not run after washing.'],
  [6, 'bilal', 5, 'Looks beautiful in our drawing room at night.']
];

/** Fills an EMPTY database with the Lab 3 catalogue the first time the app starts. */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Seed');

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap() {
    const products = await this.dataSource.getRepository(Product).count();
    if (products > 0) return;
    await this.seed();
    this.logger.log(`Empty database: inserted ${CATALOGUE.length} products and ${REVIEWS.length} reviews`);
  }

  async seed() {
    await this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(Product, CATALOGUE.map((p) => manager.create(Product, p)));
      await manager.save(
        Review,
        REVIEWS.map(([index, customerId, rating, comment]) => manager.create(Review, { productId: saved[index].id, customerId, rating, comment }))
      );
      // order numbers start at 1001 (KG-1001) when there are no orders yet
      const [{ n }] = await manager.query('SELECT COUNT(*)::int AS n FROM "orders"');
      if (n === 0) await manager.query(`SELECT setval(pg_get_serial_sequence('"orders"', 'id'), 1000, true)`);
    });
  }

  /** Tests only: empty every table and put the sample data back. */
  async reset() {
    await this.dataSource.query(
      'TRUNCATE "order_items", "orders", "cart_items", "reviews", "products" RESTART IDENTITY CASCADE'
    );
    await this.seed();
  }
}
