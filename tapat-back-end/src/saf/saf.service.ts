import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, type OnModuleInit } from '@nestjs/common';
import { and, asc, desc, eq, ilike, inArray, isNull, or } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { expenses, projects, safAdjustments, safAllocations, safDues, schoolYears, users } from '../db/schema';
import { NotificationsService } from '../notifications/notifications.service';
import type { Actor } from '../projects/projects.service';

type Sem = '1st' | '2nd';

const PESO = '\u20B1';
const fmt = (n: number) => `${PESO}${n.toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const money = (n: number) => n.toFixed(2);
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const r2 = (n: number) => Math.round(n * 100) / 100;

function validYear(label: string) {
  const m = /^(\d{4})-(\d{4})$/.exec(label);
  return !!m && Number(m[2]) === Number(m[1]) + 1;
}

export interface SemStats {
  collected: number;
  paidCount: number;
  dueCount: number;
}

export interface YearSummary {
  schoolYear: string;
  managed: boolean;
  fee1st: number | null;
  fee2nd: number | null;
  carryIn: number;
  collected: number;
  adjustments: number;
  total: number;
  disbursed: number;
  approvedToProjects: number;
  remaining: number;
  paidCount: number;
  dueCount: number;
  semesters: { '1st': SemStats; '2nd': SemStats };
}

@Injectable()
export class SafService implements OnModuleInit {
  private readonly logger = new Logger(SafService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: DB,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async onModuleInit() {
    try {
      // Allocations set before payments were tracked are kept, as a recorded adjustment.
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

      // School years made before contributions were per semester: the one fee applies to both semesters.
      const yrs = await this.db.select().from(schoolYears);
      for (const y of yrs) {
        if (Number(y.fee1st) === 0 && Number(y.fee2nd) === 0 && Number(y.feePerStudent) > 0) {
          await this.db.update(schoolYears).set({ fee1st: y.feePerStudent, fee2nd: y.feePerStudent }).where(eq(schoolYears.id, y.id));
          const first = await this.db
            .select({ studentUserId: safDues.studentUserId })
            .from(safDues)
            .where(and(eq(safDues.schoolYear, y.label), eq(safDues.semester, '1st'), eq(safDues.manual, false)));
          if (first.length) {
            await this.db
              .insert(safDues)
              .values(first.map((d) => ({ schoolYear: y.label, semester: '2nd' as const, studentUserId: d.studentUserId, amount: y.feePerStudent })))
              .onConflictDoNothing();
          }
        }
      }
      await this.refresh();
    } catch (e) {
      this.logger.warn(`SAF startup check failed: ${(e as Error).message}`);
    }
  }

  // Allocation of a year = balance carried in + paid contributions (both semesters) + officer adjustments.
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
      const live = dueRows.filter((d) => d.schoolYear === y && d.status !== 'cancelled');
      const stats = (sem: Sem): SemStats => {
        const s = live.filter((d) => d.semester === sem);
        const paid = s.filter((d) => d.status === 'paid');
        return { collected: r2(sum(paid.map((d) => Number(d.amount)))), paidCount: paid.length, dueCount: s.length };
      };
      const s1 = stats('1st');
      const s2 = stats('2nd');
      const collected = r2(s1.collected + s2.collected);
      const adjustments = sum(adjRows.filter((a) => a.schoolYear === y).map((a) => Number(a.delta)));
      const yearProjects = approved.filter((p) => p.schoolYear === y);
      const projIds = yearProjects.map((p) => p.id);
      const disbursed = sum(exps.filter((e) => projIds.includes(e.projectId)).map((e) => Number(e.amount)));
      const total = r2(carry + collected + adjustments);
      const remaining = r2(total - disbursed);
      out.set(y, {
        schoolYear: y,
        managed: !!info || allocRows.some((a) => a.schoolYear === y),
        fee1st: info ? Number(info.fee1st) : null,
        fee2nd: info ? Number(info.fee2nd) : null,
        carryIn: r2(carry),
        collected,
        adjustments: r2(adjustments),
        total,
        disbursed: r2(disbursed),
        approvedToProjects: r2(sum(yearProjects.map((p) => Number(p.approvedBudget ?? 0)))),
        remaining,
        paidCount: s1.paidCount + s2.paidCount,
        dueCount: s1.dueCount + s2.dueCount,
        semesters: { '1st': s1, '2nd': s2 },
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

  // Used only when a school year (or a semester fee) is first opened. Students who arrive later are added by hand.
  private async createSemesterDues(label: string, sem: Sem, fee: number) {
    if (fee <= 0) return 0;
    const students = await this.db.select({ id: users.id }).from(users).where(and(eq(users.role, 'student'), eq(users.status, 'active')));
    const existing = await this.db
      .select({ id: safDues.studentUserId })
      .from(safDues)
      .where(and(eq(safDues.schoolYear, label), eq(safDues.semester, sem)));
    const have = new Set(existing.map((e) => e.id));
    const missing = students.filter((s) => !have.has(s.id));
    if (missing.length) {
      await this.db
        .insert(safDues)
        .values(missing.map((s) => ({ schoolYear: label, semester: sem, studentUserId: s.id, amount: money(fee) })))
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

  async createYear(schoolYear: string, fee1st: number, fee2nd: number, actor: Actor, ip?: string) {
    const label = schoolYear.trim();
    if (!validYear(label)) throw new BadRequestException('Use a school year like 2027-2028 (the second year must follow the first)');
    const [exists] = await this.db.select({ id: schoolYears.id }).from(schoolYears).where(eq(schoolYears.label, label)).limit(1);
    if (exists) throw new ConflictException('This school year already exists');
    await this.db.insert(schoolYears).values({
      label,
      feePerStudent: money(fee1st),
      fee1st: money(fee1st),
      fee2nd: money(fee2nd),
      createdBy: actor.sub,
    });
    const c1 = await this.createSemesterDues(label, '1st', fee1st);
    const c2 = await this.createSemesterDues(label, '2nd', fee2nd);
    await this.audit.log({
      actorId: actor.sub,
      action: 'school_year_created',
      targetType: 'saf',
      targetId: label,
      details: { fee1st, fee2nd, dues: c1 + c2 },
      ip,
    });
    if (c1 + c2 > 0) {
      await this.notifications.notifyRoles(
        ['student'],
        `SAF contributions for SY ${label}`,
        `1st semester ${fmt(fee1st)}, 2nd semester ${fmt(fee2nd)}. Pay the CSC-CCS Officer before or after each semester starts. The officer will record it.`,
        '/app/records',
      );
    }
    await this.refresh();
    return this.year(label);
  }

  async updateYear(label: string, fee1st: number, fee2nd: number, actor: Actor, ip?: string) {
    const [y] = await this.db.select().from(schoolYears).where(eq(schoolYears.label, label)).limit(1);
    if (!y) throw new NotFoundException('This school year is not set up for SAF yet');
    await this.db
      .update(schoolYears)
      .set({ feePerStudent: money(fee1st), fee1st: money(fee1st), fee2nd: money(fee2nd) })
      .where(eq(schoolYears.label, label));
    for (const [sem, fee] of [['1st', fee1st], ['2nd', fee2nd]] as [Sem, number][]) {
      // Unpaid, non-manual contributions follow the new amount. Paid and manual ones keep theirs.
      await this.db
        .update(safDues)
        .set({ amount: money(fee), updatedAt: new Date() })
        .where(and(eq(safDues.schoolYear, label), eq(safDues.semester, sem), eq(safDues.status, 'unpaid'), eq(safDues.manual, false)));
      const [any] = await this.db
        .select({ id: safDues.id })
        .from(safDues)
        .where(and(eq(safDues.schoolYear, label), eq(safDues.semester, sem)))
        .limit(1);
      if (!any) await this.createSemesterDues(label, sem, fee);
    }
    await this.audit.log({
      actorId: actor.sub,
      action: 'school_year_fee_changed',
      targetType: 'saf',
      targetId: label,
      details: { from: { fee1st: Number(y.fee1st), fee2nd: Number(y.fee2nd) }, to: { fee1st, fee2nd } },
      ip,
    });
    await this.refresh();
    return this.year(label);
  }

  async dues(label: string, q?: string, status?: string, semester?: string) {
    if (!validYear(label)) throw new BadRequestException('Invalid school year');
    const conds = [eq(safDues.schoolYear, label)];
    if (status === 'paid' || status === 'unpaid' || status === 'cancelled') conds.push(eq(safDues.status, status));
    if (semester === '1st' || semester === '2nd') conds.push(eq(safDues.semester, semester));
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
      .orderBy(asc(users.fullName), asc(safDues.semester))
      .limit(400);
    return rows.map((r) => ({
      id: r.d.id,
      studentCode: r.code,
      studentName: r.name,
      semester: r.d.semester,
      amount: Number(r.d.amount),
      status: r.d.status,
      manual: r.d.manual,
      note: r.d.note,
      paidAt: r.d.paidAt,
    }));
  }

  // Marking a contribution paid adds it to the allocation. Marking it unpaid takes it out again.
  async setDueStatus(id: number, status: 'paid' | 'unpaid', actor: Actor, ip?: string) {
    const [d] = await this.db.select().from(safDues).where(eq(safDues.id, id)).limit(1);
    if (!d) throw new NotFoundException('Contribution record not found');
    if (d.status === 'cancelled') throw new BadRequestException('A cancelled contribution cannot be changed');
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
      details: { amount, semester: d.semester, student: student?.code },
      ip,
    });
    await this.notifications.notifyUsers(
      [d.studentUserId],
      status === 'paid' ? 'SAF payment recorded' : 'SAF payment status changed',
      status === 'paid'
        ? `Your SAF contribution for the ${d.semester} semester of SY ${d.schoolYear} was marked paid. Thank you.`
        : `Your SAF contribution for the ${d.semester} semester of SY ${d.schoolYear} was marked unpaid.`,
      '/app/records',
    );
    await this.refresh();
    return { id, status };
  }

  // Manual SAF citation: for example a student who registered or enrolled late.
  async addManual(
    dto: { studentCode: string; schoolYear: string; semester: '1st' | '2nd' | 'both'; amount?: number; reason: string },
    actor: Actor,
    ip?: string,
  ) {
    const label = dto.schoolYear.trim();
    const reason = dto.reason.trim();
    const [y] = await this.db.select().from(schoolYears).where(eq(schoolYears.label, label)).limit(1);
    if (!y) throw new BadRequestException('Create this school year first, then add the student.');
    const [student] = await this.db
      .select({ id: users.id, studentId: users.studentId, fullName: users.fullName })
      .from(users)
      .where(and(eq(users.studentId, dto.studentCode.trim()), eq(users.role, 'student'), eq(users.status, 'active')))
      .limit(1);
    if (!student) throw new BadRequestException('No active student account has that ID');

    const sems: Sem[] = dto.semester === 'both' ? ['1st', '2nd'] : [dto.semester];
    const rows = await this.db
      .select()
      .from(safDues)
      .where(and(eq(safDues.schoolYear, label), eq(safDues.studentUserId, student.id), inArray(safDues.semester, sems)));
    const active = rows.filter((r) => r.status !== 'cancelled');
    if (active.length) {
      throw new ConflictException(
        `This student already has a SAF contribution for the ${active.map((r) => r.semester).join(' and ')} semester of SY ${label}`,
      );
    }

    const added: { semester: Sem; amount: number }[] = [];
    await this.db.transaction(async (tx) => {
      for (const sem of sems) {
        const amount = dto.amount ?? Number(sem === '1st' ? y.fee1st : y.fee2nd);
        if (!(amount > 0)) throw new BadRequestException('Enter the amount: no contribution is set for that semester');
        const old = rows.find((r) => r.semester === sem); // a cancelled one is brought back
        if (old) {
          await tx
            .update(safDues)
            .set({ status: 'unpaid', amount: money(amount), manual: true, note: reason, paidAt: null, settledBy: null, updatedAt: new Date() })
            .where(eq(safDues.id, old.id));
        } else {
          await tx.insert(safDues).values({ schoolYear: label, semester: sem, studentUserId: student.id, amount: money(amount), manual: true, note: reason });
        }
        added.push({ semester: sem, amount });
      }
    });

    await this.audit.log({
      actorId: actor.sub,
      action: 'saf_due_added',
      targetType: 'saf',
      targetId: label,
      details: { student: student.studentId, added, reason },
      ip,
    });
    await this.notifications.notifyUsers(
      [student.id],
      'SAF contribution added',
      `${added.map((a) => `${a.semester} semester ${fmt(a.amount)}`).join(', ')} for SY ${label}. Reason: ${reason}`,
      '/app/records',
    );
    return { added, student: student.fullName };
  }

  // A mistaken or waived contribution is cancelled with a reason. It stays on record and does not count.
  async cancelDue(id: number, reason: string, actor: Actor, ip?: string) {
    const [d] = await this.db.select().from(safDues).where(eq(safDues.id, id)).limit(1);
    if (!d) throw new NotFoundException('Contribution record not found');
    if (d.status !== 'unpaid') throw new BadRequestException('Only an unpaid contribution can be cancelled. Mark a paid one unpaid first.');
    await this.db
      .update(safDues)
      .set({ status: 'cancelled', note: reason.trim(), settledBy: actor.sub, updatedAt: new Date() })
      .where(eq(safDues.id, id));
    const [student] = await this.db.select({ code: users.studentId }).from(users).where(eq(users.id, d.studentUserId)).limit(1);
    await this.audit.log({
      actorId: actor.sub,
      action: 'saf_due_cancelled',
      targetType: 'saf',
      targetId: d.schoolYear,
      details: { student: student?.code, semester: d.semester, amount: Number(d.amount), reason: reason.trim() },
      ip,
    });
    await this.notifications.notifyUsers(
      [d.studentUserId],
      'SAF contribution cancelled',
      `Your ${d.semester} semester contribution for SY ${d.schoolYear} was cancelled. Reason: ${reason.trim()}`,
      '/app/records',
    );
    return { id, status: 'cancelled' };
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

  // The student's own contribution records, all school years and semesters.
  async myDues(actor: Actor) {
    const rows = await this.db
      .select()
      .from(safDues)
      .where(eq(safDues.studentUserId, actor.sub))
      .orderBy(desc(safDues.schoolYear), asc(safDues.semester));
    return rows.map((d) => ({
      id: d.id,
      schoolYear: d.schoolYear,
      semester: d.semester,
      amount: Number(d.amount),
      status: d.status,
      paidAt: d.paidAt,
      manual: d.manual,
      note: d.note,
    }));
  }
}
