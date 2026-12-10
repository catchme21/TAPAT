import 'dotenv/config';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { poolConfig } from './db/connection';

// Applies the migrations in ./drizzle to whatever DATABASE_URL points to (local or hosted).
async function main() {
  const pool = new Pool(poolConfig());
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder: './drizzle' });
    console.log('Migrations applied');
  } finally {
    await pool.end();
  }
}
main().catch((e) => {
  console.error('Migration failed:', e);
  process.exit(1);
});
