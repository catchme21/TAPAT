import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { and, inArray, isNull, ne } from 'drizzle-orm';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { announcements, expenses, projects, safAllocations } from '../db/schema';

export interface KnowledgeDoc {
  key: string;
  title: string;
  text: string;
  hash: string;
}

type ProjectRow = typeof projects.$inferSelect;

const PESO = '\u20B1';
const peso = (n: number) => `${PESO}${n.toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const pct = (done: number, total: number) =>
  total ? `${(Math.round((done / total) * 1000) / 10).toFixed(1)}%` : 'not available (no requirements defined)';

const STATUS: Record<string, string> = {
  under_review: 'Under Review (waiting for the Dean)',
  ongoing: 'Ongoing (approved)',
  completed: 'Completed',
};

const mk = (key: string, title: string, text: string): KnowledgeDoc => ({
  key,
  title,
  text,
  hash: createHash('sha256').update(`${title}\n${text}`).digest('hex'),
});

// How-to knowledge about the system itself.
const FAQ: KnowledgeDoc[] = [
  mk(
    'faq:tcs',
    'FAQ: What is the Transparency Completeness Score (TCS)?',
    'The Transparency Completeness Score (TCS) shows how complete the required documents of CCS projects are. Formula: (Completed Requirements / Total Required Requirements) x 100. Every project has a checklist of requirements, for example the approved project proposal, itemized budget breakdown, official receipts and liquidation, attendance and photo documentation, and the Dean accomplishment sign-off. The TCS is shown per project, per semester, per school year and overall. For a semester, school year or overall score, all requirements of the non-rejected projects in that scope are pooled together, which means the scores are not averaged. If a project has no requirements, no percentage is calculated. The TCS is calculated by this formula in the system, not estimated by the AI.',
  ),
  mk(
    'faq:appeal',
    'FAQ: How does a student appeal an attendance citation?',
    'A student can appeal an unsettled attendance citation once. Go to Voice, Concerns & Appeals, choose "Attendance Penalty Excuse / Appeal", select the citation, write a title and the justification, and attach at least 1 and at most 3 images as evidence (JPG, PNG or WEBP, up to 5 MB each), for example an excuse letter or a medical certificate. The evidence is required. The CSC-CCS Officer then decides. If the excuse is accepted, the citation becomes Excused / Cleared. If it is rejected, the citation stays unsettled and the officer gives a reason. Appeals and their evidence are private: only the student, the officer and the Dean can see them.',
  ),
  mk(
    'faq:projects',
    'FAQ: How do projects, budgets and expenses work?',
    'The CSC-CCS Officer submits a project proposal with a proposed budget, and it starts as Under Review. The Dean accepts it, setting the approved budget, or rejects it with a remark. A rejected project can be edited and resubmitted by the officer, and the Dean can reopen a rejected project if the rejection was a mistake. Once a project is accepted it is Ongoing. The officer then records expenses with a description and amount. Each expense must stay within the approved budget, and total approved budgets must stay within the Student Activity Fund (SAF) allocation of the school year. The SAF allocation starts with the balance left from the previous school year, grows as students pay their SAF contribution, and is managed by the CSC-CCS Officer. Wrongly recorded expenses are voided with a reason, never silently deleted. The Dean marks a project Completed when it is done.',
  ),
  mk(
    'faq:roles',
    'FAQ: Who can do what in TAPAT?',
    'Students and instructors can view the transparency dashboard, projects, budgets, expenses, announcements and the activity ledger, and can submit suggestions and concerns. Students also see their own citations and can appeal them. The CSC-CCS Officer manages projects, budgets and expenses, issues attendance citations, decides excuse appeals, publishes announcements, manages the SAF (school years, student SAF payments and allocation adjustments), and reviews suggestions and concerns. The Dean reviews and approves or rejects project submissions, reviews suggestions and concerns, and publishes announcements. The System Administrator only manages user accounts and roles and views the security log. Nobody can register themselves: accounts are created by the System Administrator.',
  ),
  mk(
    'faq:password',
    'FAQ: Password and sign-in help',
    'Every user can change their own password from "Change password" under their name in the sidebar. If a password is forgotten, ask the System Administrator to reset it. The System Administrator gives a temporary password, which must be replaced at the next sign-in. Accounts are signed out automatically after 15 minutes of inactivity, and there is a limit on failed sign-in attempts.',
  ),
  mk(
    'faq:privacy',
    'FAQ: What can the AI assistant see?',
    'The AI assistant only uses public transparency information: projects, budgets, expenses, the TCS, the SAF, announcements and how-to help. It cannot see private records such as individual citations, appeals and their evidence, concerns, user accounts or passwords. For private matters, users should check Records & Penalties, Voice, Concerns & Appeals, or ask the officer or the Dean.',
  ),
];

@Injectable()
export class KnowledgeService {
  constructor(@Inject(DRIZZLE) private readonly db: DB) {}

  // Only public data goes in here. Citations, appeals, concerns, evidence and accounts never do.
  async buildDocuments(): Promise<KnowledgeDoc[]> {
    const docs: KnowledgeDoc[] = [...FAQ];

    const projs = await this.db.select().from(projects).where(ne(projects.status, 'rejected'));
    const ids = projs.map((p) => p.id);
    const exps = ids.length
      ? await this.db.select().from(expenses).where(and(inArray(expenses.projectId, ids), isNull(expenses.voidedAt)))
      : [];

    for (const p of projs) {
      const mine = exps.filter((e) => e.projectId === p.id);
      const spent = sum(mine.map((e) => Number(e.amount)));
      const done = p.deliverables.filter((d) => d.done);
      const missing = p.deliverables.filter((d) => !d.done);
      const approved = p.approvedBudget === null ? null : Number(p.approvedBudget);
      const lines = [
        `Project: ${p.title}`,
        `Term: ${p.semester} semester, school year ${p.schoolYear}. Status: ${STATUS[p.status] ?? p.status}.`,
        p.description ? `Description: ${p.description}` : '',
        approved === null
          ? `Proposed budget: ${peso(Number(p.proposedBudget))}. Not approved yet.`
          : `Proposed budget: ${peso(Number(p.proposedBudget))}. Approved budget: ${peso(approved)}. Disbursed (recorded expenses): ${peso(spent)}. Remaining of the approved budget: ${peso(approved - spent)}.`,
        `Project TCS: ${pct(done.length, p.deliverables.length)} (${done.length} of ${p.deliverables.length} requirements completed).`,
        `Completed requirements: ${done.length ? done.map((d) => d.label).join('; ') : 'none'}.`,
        `Missing requirements: ${missing.length ? missing.map((d) => d.label).join('; ') : 'none'}.`,
        mine.length
          ? `Recorded expenses: ${mine
              .slice(0, 25)
              .map((e) => `${e.description} on ${e.expenseDate} for ${peso(Number(e.amount))}`)
              .join('; ')}.`
          : 'No expenses recorded yet.',
      ].filter(Boolean);
      docs.push(mk(`project:${p.id}`, `Project: ${p.title}`, lines.join('\n')));
    }

    const allocs = await this.db.select().from(safAllocations);
    const years = Array.from(new Set([...allocs.map((a) => a.schoolYear), ...projs.map((p) => p.schoolYear)])).sort().reverse();
    for (const y of years) {
      const alloc = allocs.find((a) => a.schoolYear === y);
      const approvedProjs = projs.filter((p) => p.schoolYear === y && (p.status === 'ongoing' || p.status === 'completed'));
      const approvedTotal = sum(approvedProjs.map((p) => Number(p.approvedBudget ?? 0)));
      const spent = sum(exps.filter((e) => approvedProjs.some((p) => p.id === e.projectId)).map((e) => Number(e.amount)));
      const text = alloc
        ? `Approved CCS Student Activity Fund (SAF) for school year ${y}: ${peso(Number(alloc.amount))}. Approved to projects so far: ${peso(approvedTotal)}. Recorded expenses (disbursed): ${peso(spent)}. Remaining balance (SAF minus recorded expenses): ${peso(Number(alloc.amount) - spent)}. Not yet assigned to any project: ${peso(Number(alloc.amount) - approvedTotal)}.`
        : `No SAF allocation has been set for school year ${y} yet. Approved to projects: ${peso(approvedTotal)}. Recorded expenses: ${peso(spent)}.`;
      docs.push(mk(`saf:${y}`, `SAF and budget summary for school year ${y}`, text));
    }

    const scope = (rows: ProjectRow[]) => ({
      done: sum(rows.map((p) => p.deliverables.filter((d) => d.done).length)),
      total: sum(rows.map((p) => p.deliverables.length)),
    });
    const tcsLines: string[] = ['TCS = (completed requirements / total requirements) x 100, pooled over the non-rejected projects in each scope.'];
    for (const y of years) {
      for (const s of ['1st', '2nd'] as const) {
        const rows = projs.filter((p) => p.schoolYear === y && p.semester === s);
        if (rows.length) {
          const c = scope(rows);
          tcsLines.push(`${s} semester, school year ${y}: ${c.done} of ${c.total} requirements completed = ${pct(c.done, c.total)}.`);
        }
      }
      const c = scope(projs.filter((p) => p.schoolYear === y));
      tcsLines.push(`School year ${y} combined: ${c.done} of ${c.total} = ${pct(c.done, c.total)}.`);
    }
    const all = scope(projs);
    tcsLines.push(`Overall cumulative TCS, all recorded school years: ${all.done} of ${all.total} = ${pct(all.done, all.total)}.`);
    docs.push(mk('tcs:summary', 'TCS summary per semester, school year and overall', tcsLines.join('\n')));

    const anns = await this.db.select().from(announcements).where(isNull(announcements.archivedAt));
    for (const a of anns) {
      const when = a.endDate && a.endDate !== a.eventDate ? `from ${a.eventDate} to ${a.endDate}` : `on ${a.eventDate}`;
      docs.push(
        mk(
          `announcement:${a.id}`,
          `Announcement: ${a.title}`,
          `${a.kind === 'memo' ? 'Official memo' : 'Event'}: ${a.title}, ${when}.${a.body ? ` Details: ${a.body}` : ''}`,
        ),
      );
    }

    return docs;
  }
}



