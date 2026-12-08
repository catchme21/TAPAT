import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, type OnModuleInit } from '@nestjs/common';
import { and, asc, desc, eq, ilike, inArray, isNull, or } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { expenses, projects, safAdjustments, safAllocations, safDues, schoolYears, users } from '../db/schema';
import { NotificationsService } from '../notifications/notifications.service';
import type { Actor } from '../projects/projects.service';

const PESO = '\u20B1';
const fmt = (n: number) => `${PESO}${n.toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const money = (n: number) => n.toFixed(2);
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const r2 = (n: number) => Math.round(n * 100) / 100;

function validYear(label: string) {
  const m = /^(\d{4})-(\d{4})$/.exec(label);
  return !!m && Number(m[2]) === Number(m[1]) + 1;
}

export interface YearSummary {
  schoolYear: string;
  managed: boolean;
  feePerStudent: number | null;
  carryIn: number;
  collected: number;
  adjustments: number;
  total: number;
  disbursed: number;
  approvedToProjects: number;
  remaining: number;
  paidCount: number;
  dueCount: number;
}

@Injectable()
export class SafService implements OnModuleInit {
  private readonly logger = new Logger(SafService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: DB,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  // Allocations set before payments were tracked are kept, as a recorded adjustment.
  async onModuleInit() {
    try {
      const allocRows = await this.db.select().from(safAllocations);
      for (const a of allocRows) {
        if (Number(a.amount) === 0) continue;
        const [y] = await this.db.select({ id: schoolYears.id }).from(schoolYears).where(eq(schoolYears.label, a.schoolYear)).limit(1);
        const [adj] = await this.db.select({ id: safAdjustments.id }).from(safAdjustments).where(eq(safAdjustments.schoolYear, a.schoolYear)).limit(1);
        const [due] = await this.db.select({ id: safDues.id }).from(safDues).where(eq(safDues.schoolYear, a.schoolYear)).limit(1);
        if (y || adj || due) continue;
        let by = a.updatedBy;
        if (!by) {
          const [u] = await this.db.select({ id: users.id }).from(users).orderBy(asc(users.id)).limit(1);
          by = u?.id ?? null;
        }
        if (!by) continue;
        await this.db.insert(safAdjustments).values({
          schoolYear: a.schoolYear,
          delta: a.amount,
          reason: 'Allocation set before SAF payments were tracked',
          recordedBy: by,
        });
      }
      await this.refresh();
    } catch (e) {
      this.logger.warn(`SAF startup check failed: ${(e as Error).message}`);
    }
  }

  // Allocation of a year = balance carried in + paid student contributions + officer adjustments.
  private async computeAll() {
    const [yearRows, allocRows, adjRows, dueRows, projRows] = await Promise.all([
      this.db.select().from(schoolYears),
      this.db.select().from(safAllocations),
      this.db.select().from(safAdjustments),
      this.db.select().from(safDues),
      this.db.select().from(projects),
    ]);
    const approved = projRows.filter((p) => p.status === 'ongoing' || p.status === 'completed');
    const ids = approved.map((p) => p.id);
    const exps = ids.length
      ? await this.db.select().from(expenses).where(and(inArray(expenses.projectId, ids), isNull(expenses.voidedAt)))
      : [];

    const labels = Array.from(
      new Set([
        ...yearRows.map((y) => y.label),
        ...allocRows.map((a) => a.schoolYear),
        ...adjRows.map((a) => a.schoolYear),
        ...dueRows.map((d) => d.schoolYear),
        ...projRows.map((p) => p.schoolYear),
      ]),
    ).sort();

    const out = new Map<string, YearSummary>();
    let carry = 0;
    for (const y of labels) {
      const info = yearRows.find((r) => r.label === y);
      const dues = dueRows.filter((d) => d.schoolYear === y);
      const paid = dues.filter((d) => d.status === 'paid');
      const collected = sum(paid.map((d) => Number(d.amount)));
      const adjustments = sum(adjRows.filter((a) => a.schoolYear === y).map((a) => Number(a.delta)));
      const yearProjects = approved.filter((p) => p.schoolYear === y);
      const projIds = yearProjects.map((p) => p.id);
      const disbursed = sum(exps.filter((e) => projIds.includes(e.projectId)).map((e) => Number(e.amount)));
      const total = r2(carry + collected + adjustments);
      const remaining = r2(total - disbursed);
      out.set(y, {
        schoolYear: y,
        managed: !!info || allocRows.some((a) => a.schoolYear === y),
        feePerStudent: info ? Number(info.feePerStudent) : null,
        carryIn: r2(carry),
        collected: r2(collected),
        adjustments: r2(adjustments),
        total,
        disbursed: r2(disbursed),
        approvedToProjects: r2(sum(yearProjects.map((p) => Number(p.approvedBudget ?? 0)))),
        remaining,
        paidCount: paid.length,
        dueCount: dues.length,
      });
      carry = Math.max(0, remaining); // what is left becomes the opening balance of the next school year
    }
    return { out, labels };
  }

  // Keeps the stored allocation of each school year equal to the calculated total.
  async refresh() {
    const { out } = await this.computeAll();
    const rows = await this.db.select().from(safAllocations);
    for (const s of out.values()) {
      if (!s.managed) continue;
      const row = rows.find((r) => r.schoolYear === s.schoolYear);
      if (!row) {
        await this.db.insert(safAllocations).values({ schoolYear: s.schoolYear, amount: money(s.total) }).onConflictDoNothing();
      } else if (Math.abs(Number(row.amount) - s.total) > 0.004) {
        await this.db.update(safAllocations).set({ amount: money(s.total), updatedAt: new Date() }).where(eq(safAllocations.schoolYear, s.schoolYear));
      }
    }
  }

  private async latestLabel() {
    const rows = await this.db.select({ label: schoolYears.label }).from(schoolYears).orderBy(desc(schoolYears.label)).limit(1);
    return rows[0]?.label ?? null;
  }

  // Every active student gets a contribution record for the school year.
  private async ensureDues(label: string) {
    const [y] = await this.db.select().from(schoolYears).where(eq(schoolYears.label, label)).limit(1);
    if (!y) return 0;
    const fee = Number(y.feePerStudent);
    if (fee <= 0) return 0;
    const students = await this.db.select({ id: users.id }).from(users).where(and(eq(users.role, 'student'), eq(users.status, 'active')));
    const existing = await this.db.select({ id: safDues.studentUserId }).from(safDues).where(eq(safDues.schoolYear, label));
    const have = new Set(existing.map((e) => e.id));
    const missing = students.filter((s) => !have.has(s.id));
    if (missing.length) {
      await this.db
        .insert(safDues)
        .values(missing.map((s) => ({ schoolYear: label, studentUserId: s.id, amount: money(fee) })))
        .onConflictDoNothing();
    }
    return missing.length;
  }

  async listYears() {
    const { out } = await this.computeAll();
    return Array.from(out.values()).reverse();
  }

  async year(label: string) {
    const { out } = await this.computeAll();
    const s = out.get(label);
    if (!s) throw new NotFoundException('School year not found');
    return s;
  }

  async createYear(schoolYear: string, fee: number, actor: Actor, ip?: string) {
    const label = schoolYear.trim();
    if (!validYear(label)) throw new BadRequestException('Use a school year like 2027-2028 (the second year must follow the first)');
    const [exists] = await this.db.select({ id: schoolYears.id }).from(schoolYears).where(eq(schoolYears.label, label)).limit(1);
    if (exists) throw new ConflictException('This school year already exists');
    await this.db.insert(schoolYears).values({ label, feePerStudent: money(fee), createdBy: actor.sub });
    const created = await this.ensureDues(label);
    await this.audit.log({
      actorId: actor.sub,
      action: 'school_year_created',
      targetType: 'saf',
      targetId: label,
      details: { fee, dues: created },
      ip,
    });
    if (created > 0) {
      await this.notifications.notifyRoles(
        ['student'],
        `SAF contribution for SY ${label}`,
        `Your SAF contribution is ${fmt(fee)}. Pay the CSC-CCS Officer, who will record it.`,
        '/app/records',
      );
    }
    await this.refresh();
    return this.year(label);
  }

  async updateYear(label: string, fee: number, actor: Actor, ip?: string) {
    const [y] = await this.db.select().from(schoolYears).where(eq(schoolYears.label, label)).limit(1);
    if (!y) throw new NotFoundException('This school year is not set up for SAF yet');
    const before = Number(y.feePerStudent);
    await this.db.update(schoolYears).set({ feePerStudent: money(fee) }).where(eq(schoolYears.label, label));
    await this.db
      .update(safDues)
      .set({ amount: money(fee), updatedAt: new Date() })
      .where(and(eq(safDues.schoolYear, label), eq(safDues.status, 'unpaid')));
    if (label === (await this.latestLabel())) await this.ensureDues(label);
    await this.audit.log({
      actorId: actor.sub,
      action: 'school_year_fee_changed',
      targetType: 'saf',
      targetId: label,
      details: { from: before, to: fee },
      ip,
    });
    await this.refresh();
    return this.year(label);
  }

  async dues(label: string, q?: string, status?: string) {
    if (!validYear(label)) throw new BadRequestException('Invalid school year');
    if (label === (await this.latestLabel())) await this.ensureDues(label);
    const conds = [eq(safDues.schoolYear, label)];
    if (status === 'paid' || status === 'unpaid') conds.push(eq(safDues.status, status));
    const term = (q ?? '').replace(/[%_\\]/g, '').trim();
    if (term) {
      const like = `%${term}%`;
      conds.push(or(ilike(users.fullName, like), ilike(users.studentId, like))!);
    }
    const rows = await this.db
      .select({ d: safDues, name: users.fullName, code: users.studentId })
      .from(safDues)
      .innerJoin(users, eq(safDues.studentUserId, users.id))
      .where(and(...conds))
      .orderBy(asc(users.fullName))
      .limit(300);
    return rows.map((r) => ({
      id: r.d.id,
      studentCode: r.code,
      studentName: r.name,
      amount: Number(r.d.amount),
      status: r.d.status,
      paidAt: r.d.paidAt,
    }));
  }

  // Marking a contribution paid adds it to the allocation. Marking it unpaid takes it out again.
  async setDueStatus(id: number, status: 'paid' | 'unpaid', actor: Actor, ip?: string) {
    const [d] = await this.db.select().from(safDues).where(eq(safDues.id, id)).limit(1);
    if (!d) throw new NotFoundException('Contribution record not found');
    if (d.status === status) return { id, status };
    const amount = Number(d.amount);
    if (status === 'unpaid') {
      const s = await this.year(d.schoolYear);
      if (s.total - amount < s.approvedToProjects - 0.004) {
        throw new BadRequestException('Marking this as unpaid would put the SAF below the budgets already approved to projects.');
      }
    }
    await this.db
      .update(safDues)
      .set({ status, paidAt: status === 'paid' ? new Date() : null, settledBy: actor.sub, updatedAt: new Date() })
      .where(eq(safDues.id, id));
    const [student] = await this.db.select({ code: users.studentId }).from(users).where(eq(users.id, d.studentUserId)).limit(1);
    await this.audit.log({
      actorId: actor.sub,
      action: status === 'paid' ? 'saf_payment_recorded' : 'saf_payment_reversed',
      targetType: 'saf',
      targetId: d.schoolYear,
      details: { amount, student: student?.code },
      ip,
    });
    await this.notifications.notifyUsers(
      [d.studentUserId],
      status === 'paid' ? 'SAF payment recorded' : 'SAF payment status changed',
      status === 'paid'
        ? `Your SAF contribution for SY ${d.schoolYear} was marked paid. Thank you.`
        : `Your SAF contribution for SY ${d.schoolYear} was marked unpaid.`,
      '/app/records',
    );
    await this.refresh();
    return { id, status };
  }

  // The officer sets the new total allocation. The difference is saved as a recorded adjustment.
  async adjust(label: string, newTotal: number, reason: string, actor: Actor, ip?: string) {
    const s = await this.year(label);
    if (newTotal < s.approvedToProjects - 0.004) {
      throw new BadRequestException(`The allocation cannot be lower than the ${fmt(s.approvedToProjects)} already approved to projects`);
    }
    const delta = r2(newTotal - s.total);
    if (delta === 0) throw new BadRequestException('The allocation is already that amount');
    await this.db.insert(safAdjustments).values({ schoolYear: label, delta: money(delta), reason: reason.trim(), recordedBy: actor.sub });
    await this.audit.log({
      actorId: actor.sub,
      action: 'saf_allocation_adjusted',
      targetType: 'saf',
      targetId: label,
      details: { from: s.total, to: r2(newTotal), reason: reason.trim() },
      ip,
    });
    await this.refresh();
    return this.year(label);
  }

  async adjustments(label: string) {
    const rows = await this.db
      .select({ a: safAdjustments, by: users.fullName })
      .from(safAdjustments)
      .innerJoin(users, eq(safAdjustments.recordedBy, users.id))
      .where(eq(safAdjustments.schoolYear, label))
      .orderBy(desc(safAdjustments.createdAt), desc(safAdjustments.id));
    return rows.map((r) => ({ id: r.a.id, delta: Number(r.a.delta), reason: r.a.reason, by: r.by, createdAt: r.a.createdAt }));
  }

  // The student's own contribution records.
  async myDues(actor: Actor) {
    const latest = await this.latestLabel();
    if (latest) {
      const [y] = await this.db.select().from(schoolYears).where(eq(schoolYears.label, latest)).limit(1);
      if (y && Number(y.feePerStudent) > 0) {
        await this.db
          .insert(safDues)
          .values({ schoolYear: latest, studentUserId: actor.sub, amount: money(Number(y.feePerStudent)) })
          .onConflictDoNothing();
      }
    }
    const rows = await this.db.select().from(safDues).where(eq(safDues.studentUserId, actor.sub)).orderBy(desc(safDues.schoolYear));
    return rows.map((d) => ({ id: d.id, schoolYear: d.schoolYear, amount: Number(d.amount), status: d.status, paidAt: d.paidAt }));
  }
}
