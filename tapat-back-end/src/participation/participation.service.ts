import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { penalties, projects, submissions, users } from '../db/schema';
import type { Actor } from '../projects/projects.service';
import type { CancelPenaltyDto, CreateSubmissionDto, DecideDto, IssuePenaltyDto } from './dto/participation.dto';

const isReviewer = (a: Actor) => a.role === 'officer' || a.role === 'admin_dean';

@Injectable()
export class ParticipationService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DB,
    private readonly audit: AuditService,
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
        appeal: a ? { id: a.id, title: a.title, details: a.details, status: a.status, response: a.response } : null,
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
      };
    });
  }

  async createSubmission(dto: CreateSubmissionDto, actor: Actor, ip?: string) {
    if (dto.type === 'appeal') {
      if (actor.role !== 'student') throw new ForbiddenException('Only students can appeal a citation');
      if (!dto.penaltyId) throw new BadRequestException('Choose the citation you are appealing');
      const [pen] = await this.db
        .select()
        .from(penalties)
        .where(and(eq(penalties.id, dto.penaltyId), eq(penalties.studentUserId, actor.sub)))
        .limit(1);
      if (!pen) throw new NotFoundException('Citation not found');
      if (pen.status !== 'unsettled') throw new BadRequestException('Only unsettled citations can be appealed');
      const [existing] = await this.db
        .select({ id: submissions.id })
        .from(submissions)
        .where(and(eq(submissions.type, 'appeal'), eq(submissions.penaltyId, dto.penaltyId)))
        .limit(1);
      if (existing) throw new BadRequestException('An appeal was already submitted for this citation');
    }
    const [s] = await this.db
      .insert(submissions)
      .values({
        type: dto.type,
        title: dto.title.trim(),
        details: dto.details.trim(),
        penaltyId: dto.type === 'appeal' ? dto.penaltyId : null,
        submittedBy: actor.sub,
      })
      .returning({ id: submissions.id });
    await this.log(actor, 'submission_created', 'submission', s.id, { type: dto.type }, ip);
    return { id: s.id };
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
    return { id, status: dto.decision };
  }
}
