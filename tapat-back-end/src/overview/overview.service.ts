import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { auditLogs, expenses, projects, users } from '../db/schema';
import { currentSchoolYear, ProjectsService, type Actor } from '../projects/projects.service';

type ProjectRow = typeof projects.$inferSelect;

const PESO = '\u20B1';
const peso = (n: number) => `${PESO}${n.toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

const ROLE_SHORT: Record<string, string> = {
  officer: 'Officer',
  admin_dean: 'Dean',
  system_admin: 'System Admin',
  student: 'Student',
  instructor: 'Instructor',
};

// Business events only. No logins, IP addresses or security details.
const OVERVIEW_ACTIONS = [
  'project_submitted',
  'project_accepted',
  'project_rejected',
  'project_completed',
  'expense_recorded',
  'expense_voided',
  'saf_allocation_set',
];

const LEDGER_GROUPS: Record<string, string[]> = {
  projects: ['project_submitted', 'project_accepted', 'project_rejected', 'project_reopened', 'project_completed'],
  expenses: ['expense_recorded', 'expense_voided'],
  requirements: ['deliverables_updated'],
  saf: ['saf_allocation_set', 'saf_allocation_adjusted', 'saf_payment_recorded', 'saf_payment_reversed', 'school_year_created'],
};
const LEDGER_ALL = Object.values(LEDGER_GROUPS).flat();

export function currentSemester(d = new Date()): '1st' | '2nd' {
  return d.getMonth() >= 5 ? '1st' : '2nd';
}

// TCS = (completed requirements / total requirements) x 100, pooled across the projects in the scope.
function scope(label: string, rows: ProjectRow[]) {
  const total = sum(rows.map((p) => p.deliverables.length));
  const done = sum(rows.map((p) => p.deliverables.filter((d) => d.done).length));
  return { label, done, total, percent: total ? Math.round((done / total) * 1000) / 10 : null };
}

@Injectable()
export class OverviewService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DB,
    private readonly projectsSvc: ProjectsService,
  ) {}

  async get(actor: Actor, schoolYear?: string, semester?: string) {
    const sy = schoolYear && /^\d{4}-\d{4}$/.test(schoolYear) ? schoolYear : currentSchoolYear();
    const sem: '1st' | '2nd' = semester === '1st' || semester === '2nd' ? semester : currentSemester();

    const all = await this.db.select().from(projects);
    const counted = all.filter((p) => p.status !== 'rejected'); // rejected projects do not count
    const inSy = counted.filter((p) => p.schoolYear === sy);
    const inSem = inSy.filter((p) => p.semester === sem);

    const years = Array.from(new Set([sy, ...counted.map((p) => p.schoolYear)])).sort().reverse();
    const breakdown: ReturnType<typeof scope>[] = [];
    for (const y of years) {
      if (y === sy) {
        for (const s of ['1st', '2nd'] as const) {
          const rows = counted.filter((p) => p.schoolYear === y && p.semester === s);
          if (rows.length) breakdown.push(scope(`${s} Semester (SY ${y})`, rows));
        }
        breakdown.push(scope(`School Year ${y} Combined`, counted.filter((p) => p.schoolYear === y)));
      } else {
        breakdown.push(scope(`School Year ${y} (Archived)`, counted.filter((p) => p.schoolYear === y)));
      }
    }
    breakdown.push(scope('Overall Cumulative TCS', counted));

    const missing = inSy
      .map((p) => ({
        projectId: p.id,
        title: p.title,
        status: p.status,
        items: p.deliverables.filter((d) => !d.done).map((d) => d.label),
      }))
      .filter((m) => m.items.length > 0);

    const recent = await this.activity(OVERVIEW_ACTIONS, 10, 0);

    return {
      schoolYear: sy,
      semester: sem,
      saf: await this.projectsSvc.saf(sy),
      tcs: {
        semester: scope(`Per Semester (${sem} Sem)`, inSem),
        schoolYear: scope(`SY ${sy} Combined`, inSy),
        overall: scope('Overall Cumulative TCS', counted),
        breakdown,
        missing,
      },
      projects: (await this.projectsSvc.list(actor)).filter((p) => p.status !== 'rejected'),
      activity: recent.items,
    };
  }

  async ledger(type = 'all', limit = 20, offset = 0) {
    const actions = type !== 'all' && LEDGER_GROUPS[type] ? LEDGER_GROUPS[type] : LEDGER_ALL;
    return this.activity(actions, Math.min(Math.max(limit, 1), 100), Math.max(offset, 0));
  }

  private async activity(actions: string[], limit: number, offset: number) {
    const rows = await this.db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        targetId: auditLogs.targetId,
        details: auditLogs.details,
        createdAt: auditLogs.createdAt,
        actorName: users.fullName,
        actorRole: users.role,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.actorId, users.id))
      .where(and(inArray(auditLogs.action, actions), eq(auditLogs.success, true)))
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(limit + 1)
      .offset(offset);
    const hasMore = rows.length > limit;
    const logs = rows.slice(0, limit);

    const projectIds = new Set<number>();
    const expenseIds = new Set<number>();
    for (const l of logs) {
      const d = (l.details ?? {}) as Record<string, unknown>;
      if (l.action.startsWith('project_') || l.action === 'deliverables_updated') projectIds.add(Number(l.targetId));
      if (l.action.startsWith('expense_')) {
        expenseIds.add(Number(l.targetId));
        if (d.projectId) projectIds.add(Number(d.projectId));
      }
    }
    const projs = projectIds.size
      ? await this.db.select().from(projects).where(inArray(projects.id, Array.from(projectIds)))
      : [];
    const exps = expenseIds.size
      ? await this.db.select().from(expenses).where(inArray(expenses.id, Array.from(expenseIds)))
      : [];
    const titleOf = (id: number) => projs.find((p) => p.id === id)?.title ?? 'a project';

    const items = logs.map((l) => {
      const d = (l.details ?? {}) as Record<string, any>;
      const e = exps.find((x) => x.id === Number(l.targetId));
      const by = l.actorName ? `${l.actorName} (${ROLE_SHORT[l.actorRole ?? ''] ?? l.actorRole})` : 'System';
      let label = l.action.replace(/_/g, ' ').toUpperCase();
      let text = '';
      switch (l.action) {
        case 'project_submitted':
          label = 'SUBMITTED PROJECT';
          text = `${titleOf(Number(l.targetId))} (proposed ${peso(Number(d.proposedBudget ?? 0))})`;
          break;
        case 'project_accepted':
          label = 'APPROVED BUDGET';
          text = `Approved ${peso(Number(d.approvedBudget ?? 0))} allocation for ${titleOf(Number(l.targetId))}`;
          break;
        case 'project_rejected':
          label = 'PROJECT REJECTED';
          text = titleOf(Number(l.targetId));
          break;
        case 'project_reopened':
          label = 'PROJECT REOPENED';
          text = `${titleOf(Number(l.targetId))} was sent back to review`;
          break;
        case 'project_completed':
          label = 'PROJECT COMPLETED';
          text = titleOf(Number(l.targetId));
          break;
        case 'expense_recorded':
          label = 'RECORDED EXPENSE';
          text = `${peso(Number(d.amount ?? e?.amount ?? 0))} for ${e?.description ?? 'an expense'}`;
          break;
        case 'expense_voided':
          label = 'EXPENSE VOIDED';
          text = `${e?.description ?? 'An expense'} (${d.reason ?? 'no reason given'})`;
          break;
        case 'saf_allocation_adjusted':
          label = 'SAF ADJUSTED';
          text = `SY ${l.targetId} allocation changed from ${peso(Number(d.from ?? 0))} to ${peso(Number(d.to ?? 0))}: ${d.reason ?? ''}`;
          break;
        case 'saf_payment_recorded':
          label = 'SAF PAYMENT';
          text = `A student SAF contribution of ${peso(Number(d.amount ?? 0))} was recorded for SY ${l.targetId}`;
          break;
        case 'saf_payment_reversed':
          label = 'SAF PAYMENT REVERSED';
          text = `A student SAF contribution of ${peso(Number(d.amount ?? 0))} was marked unpaid for SY ${l.targetId}`;
          break;
        case 'school_year_created':
          label = 'SCHOOL YEAR OPENED';
          text = `SY ${l.targetId} was opened with SAF contributions of ${peso(Number(d.fee1st ?? d.fee ?? 0))} (1st semester) and ${peso(Number(d.fee2nd ?? d.fee ?? 0))} (2nd semester) per student`;
          break;
        case 'saf_allocation_set':
          label = 'SAF ALLOCATION';
          text = `${peso(Number(d.amount ?? 0))} for SY ${l.targetId}`;
          break;
        case 'deliverables_updated': {
          label = 'REQUIREMENTS UPDATED';
          const parts: string[] = [`${titleOf(Number(l.targetId))}: ${d.done ?? 0}/${d.total ?? 0} requirements completed`];
          if (Array.isArray(d.added) && d.added.length) parts.push(`added: ${d.added.join(', ')}`);
          if (Array.isArray(d.removed) && d.removed.length) parts.push(`removed: ${d.removed.join(', ')}`);
          if (Array.isArray(d.renamed) && d.renamed.length) {
            parts.push(`renamed: ${d.renamed.map((r: { from: string; to: string }) => `${r.from} -> ${r.to}`).join(', ')}`);
          }
          text = parts.join(' | ');
          break;
        }
      }
      return { id: l.id, label, text, by, at: l.createdAt };
    });

    return { items, hasMore };
  }
}




