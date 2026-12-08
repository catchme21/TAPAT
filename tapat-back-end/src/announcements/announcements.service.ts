import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { announcements } from '../db/schema';
import type { Actor } from '../projects/projects.service';
import type { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto/announcements.dto';

type Row = typeof announcements.$inferSelect;

const view = (a: Row) => ({
  id: a.id,
  kind: a.kind,
  title: a.title,
  body: a.body,
  eventDate: a.eventDate,
  endDate: a.endDate,
});

@Injectable()
export class AnnouncementsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DB,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private log(actor: Actor, action: string, id: number, details?: Record<string, unknown>, ip?: string) {
    return this.audit.log({ actorId: actor.sub, action, targetType: 'announcement', targetId: String(id), details, ip });
  }

  private async get(id: number) {
    const [a] = await this.db
      .select()
      .from(announcements)
      .where(and(eq(announcements.id, id), isNull(announcements.archivedAt)))
      .limit(1);
    if (!a) throw new NotFoundException('Announcement not found');
    return a;
  }

  private checkDates(start: string, end?: string | null) {
    if (end && end < start) throw new BadRequestException('The end date cannot be before the start date');
  }

  async list() {
    const rows = await this.db
      .select()
      .from(announcements)
      .where(isNull(announcements.archivedAt))
      .orderBy(asc(announcements.eventDate), asc(announcements.id));
    return rows.map(view);
  }

  async create(dto: CreateAnnouncementDto, actor: Actor, ip?: string) {
    this.checkDates(dto.eventDate, dto.endDate);
    const [a] = await this.db
      .insert(announcements)
      .values({
        kind: dto.kind,
        title: dto.title.trim(),
        body: dto.body.trim(),
        eventDate: dto.eventDate,
        endDate: dto.endDate || null,
        publishedBy: actor.sub,
      })
      .returning();
    await this.log(actor, 'announcement_published', a.id, { title: a.title }, ip);
    await this.notifications.notifyRoles(['student', 'instructor', 'officer', 'admin_dean'], `New ${a.kind === 'memo' ? 'memo' : 'event'}: ${a.title}`, a.eventDate, '/app/events', actor.sub);
    return view(a);
  }

  async update(id: number, dto: UpdateAnnouncementDto, actor: Actor, ip?: string) {
    const a = await this.get(id);
    const start = dto.eventDate ?? a.eventDate;
    const end = dto.endDate === undefined ? a.endDate : dto.endDate;
    this.checkDates(start, end);
    const patch: Partial<typeof announcements.$inferInsert> = { updatedAt: new Date() };
    if (dto.kind !== undefined) patch.kind = dto.kind;
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.body !== undefined) patch.body = dto.body.trim();
    if (dto.eventDate !== undefined) patch.eventDate = dto.eventDate;
    if (dto.endDate !== undefined) patch.endDate = dto.endDate || null;
    const [updated] = await this.db.update(announcements).set(patch).where(eq(announcements.id, id)).returning();
    await this.log(actor, 'announcement_updated', id, { title: updated.title }, ip);
    return view(updated);
  }

  async archive(id: number, actor: Actor, ip?: string) {
    const a = await this.get(id);
    await this.db.update(announcements).set({ archivedAt: new Date(), updatedAt: new Date() }).where(eq(announcements.id, id));
    await this.log(actor, 'announcement_archived', id, { title: a.title }, ip);
    return { id };
  }
}



