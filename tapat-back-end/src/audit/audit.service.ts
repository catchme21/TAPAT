import { Inject, Injectable, Logger } from '@nestjs/common';
import { desc, eq, inArray } from 'drizzle-orm';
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

// The security log shows account and sign-in events only.
// Project and expense events belong to the public activity ledger.
const SECURITY_ACTIONS = [
  'login_success',
  'login_failed',
  'user_created',
  'user_create_failed',
  'user_status_changed',
  'password_changed',
  'password_change_failed',
  'password_reset_by_admin',
  'user_deleted',
  'user_delete_failed',
];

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
      .where(inArray(auditLogs.action, SECURITY_ACTIONS))
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(limit)
      .offset(offset);
  }
}

