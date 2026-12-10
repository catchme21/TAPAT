import { Inject, Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { existsSync } from 'fs';
import { mkdir, writeFile } from 'fs/promises';
import { dirname } from 'path';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { storedFiles } from '../db/schema';

// Uploaded files live on disk for speed, with a copy in the database. If the disk copy is gone
// (a redeploy on a host without a persistent disk), it is restored from the database when needed.
@Injectable()
export class FileStoreService {
  constructor(@Inject(DRIZZLE) private readonly db: DB) {}

  async save(storedName: string, data: Buffer) {
    await this.db.insert(storedFiles).values({ storedName, data }).onConflictDoNothing();
  }

  async restore(path: string, storedName: string) {
    if (existsSync(path)) return;
    const [row] = await this.db.select({ data: storedFiles.data }).from(storedFiles).where(eq(storedFiles.storedName, storedName)).limit(1);
    if (!row) return;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, row.data);
  }

  async remove(storedNames: string[]) {
    if (!storedNames.length) return;
    await this.db.delete(storedFiles).where(inArray(storedFiles.storedName, storedNames));
  }
}
