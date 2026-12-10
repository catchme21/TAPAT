import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { basename, join } from 'path';
import { AuditService } from '../audit/audit.service';
import { FileStoreService } from '../files/file-store.service';
import { NotificationsService } from '../notifications/notifications.service';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { penalties, projects, submissionFiles, submissions, users } from '../db/schema';
import type { Actor } from '../projects/projects.service';
import type { CancelPenaltyDto, CreateSubmissionDto, DecideDto, IssuePenaltyDto } from './dto/participation.dto';

// What the service needs from an uploaded file.
export interface UploadedImage {
  originalname: string
  buffer: Buffer
  size: number
}

const isReviewer = (a: Actor) => a.role === 'officer' || a.role === 'admin_dean';

// Evidence lives outside any public folder, under random names.
const UPLOAD_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads', 'evidence');

// The real file contents decide what a file is, never its name or the browser's claim.
function detectImage(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.length > 12 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (buf.length > 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

const fileView = (f: typeof submissionFiles.$inferSelect) => ({
  id: f.id,
  originalName: f.originalName,
  mimeType: f.mimeType,
  sizeBytes: f.sizeBytes,
});

@Injectable()
export class ParticipationService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DB,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly files: FileStoreService,
  ) {}

  private log(actor: Actor, action: string, targetType: string, targetId: number, details?: Record<string, unknown>, ip?: string) {
    return this.audit.log({ actorId: actor.sub, action, targetType, targetId: String(targetId), details, ip });
  }

  // ---------- citations ----------

  students() {
    return this.db
      .select({ id: users.id, studentId: users.studentId, fullName: users.fullName })
      .from(users)
      .where(and(eq(users.role, 'student'), eq(users.status, 'active')))
      .orderBy(users.fullName);
  }

  async listPenalties(actor: Actor) {
    const rows = await this.db
      .select({ p: penalties, studentName: users.fullName, studentCode: users.studentId })
      .from(penalties)
      .innerJoin(users, eq(penalties.studentUserId, users.id))
      .where(actor.role === 'student' ? eq(penalties.studentUserId, actor.sub) : undefined)
      .orderBy(desc(penalties.eventDate), desc(penalties.id));

    const ids = rows.map((r) => r.p.id);
    const appeals = ids.length
      ? await this.db.select().from(submissions).where(and(eq(submissions.type, 'appeal'), inArray(submissions.penaltyId, ids)))
      : [];
    const appealIds = appeals.map((a) => a.id);
    const files = appealIds.length
      ? await this.db.select().from(submissionFiles).where(inArray(submissionFiles.submissionId, appealIds))
      : [];

    return rows.map((r) => {
      const a = appeals.find((x) => x.penaltyId === r.p.id);
      return {
        id: r.p.id,
        studentName: r.studentName,
        studentCode: r.studentCode,
        projectId: r.p.projectId,
        eventName: r.p.eventName,
        eventDate: r.p.eventDate,
        sanction: r.p.sanction,
        status: r.p.status,
        note: r.p.note,
        appeal: a
          ? {
              id: a.id,
              title: a.title,
              details: a.details,
              status: a.status,
              response: a.response,
              files: files.filter((f) => f.submissionId === a.id).map(fileView),
            }
          : null,
      };
    });
  }

  async issuePenalty(dto: IssuePenaltyDto, actor: Actor, ip?: string) {
    const [student] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.studentId, dto.studentCode.trim()), eq(users.role, 'student')))
      .limit(1);
    if (!student) throw new BadRequestException('No student account has that ID');
    if (dto.projectId) {
      const [proj] = await this.db.select({ id: projects.id }).from(projects).where(eq(projects.id, dto.projectId)).limit(1);
      if (!proj) throw new BadRequestException('The linked project does not exist');
    }
    const [p] = await this.db
      .insert(penalties)
      .values({
        studentUserId: student.id,
        projectId: dto.projectId,
        eventName: dto.eventName.trim(),
        eventDate: dto.eventDate,
        sanction: dto.sanction.trim(),
        issuedBy: actor.sub,
      })
      .returning({ id: penalties.id });
    await this.log(actor, 'penalty_issued', 'penalty', p.id, { student: student.studentId, event: dto.eventName.trim() }, ip);
    await this.notifications.notifyUsers([student.id], 'New attendance citation', `You were cited for ${dto.eventName.trim()}. You may appeal it.`, '/app/records');
    return { id: p.id };
  }

  private async getPenalty(id: number) {
    const [p] = await this.db.select().from(penalties).where(eq(penalties.id, id)).limit(1);
    if (!p) throw new NotFoundException('Citation not found');
    return p;
  }

  async settlePenalty(id: number, actor: Actor, ip?: string) {
    const p = await this.getPenalty(id);
    if (p.status !== 'unsettled') throw new BadRequestException('Only unsettled citations can be marked settled');
    await this.db.update(penalties).set({ status: 'settled', updatedAt: new Date() }).where(eq(penalties.id, id));
    await this.log(actor, 'penalty_settled', 'penalty', id, undefined, ip);
    return { id, status: 'settled' };
  }

  async cancelPenalty(id: number, dto: CancelPenaltyDto, actor: Actor, ip?: string) {
    const p = await this.getPenalty(id);
    if (p.status !== 'unsettled') throw new BadRequestException('Only unsettled citations can be cancelled');
    const [pending] = await this.db
      .select({ id: submissions.id })
      .from(submissions)
      .where(and(eq(submissions.type, 'appeal'), eq(submissions.penaltyId, id), eq(submissions.status, 'under_review')))
      .limit(1);
    if (pending) throw new BadRequestException('Decide the pending excuse appeal first');
    await this.db
      .update(penalties)
      .set({ status: 'cancelled', note: dto.reason.trim(), updatedAt: new Date() })
      .where(eq(penalties.id, id));
    await this.log(actor, 'penalty_cancelled', 'penalty', id, { reason: dto.reason.trim() }, ip);
    return { id, status: 'cancelled' };
  }

  // ---------- suggestions, concerns, appeals ----------

  async listSubmissions(actor: Actor) {
    const rows = await this.db
      .select({ s: submissions, byName: users.fullName, byRole: users.role })
      .from(submissions)
      .innerJoin(users, eq(submissions.submittedBy, users.id))
      .orderBy(desc(submissions.createdAt));

    // Suggestions are public. Concerns and appeals are private to the sender and the reviewers.
    const visible = rows.filter((r) => isReviewer(actor) || r.s.submittedBy === actor.sub || r.s.type === 'suggestion');

    const penIds = Array.from(new Set(visible.filter((r) => r.s.penaltyId).map((r) => r.s.penaltyId as number)));
    const pens = penIds.length ? await this.db.select().from(penalties).where(inArray(penalties.id, penIds)) : [];
    const appealIds = visible.filter((r) => r.s.type === 'appeal').map((r) => r.s.id);
    const files = appealIds.length
      ? await this.db.select().from(submissionFiles).where(inArray(submissionFiles.submissionId, appealIds))
      : [];

    return visible.map((r) => {
      const mine = r.s.submittedBy === actor.sub;
      const pen = pens.find((p) => p.id === r.s.penaltyId);
      return {
        id: r.s.id,
        type: r.s.type,
        title: r.s.title,
        details: r.s.details,
        status: r.s.status,
        response: r.s.response,
        createdAt: r.s.createdAt,
        role: r.byRole,
        mine,
        by: isReviewer(actor) || mine ? r.byName : null,
        penalty: pen ? { id: pen.id, eventName: pen.eventName, eventDate: pen.eventDate, sanction: pen.sanction, status: pen.status } : null,
        files: files.filter((f) => f.submissionId === r.s.id).map(fileView),
      };
    });
  }

  async createSubmission(dto: CreateSubmissionDto, files: UploadedImage[], actor: Actor, ip?: string) {
    const penaltyId = dto.penaltyId === undefined ? undefined : Number(dto.penaltyId);

    if (dto.type !== 'appeal' && files.length > 0) {
      throw new BadRequestException('Images can only be attached to an excuse appeal');
    }
    if (dto.type === 'appeal') {
      if (actor.role !== 'student') throw new ForbiddenException('Only students can appeal a citation');
      if (!penaltyId) throw new BadRequestException('Choose the citation you are appealing');
      const [pen] = await this.db
        .select()
        .from(penalties)
        .where(and(eq(penalties.id, penaltyId), eq(penalties.studentUserId, actor.sub)))
        .limit(1);
      if (!pen) throw new NotFoundException('Citation not found');
      if (pen.status !== 'unsettled') throw new BadRequestException('Only unsettled citations can be appealed');
      const [existing] = await this.db
        .select({ id: submissions.id })
        .from(submissions)
        .where(and(eq(submissions.type, 'appeal'), eq(submissions.penaltyId, penaltyId)))
        .limit(1);
      if (existing) throw new BadRequestException('An appeal was already submitted for this citation');
      if (files.length < 1) throw new BadRequestException('Attach at least one image as evidence');
      if (files.length > 3) throw new BadRequestException('You can attach up to 3 images');
    }

    // Check every file's real contents before anything is saved.
    const checked = files.map((f) => {
      const kind = detectImage(f.buffer);
      if (!kind) throw new BadRequestException(`"${f.originalname}" is not a valid JPG, PNG or WEBP image`);
      return { f, kind };
    });

    const written: string[] = [];
    try {
      const rows: { storedName: string; originalName: string; mimeType: string; sizeBytes: number }[] = [];
      if (checked.length) await mkdir(UPLOAD_DIR, { recursive: true });
      for (const { f, kind } of checked) {
        const storedName = `${randomUUID()}.${kind.ext}`;
        await writeFile(join(UPLOAD_DIR, storedName), f.buffer, { flag: 'wx' });
        written.push(join(UPLOAD_DIR, storedName));
        await this.files.save(storedName, f.buffer);
        rows.push({ storedName, originalName: f.originalname.slice(0, 200), mimeType: kind.mime, sizeBytes: f.size });
      }

      const created = await this.db.transaction(async (tx) => {
        const [s] = await tx
          .insert(submissions)
          .values({
            type: dto.type,
            title: dto.title.trim(),
            details: dto.details.trim(),
            penaltyId: dto.type === 'appeal' ? penaltyId : null,
            submittedBy: actor.sub,
          })
          .returning({ id: submissions.id });
        if (rows.length) await tx.insert(submissionFiles).values(rows.map((r) => ({ ...r, submissionId: s.id })));
        return s;
      });

      await this.log(actor, 'submission_created', 'submission', created.id, { type: dto.type, evidence: rows.length }, ip);
      await this.notifications.notifyRoles(
        dto.type === 'appeal' ? ['officer'] : ['officer', 'admin_dean'],
        dto.type === 'appeal' ? 'New excuse appeal' : `New ${dto.type}`,
        dto.title.trim(),
        dto.type === 'appeal' ? '/app/records' : '/app/voice',
        actor.sub,
      );
      return { id: created.id };
    } catch (e) {
      // Nothing is kept if saving failed halfway.
      await Promise.all(written.map((p) => unlink(p).catch(() => undefined)));
      await this.files.remove(written.map((p) => basename(p)));
      throw e;
    }
  }

  // Only the sender, the officer and the Dean may open evidence. Everyone else gets "not found".
  async getEvidence(id: number, actor: Actor) {
    const [row] = await this.db
      .select({ f: submissionFiles, ownerId: submissions.submittedBy })
      .from(submissionFiles)
      .innerJoin(submissions, eq(submissionFiles.submissionId, submissions.id))
      .where(eq(submissionFiles.id, id))
      .limit(1);
    if (!row || !(isReviewer(actor) || row.ownerId === actor.sub)) throw new NotFoundException('File not found');
    const path = join(UPLOAD_DIR, row.f.storedName);
    await this.files.restore(path, row.f.storedName);
    return { path, mimeType: row.f.mimeType };
  }

  async decide(id: number, dto: DecideDto, actor: Actor, ip?: string) {
    const [s] = await this.db.select().from(submissions).where(eq(submissions.id, id)).limit(1);
    if (!s) throw new NotFoundException('Submission not found');
    if (s.submittedBy === actor.sub) throw new ForbiddenException('You cannot review your own submission');
    if (s.status !== 'under_review') throw new BadRequestException('This submission was already decided');
    const response = dto.response?.trim();
    if (dto.decision === 'declined' && !response) throw new BadRequestException('Add a response explaining the decision');

    await this.db
      .update(submissions)
      .set({ status: dto.decision, response: response || null, reviewedBy: actor.sub, reviewedAt: new Date(), updatedAt: new Date() })
      .where(eq(submissions.id, id));
    if (s.type === 'appeal' && dto.decision === 'accepted' && s.penaltyId) {
      await this.db.update(penalties).set({ status: 'excused', updatedAt: new Date() }).where(eq(penalties.id, s.penaltyId));
    }
    await this.log(actor, s.type === 'appeal' ? 'appeal_decided' : 'submission_reviewed', 'submission', id, { decision: dto.decision }, ip);
    await this.notifications.notifyUsers(
      [s.submittedBy],
      s.type === 'appeal' ? `Your excuse appeal was ${dto.decision}` : `Your ${s.type} was ${dto.decision}`,
      response || s.title,
      s.type === 'appeal' ? '/app/records' : '/app/voice',
    );
    return { id, status: dto.decision };
  }
}












