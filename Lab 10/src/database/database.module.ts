import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ENTITIES } from './entities';
import { SeedService } from './seed.service';

/**
 * Connection settings come from the environment (.env):
 *   DATABASE_URL   postgresql://user:password@host/db?sslmode=require   (Neon / Supabase / local)
 *   DB_SYNC        "false" to stop TypeORM from creating/altering tables (default: true for the lab)
 *   DB_POOL_MAX    connections in the pool (default 10)
 *
 * SSL is switched on for every host except localhost / 127.0.0.1.
 */
export function databaseOptions() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and paste your PostgreSQL connection string.');
  }
  const host = new URL(url).hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1';

  return {
    type: 'postgres' as const,
    url,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    entities: ENTITIES,
    synchronize: process.env.DB_SYNC !== 'false',
    extra: { max: Number(process.env.DB_POOL_MAX) || 10 },
    logging: process.env.DB_LOG === 'true' ? ('all' as const) : (['error'] as ('error')[])
  };
}

@Global()
@Module({
  imports: [
    // forRootAsync: options are read when the app starts (after .env is loaded), not at import time
    TypeOrmModule.forRootAsync({ useFactory: databaseOptions }),
    TypeOrmModule.forFeature(ENTITIES)
  ],
  providers: [SeedService],
  exports: [TypeOrmModule, SeedService]
})
export class DatabaseModule {}
