import 'dotenv/config';
import { Pool } from 'pg';
import { poolConfig } from './db/connection';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as bcrypt from 'bcryptjs';
import { users } from './db/schema';

async function main() {
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password) throw new Error('SEED_ADMIN_PASSWORD is not set');

  const pool = new Pool(poolConfig());
  const db = drizzle({ client: pool });
  const passwordHash = await bcrypt.hash(password, 12);

  await db
    .insert(users)
    .values([
      {
        studentId: 'ADMIN-001',
        fullName: 'System Administrator',
        email: 'admin@tapat.local',
        role: 'system_admin',
        passwordHash,
      },
      {
        studentId: 'DEAN-001',
        fullName: 'Anna Loretta C. Romulo',
        email: 'dean@tapat.local',
        role: 'admin_dean',
        passwordHash,
      },
    ])
    .onConflictDoNothing();

  await pool.end();
  console.log('Seed done');
}
main();

