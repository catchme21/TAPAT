import 'dotenv/config';
import { Pool } from 'pg';
import { poolConfig } from './db/connection';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import * as bcrypt from 'bcryptjs';
import { users } from './db/schema';

async function main() {
  const [studentId, newPassword] = process.argv.slice(2);
  if (!studentId || !newPassword || newPassword.length < 8) {
    throw new Error('Usage: npx tsx src/reset-admin.ts <ID> <new password, 8+ characters>');
  }
  const pool = new Pool(poolConfig());
  const db = drizzle({ client: pool });
  const result = await db
    .update(users)
    .set({
      passwordHash: await bcrypt.hash(newPassword, 12),
      passwordChangedAt: new Date(),
      mustChangePassword: true,
    })
    .where(eq(users.studentId, studentId))
    .returning({ id: users.id });
  await pool.end();
  console.log(result.length ? `Password reset for ${studentId}. They must change it at next sign-in.` : `No account with ID ${studentId}.`);
}
main();


