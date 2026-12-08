import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { UserRole } from '../auth/roles.decorator';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { notifications, users } from '../db/schema';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(@Inject(DRIZZLE) private readonly db: DB) {}

  // A notification must never break the action that caused it, so errors are only logged.
  async notifyUsers(userIds: number[], title: string, body: string, link?: string) {
    const ids = Array.from(new Set(userIds));
    if (!ids.length) return;
    try {
      await this.db
        .insert(notifications)
        .values(ids.map((userId) => ({ userId, title: title.slice(0, 200), body: body.slice(0, 500), link: link ?? null })));
    } catch (e) {
      this.logger.error(`Could not create notifications: ${(e as Error).message}`);
    }
  }

  async notifyRoles(roles: UserRole[], title: string, body: string, link?: string, exceptUserId?: number) {
    try {
      const rows = await this.db
        .select({ id: users.id })
        .from(users)
        .where(and(inArray(users.role, roles), eq(users.status, 'active')));
      await this.notifyUsers(rows.map((r) => r.id).filter((id) => id !== exceptUserId), title, body, link);
    } catch (e) {
      this.logger.error(`Could not notify roles: ${(e as Error).message}`);
    }
  }

  async list(userId: number) {
    const items = await this.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(30);
    const unread = await this.db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return {
      unread: unread.length,
      items: items.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, read: !!n.readAt, createdAt: n.createdAt })),
    };
  }

  async markRead(userId: number, id: number) {
    await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId), isNull(notifications.readAt)));
    return { id };
  }

  async markAllRead(userId: number) {
    await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return { ok: true };
  }
}
