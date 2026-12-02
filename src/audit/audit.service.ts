import { Inject, Injectable, Logger } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { auditLogs, users } from '../db/schema';

export interface AuditEntry {
  actorId?: number | null;
  action: string;
  targetType?: string;
  targetId?: string;
  success?: boolean;
  details?: Record<string, unknown>;
  ip?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(@Inject(DRIZZLE) private readonly db: DB) {}

  async log(entry: AuditEntry) {
    try {
      await this.db.insert(auditLogs).values({
        actorId: entry.actorId ?? null,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        success: entry.success ?? true,
        details: entry.details,
        ip: entry.ip,
      });
    } catch (e) {
      this.logger.error(`Failed to write audit log (${entry.action})`, e as Error);
    }
  }

  findAll(limit: number, offset: number) {
    return this.db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        success: auditLogs.success,
        actorStudentId: users.studentId,
        actorName: users.fullName,
        targetType: auditLogs.targetType,
        targetId: auditLogs.targetId,
        details: auditLogs.details,
        ip: auditLogs.ip,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.actorId, users.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
      .offset(offset);
  }
}
