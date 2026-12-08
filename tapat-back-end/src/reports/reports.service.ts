import { Inject, Injectable } from '@nestjs/common';
import { asc, eq, inArray, ne } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { expenses, projects, users } from '../db/schema';
import type { Actor } from '../projects/projects.service';

type ProjectRow = typeof projects.$inferSelect;

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const pct = (done: number, total: number) => (total ? Math.round((done / total) * 1000) / 10 : '');

@Injectable()
export class ReportsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DB,
    private readonly audit: AuditService,
  ) {}

  // Text starting with = + - @ could run as a formula in Excel, so it is neutralised.
  private cell(v: unknown): string {
    if (typeof v === 'number') return String(v);
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  }

  // The leading mark makes Excel read the file as UTF-8, so peso signs and names stay correct.
  private csv(rows: unknown[][]) {
    return '\uFEFF' + rows.map((r) => r.map((c) => this.cell(c)).join(',')).join('\r\n') + '\r\n';
  }

  async build(kind: string, schoolYear: string | undefined, actor: Actor, ip?: string) {
    const all = await this.db
      .select()
      .from(projects)
      .where(ne(projects.status, 'rejected')) // rejected projects do not count
      .orderBy(asc(projects.schoolYear), asc(projects.semester), asc(projects.id));
    const projs = all.filter((p) => !schoolYear || p.schoolYear === schoolYear);
    const ids = projs.map((p) => p.id);
    const exps = ids.length
      ? await this.db
          .select({ e: expenses, by: users.fullName })
          .from(expenses)
          .innerJoin(users, eq(expenses.recordedBy, users.id))
          .where(inArray(expenses.projectId, ids))
          .orderBy(asc(expenses.expenseDate), asc(expenses.id))
      : [];
    const spentOf = (id: number) => sum(exps.filter((x) => x.e.projectId === id && !x.e.voidedAt).map((x) => Number(x.e.amount)));

    let rows: unknown[][];
    if (kind === 'projects') {
      rows = [['School year', 'Semester', 'Project', 'Status', 'Proposed budget (PHP)', 'Approved budget (PHP)', 'Disbursed (PHP)', 'Remaining (PHP)', 'Requirements done', 'Requirements total', 'TCS (%)']];
      for (const p of projs) {
        const done = p.deliverables.filter((d) => d.done).length;
        const spent = spentOf(p.id);
        const approved = p.approvedBudget === null ? null : Number(p.approvedBudget);
        rows.push([p.schoolYear, p.semester, p.title, p.status, Number(p.proposedBudget), approved ?? '', spent, approved === null ? '' : approved - spent, done, p.deliverables.length, pct(done, p.deliverables.length)]);
      }
      rows.push([
        'TOTAL', '', '', '',
        sum(projs.map((p) => Number(p.proposedBudget))),
        sum(projs.map((p) => Number(p.approvedBudget ?? 0))),
        sum(projs.map((p) => spentOf(p.id))),
        '', '', '', '',
      ]);
    } else if (kind === 'expenses') {
      rows = [['Project', 'School year', 'Date', 'Description', 'Amount (PHP)', 'Status', 'Void reason', 'Recorded by']];
      for (const { e, by } of exps) {
        const p = projs.find((x) => x.id === e.projectId);
        rows.push([p?.title ?? '', p?.schoolYear ?? '', e.expenseDate, e.description, Number(e.amount), e.voidedAt ? 'Voided' : 'Valid', e.voidReason ?? '', by]);
      }
      rows.push(['TOTAL (valid expenses)', '', '', '', sum(exps.filter((x) => !x.e.voidedAt).map((x) => Number(x.e.amount))), '', '', '']);
    } else {
      const scope = (list: ProjectRow[]) => ({
        done: sum(list.map((p) => p.deliverables.filter((d) => d.done).length)),
        total: sum(list.map((p) => p.deliverables.length)),
      });
      rows = [['Scope', 'Completed requirements', 'Total requirements', 'TCS (%)']];
      const years = Array.from(new Set(projs.map((p) => p.schoolYear))).sort().reverse();
      for (const y of years) {
        for (const s of ['1st', '2nd'] as const) {
          const list = projs.filter((p) => p.schoolYear === y && p.semester === s);
          if (list.length) {
            const c = scope(list);
            rows.push([`${s} semester, SY ${y}`, c.done, c.total, pct(c.done, c.total)]);
          }
        }
        const c = scope(projs.filter((p) => p.schoolYear === y));
        rows.push([`School year ${y} combined`, c.done, c.total, pct(c.done, c.total)]);
      }
      const c = scope(projs);
      rows.push(['Overall cumulative', c.done, c.total, pct(c.done, c.total)]);
      rows.push(['Formula', '(completed requirements / total requirements) x 100, pooled over non-rejected projects', '', '']);
    }

    await this.audit.log({
      actorId: actor.sub,
      action: 'report_downloaded',
      targetType: 'report',
      targetId: kind,
      details: { schoolYear: schoolYear ?? 'all' },
      ip,
    });
    return { filename: `tapat-${kind}-${schoolYear ?? 'all-years'}.csv`, csv: this.csv(rows) };
  }
}
