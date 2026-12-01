import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE } from './db/db.module';
import type { DB } from './db/db.module';
import { users } from './db/schema';

@Injectable()
export class AppService {
  constructor(@Inject(DRIZZLE) private readonly db: DB) {}

  async getHello() {
    const rows = await this.db.select().from(users);
    return `Users in database: ${rows.length}`;
  }
}