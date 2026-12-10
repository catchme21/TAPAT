import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { poolConfig } from './connection';
import * as schema from './schema';

export const DRIZZLE = Symbol('DRIZZLE');
export type DB = NodePgDatabase<typeof schema>;

@Global()
@Module({
  providers: [
    {
      provide: DRIZZLE,
      inject: [ConfigService],
      useFactory: (config: ConfigService): DB => {
        config.getOrThrow<string>('DATABASE_URL');
        const pool = new Pool(poolConfig());
        return drizzle({ client: pool, schema });
      },
    },
  ],
  exports: [DRIZZLE],
})
export class DbModule {}
