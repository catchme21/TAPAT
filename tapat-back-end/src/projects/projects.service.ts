import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SafService } from '../saf/saf.service';
import { DEAN_ROLES } from '../auth/roles.decorator';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { expenses, projects, safAllocations, type Deliverable } from '../db/schema';
import type {
  CreateExpenseDto,
  CreateProjectDto,
  DeliverableDto,
  ReviewProjectDto,
  SetSafDto,
  UpdateDeliverablesDto,
  UpdateExpenseDto,
  UpdateProjectDto,
} from './dto/projects.dto';

export interface Actor {
  sub: number;
  role: string;
}

type ProjectRow = typeof projects.$inferSelect;
type ExpenseRow = typeof expenses.$inferSelect;

const PESO = '\u20B1';
// Only the Dean reviews projects and sets the SAF allocation.
const isAdmin = (a: Actor) => (DEAN_ROLES as string[]).includes(a.role);
const money = (n: number) => n.toFixed(2);
const fmt = (n: number) => `${PESO}${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

export function currentSchoolYear(d = new Date()) {
  const y = d.getFullYear();
  return d.getMonth() >= 5 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

function defaultDeliverables(): Deliverable[] {
  return [
    { id: randomUUID(), label: 'Approved Project Proposal', done: false, signoff: false },
    { id: randomUUID(), label: 'Itemized Budget Breakdown', done: false, signoff: false },
    { id: randomUUID(), label: 'Official Receipts & Liquidation', done: false, signoff: false },
    { id: randomUUID(), label: 'Attendance & Photo Documentation', done: false, signoff: false },
    { id: randomUUID(), label: 'Dean Accomplishment Sign-off', done: false, signoff: true },
  ];
}

// Officers can edit the checklist, but never touch the Dean sign-off items.
function mergeDeliverables(existing: Deliverable[], incoming: DeliverableDto[], admin: boolean): Deliverable[] {
  const byId = new Map(existing.map((d) => [d.id, d]));
  const out: Deliverable[] = [];
  for (const inc of incoming) {
    const prev = inc.id ? byId.get(inc.id) : undefined;
    if (prev?.signoff && !admin) {
      out.push(prev);
      continue;
    }
    out.push({
      id: prev?.id ?? randomUUID(),
      label: inc.label.trim(),
      done: inc.done,
      signoff: admin ? (inc.signoff ?? prev?.signoff ?? false) : (prev?.signoff ?? false),
    });
  }
  if (!admin) {
    for (const prev of existing) {
      if (prev.signoff && !out.some((o) => o.id === prev.id)) out.push(prev);
    }
  }
  return out;
}

function summarize(p: ProjectRow, exp: ExpenseRow[]) {
  const disbursed = sum(exp.filter((e) => !e.voidedAt).map((e) => Number(e.amount)));
  const total = p.deliverables.length;
  const done = p.deliverables.filter((d) => d.done).length;
  return {
    id: p.id,
    title: p.title,
    description: p.description,
    semester: p.semester,
    schoolYear: p.schoolYear,
    status: p.status,
    remarks: p.remarks,
    proposedBudget: Number(p.proposedBudget),
    approvedBudget: p.approvedBudget === null ? null : Number(p.approvedBudget),
    disbursed,
    deliverablesDone: done,
    deliverablesTotal: total,
    tcs: total ? Math.round((done / total) * 1000) / 10 : null,
    createdAt: p.createdAt,
  };
}

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DB,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly safSvc: SafService,
  ) {}

  private async get(id: number) {
    const [p] = await this.db.select().from(projects).where(eq(projects.id, id)).limit(1);
    if (!p) throw new NotFoundException('Project not found');
    return p;
  }

  private canSeeRejected(a: Actor) {
    return isAdmin(a) || a.role === 'officer';
  }

  private async assertSafLimit(schoolYear: string, newApproved: number, excludeId?: number) {
    await this.safSvc.refresh();
    const [alloc] = await this.db.select().from(safAllocations).where(eq(safAllocations.schoolYear, schoolYear)).limit(1);
    if (!alloc) return;
    const rows = await this.db
      .select()
      .from(projects)
      .where(and(eq(projects.schoolYear, schoolYear), inArray(projects.status, ['ongoing', 'completed'])));
    const others = sum(rows.filter((r) => r.id !== excludeId).map((r) => Number(r.approvedBudget ?? 0)));
    const remaining = Number(alloc.amount) - others;
    if (newApproved > remaining) {
      throw new BadRequestException(`This exceeds the SAF allocation for SY ${schoolYear}. Only ${fmt(remaining)} is left to approve.`);
    }
  }

  private async spent(projectId: number, excludeExpenseId?: number) {
    const rows = await this.db
      .select()
      .from(expenses)
      .where(and(eq(expenses.projectId, projectId), isNull(expenses.voidedAt)));
    return sum(rows.filter((e) => e.id !== excludeExpenseId).map((e) => Number(e.amount)));
  }

  private async assertWithinBudget(p: ProjectRow, amount: number, excludeExpenseId?: number) {
    const spent = await this.spent(p.id, excludeExpenseId);
    const approved = Number(p.approvedBudget ?? 0);
    if (spent + amount > approved) {
      throw new BadRequestException(`This expense exceeds the approved budget. Only ${fmt(approved - spent)} is left.`);
    }
  }

  private log(actor: Actor, action: string, targetType: string, targetId: number, details?: Record<string, unknown>, ip?: string) {
    return this.audit.log({ actorId: actor.sub, action, targetType, targetId: String(targetId), details, ip });
  }

  async list(actor: Actor, status?: string) {
    const rows = await this.db.select().from(projects).orderBy(desc(projects.createdAt));
    const visible = rows.filter((p) => p.status !== 'rejected' || this.canSeeRejected(actor));
    const filtered = status ? visible.filter((p) => p.status === status) : visible;
    const ids = filtered.map((p) => p.id);
    const exp = ids.length ? await this.db.select().from(expenses).where(inArray(expenses.projectId, ids)) : [];
    return filtered.map((p) => summarize(p, exp.filter((e) => e.projectId === p.id)));
  }

  async detail(id: number, actor: Actor) {
    const p = await this.get(id);
    if (p.status === 'rejected' && !this.canSeeRejected(actor)) throw new NotFoundException('Project not found');
    const exp = await this.db.select().from(expenses).where(eq(expenses.projectId, id)).orderBy(desc(expenses.expenseDate), desc(expenses.id));
    return {
      ...summarize(p, exp),
      deliverables: p.deliverables,
      expenses: exp.map((e) => ({
        id: e.id,
        projectId: e.projectId,
        description: e.description,
        amount: Number(e.amount),
        expenseDate: e.expenseDate,
        voided: !!e.voidedAt,
        voidReason: e.voidReason,
      })),
    };
  }

  async create(dto: CreateProjectDto, actor: Actor, ip?: string) {
    const [p] = await this.db
      .insert(projects)
      .values({
        title: dto.title.trim(),
        description: dto.description.trim(),
        semester: dto.semester,
        schoolYear: dto.schoolYear ?? currentSchoolYear(),
        proposedBudget: money(dto.proposedBudget),
        deliverables: defaultDeliverables(),
        createdBy: actor.sub,
      })
      .returning();
    await this.log(actor, 'project_submitted', 'project', p.id, { proposedBudget: dto.proposedBudget }, ip);
    await this.notifications.notifyRoles(['admin_dean'], 'New project submitted', `${p.title} is waiting for your review.`, `/app/projects?open=${p.id}`, actor.sub);
    return summarize(p, []);
  }

  async update(id: number, dto: UpdateProjectDto, actor: Actor, ip?: string) {
    const p = await this.get(id);
    const admin = isAdmin(actor);
    if (!admin) {
      if (p.status !== 'under_review' && p.status !== 'rejected') {
        throw new BadRequestException('Officers can only edit projects that are under review or rejected');
      }
      if (dto.approvedBudget !== undefined) {
        throw new ForbiddenException('Only the Dean can change the approved budget');
      }
    }
    const patch: Partial<typeof projects.$inferInsert> = { updatedAt: new Date() };
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.description !== undefined) patch.description = dto.description.trim();
    if (dto.semester !== undefined) patch.semester = dto.semester;
    if (dto.schoolYear !== undefined) patch.schoolYear = dto.schoolYear;
    if (dto.proposedBudget !== undefined) patch.proposedBudget = money(dto.proposedBudget);
    if (dto.approvedBudget !== undefined) {
      if (p.status === 'under_review' || p.status === 'rejected') {
        throw new BadRequestException('Set the approved budget when accepting the project');
      }
      if (dto.approvedBudget < (await this.spent(id))) {
        throw new BadRequestException('The approved budget cannot be lower than what is already disbursed');
      }
      await this.assertSafLimit(dto.schoolYear ?? p.schoolYear, dto.approvedBudget, id);
      patch.approvedBudget = money(dto.approvedBudget);
    }
    if (!admin && p.status === 'rejected') {
      patch.status = 'under_review'; // edited and resubmitted
      patch.reviewedBy = null;
      patch.reviewedAt = null;
    }
    const [updated] = await this.db.update(projects).set(patch).where(eq(projects.id, id)).returning();
    await this.log(actor, 'project_updated', 'project', id, { resubmitted: !admin && p.status === 'rejected' }, ip);
    const exp = await this.db.select().from(expenses).where(eq(expenses.projectId, id));
    return summarize(updated, exp);
  }

  async review(id: number, dto: ReviewProjectDto, actor: Actor, ip?: string) {
    const p = await this.get(id);
    if (p.status !== 'under_review') throw new BadRequestException('Only projects under review can be reviewed');

    if (dto.decision === 'reject') {
      if (!dto.remarks?.trim()) throw new BadRequestException('Add a remark explaining the rejection');
      await this.db
        .update(projects)
        .set({ status: 'rejected', remarks: dto.remarks.trim(), reviewedBy: actor.sub, reviewedAt: new Date(), updatedAt: new Date() })
        .where(eq(projects.id, id));
      await this.log(actor, 'project_rejected', 'project', id, undefined, ip);
      await this.notifications.notifyUsers([p.createdBy], 'Your project was rejected', `${p.title}: ${dto.remarks.trim()}`, `/app/projects?open=${id}`);
      return { id, status: 'rejected' };
    }

    const approved = dto.approvedBudget ?? Number(p.proposedBudget);
    await this.assertSafLimit(p.schoolYear, approved, id);
    const deliverables = p.deliverables.map((d) => (d.label === 'Approved Project Proposal' ? { ...d, done: true } : d));
    await this.db
      .update(projects)
      .set({
        status: 'ongoing',
        approvedBudget: money(approved),
        remarks: dto.remarks?.trim() || null,
        deliverables,
        reviewedBy: actor.sub,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(projects.id, id));
    await this.log(actor, 'project_accepted', 'project', id, { approvedBudget: approved }, ip);
    await this.notifications.notifyUsers([p.createdBy], 'Your project was accepted', `${p.title} is now approved. You can record expenses.`, `/app/projects?open=${id}`);
    return { id, status: 'ongoing' };
  }

  async reopen(id: number, actor: Actor, ip?: string) {
    const p = await this.get(id);
    if (p.status !== 'rejected') throw new BadRequestException('Only rejected projects can be reopened');
    await this.db
      .update(projects)
      .set({ status: 'under_review', remarks: null, reviewedBy: null, reviewedAt: null, updatedAt: new Date() })
      .where(eq(projects.id, id));
    await this.log(actor, 'project_reopened', 'project', id, undefined, ip);
    return { id, status: 'under_review' };
  }

  async complete(id: number, actor: Actor, ip?: string) {
    const p = await this.get(id);
    if (p.status !== 'ongoing') throw new BadRequestException('Only ongoing projects can be marked completed');
    await this.db.update(projects).set({ status: 'completed', updatedAt: new Date() }).where(eq(projects.id, id));
    await this.log(actor, 'project_completed', 'project', id, undefined, ip);
    return { id, status: 'completed' };
  }

  async updateDeliverables(id: number, dto: UpdateDeliverablesDto, actor: Actor, ip?: string) {
    const p = await this.get(id);
    const items = mergeDeliverables(p.deliverables, dto.items, isAdmin(actor));
    if (items.length === 0) throw new BadRequestException('A project needs at least one requirement');
    await this.db.update(projects).set({ deliverables: items, updatedAt: new Date() }).where(eq(projects.id, id));
    const before = new Map(p.deliverables.map((d) => [d.id, d]));
    const added = items.filter((d) => !before.has(d.id)).map((d) => d.label);
    const removed = p.deliverables.filter((d) => !items.some((i) => i.id === d.id)).map((d) => d.label);
    const renamed = items
      .filter((d) => before.has(d.id) && before.get(d.id)!.label !== d.label)
      .map((d) => ({ from: before.get(d.id)!.label, to: d.label }));
    await this.log(
      actor,
      'deliverables_updated',
      'project',
      id,
      { done: items.filter((d) => d.done).length, total: items.length, added, removed, renamed },
      ip,
    );
    return { deliverables: items };
  }

  async addExpense(projectId: number, dto: CreateExpenseDto, actor: Actor, ip?: string) {
    const p = await this.get(projectId);
    if (p.status !== 'ongoing' && p.status !== 'completed') {
      throw new BadRequestException('Expenses can only be recorded on approved projects');
    }
    await this.assertWithinBudget(p, dto.amount);
    const [e] = await this.db
      .insert(expenses)
      .values({
        projectId,
        description: dto.description.trim(),
        amount: money(dto.amount),
        expenseDate: dto.expenseDate,
        recordedBy: actor.sub,
      })
      .returning();
    await this.log(actor, 'expense_recorded', 'expense', e.id, { projectId, amount: dto.amount }, ip);
    return { id: e.id };
  }

  async updateExpense(id: number, dto: UpdateExpenseDto, actor: Actor, ip?: string) {
    const [e] = await this.db.select().from(expenses).where(eq(expenses.id, id)).limit(1);
    if (!e) throw new NotFoundException('Expense not found');
    if (e.voidedAt) throw new BadRequestException('A voided expense cannot be edited');
    const p = await this.get(e.projectId);
    if (p.status !== 'ongoing' && p.status !== 'completed') {
      throw new BadRequestException('Expenses can only be changed on approved projects');
    }
    if (dto.amount !== undefined) await this.assertWithinBudget(p, dto.amount, id);
    const patch: Partial<typeof expenses.$inferInsert> = { updatedAt: new Date() };
    if (dto.description !== undefined) patch.description = dto.description.trim();
    if (dto.amount !== undefined) patch.amount = money(dto.amount);
    if (dto.expenseDate !== undefined) patch.expenseDate = dto.expenseDate;
    await this.db.update(expenses).set(patch).where(eq(expenses.id, id));
    await this.log(actor, 'expense_updated', 'expense', id, { projectId: e.projectId }, ip);
    return { id };
  }

  async voidExpense(id: number, reason: string, actor: Actor, ip?: string) {
    const [e] = await this.db.select().from(expenses).where(eq(expenses.id, id)).limit(1);
    if (!e) throw new NotFoundException('Expense not found');
    if (e.voidedAt) throw new BadRequestException('This expense is already voided');
    await this.db
      .update(expenses)
      .set({ voidedAt: new Date(), voidReason: reason.trim(), updatedAt: new Date() })
      .where(eq(expenses.id, id));
    await this.log(actor, 'expense_voided', 'expense', id, { projectId: e.projectId, reason: reason.trim() }, ip);
    return { id };
  }

  async saf(schoolYear?: string) {
    await this.safSvc.refresh();
    const sy = schoolYear ?? currentSchoolYear();
    const [alloc] = await this.db.select().from(safAllocations).where(eq(safAllocations.schoolYear, sy)).limit(1);
    const approved = await this.db
      .select()
      .from(projects)
      .where(and(eq(projects.schoolYear, sy), inArray(projects.status, ['ongoing', 'completed'])));
    const ids = approved.map((r) => r.id);
    const exp = ids.length
      ? await this.db.select().from(expenses).where(and(inArray(expenses.projectId, ids), isNull(expenses.voidedAt)))
      : [];
    const allocation = alloc ? Number(alloc.amount) : null;
    const disbursed = sum(exp.map((e) => Number(e.amount)));
    return {
      schoolYear: sy,
      allocation,
      approvedToProjects: sum(approved.map((r) => Number(r.approvedBudget ?? 0))),
      disbursed,
      remainingBalance: allocation === null ? null : allocation - disbursed,
    };
  }

  async setSaf(dto: SetSafDto, actor: Actor, ip?: string) {
    const current = await this.saf(dto.schoolYear);
    if (dto.amount < current.approvedToProjects) {
      throw new BadRequestException(`The allocation cannot be lower than the ${fmt(current.approvedToProjects)} already approved to projects`);
    }
    await this.db
      .insert(safAllocations)
      .values({ schoolYear: dto.schoolYear, amount: money(dto.amount), updatedBy: actor.sub })
      .onConflictDoUpdate({
        target: safAllocations.schoolYear,
        set: { amount: money(dto.amount), updatedBy: actor.sub, updatedAt: new Date() },
      });
    await this.audit.log({
      actorId: actor.sub,
      action: 'saf_allocation_set',
      targetType: 'saf',
      targetId: dto.schoolYear,
      details: { amount: dto.amount },
      ip,
    });
    return this.saf(dto.schoolYear);
  }
}











