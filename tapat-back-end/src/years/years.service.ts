import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { eq, inArray } from 'drizzle-orm';
import { unlink } from 'fs/promises';
import { join } from 'path';
import { AuditService } from '../audit/audit.service';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import {
  aiChunks,
  attendanceRecords,
  attendanceSheets,
  expenses,
  penalties,
  projects,
  safAdjustments,
  safAllocations,
  safDues,
  schoolYears,
  submissionFiles,
  submissions,
} from '../db/schema';
import { FileStoreService } from '../files/file-store.service';
import type { Actor } from '../projects/projects.service';
import { SafService } from '../saf/saf.service';
import { UsersService } from '../users/users.service';

const EVIDENCE_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads', 'evidence');
const ATTENDANCE_DIR = process.env.ATTENDANCE_DIR ?? join(process.cwd(), 'uploads', 'attendance');
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

@Injectable()
export class YearsAdminService {
  private readonly logger = new Logger(YearsAdminService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: DB,
    private readonly audit: AuditService,
    private readonly users: UsersService,
    private readonly files: FileStoreService,
    private readonly saf: SafService,
  ) {}

  // Everything that belongs to one school year, and how much of it there is.
  private async gather(label: string) {
    const projs = await this.db.select({ id: projects.id }).from(projects).where(eq(projects.schoolYear, label));
    const pids = projs.map((p) => p.id);
    const exps = pids.length ? await this.db.select({ id: expenses.id }).from(expenses).where(inArray(expenses.projectId, pids)) : [];
    const recs = pids.length ? await this.db.select({ id: attendanceRecords.id }).from(attendanceRecords).where(inArray(attendanceRecords.projectId, pids)) : [];
    const sheets = pids.length
      ? await this.db.select({ id: attendanceSheets.id, name: attendanceSheets.storedName }).from(attendanceSheets).where(inArray(attendanceSheets.projectId, pids))
      : [];
    const pens = pids.length ? await this.db.select({ id: penalties.id }).from(penalties).where(inArray(penalties.projectId, pids)) : [];
    const penIds = pens.map((p) => p.id);
    const subs = penIds.length ? await this.db.select({ id: submissions.id }).from(submissions).where(inArray(submissions.penaltyId, penIds)) : [];
    const subIds = subs.map((s) => s.id);
    const evidence = subIds.length
      ? await this.db.select({ id: submissionFiles.id, name: submissionFiles.storedName }).from(submissionFiles).where(inArray(submissionFiles.submissionId, subIds))
      : [];
    const dues = await this.db.select({ status: safDues.status, amount: safDues.amount }).from(safDues).where(eq(safDues.schoolYear, label));
    const adjs = await this.db.select({ id: safAdjustments.id }).from(safAdjustments).where(eq(safAdjustments.schoolYear, label));
    const [sy] = await this.db.select({ id: schoolYears.id }).from(schoolYears).where(eq(schoolYears.label, label)).limit(1);
    const [alloc] = await this.db.select({ id: safAllocations.id }).from(safAllocations).where(eq(safAllocations.schoolYear, label)).limit(1);

    const paid = dues.filter((d) => d.status === 'paid');
    return {
      pids,
      penIds,
      subIds,
      sheetNames: sheets.map((s) => s.name),
      evidenceNames: evidence.map((e) => e.name),
      counts: {
        schoolYear: label,
        managed: !!sy || !!alloc,
        projects: pids.length,
        expenses: exps.length,
        attendanceRecords: recs.length,
        attendanceSheets: sheets.length,
        penalties: pens.length,
        appeals: subs.length,
        evidenceFiles: evidence.length,
        dues: dues.length,
        paidDues: paid.length,
        collected: sum(paid.map((d) => Number(d.amount))),
        adjustments: adjs.length,
      },
    };
  }

  private async labels() {
    const [a, b, c, d, e] = await Promise.all([
      this.db.select({ l: schoolYears.label }).from(schoolYears),
      this.db.select({ l: safAllocations.schoolYear }).from(safAllocations),
      this.db.select({ l: safAdjustments.schoolYear }).from(safAdjustments),
      this.db.select({ l: safDues.schoolYear }).from(safDues),
      this.db.select({ l: projects.schoolYear }).from(projects),
    ]);
    return Array.from(new Set([...a, ...b, ...c, ...d, ...e].map((r) => r.l))).sort().reverse();
  }

  async list() {
    const out = [];
    for (const l of await this.labels()) out.push((await this.gather(l)).counts);
    return out;
  }

  async deleteYear(label: string, password: string, confirm: string, actor: Actor, ip?: string) {
    if (!/^\d{4}-\d{4}$/.test(label)) throw new BadRequestException('Invalid school year');
    if (confirm.trim() !== label) throw new BadRequestException('The school year you typed does not match');

    // The administrator's own password is checked here, not only in the browser.
    const admin = await this.users.findById(actor.sub);
    if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
      await this.audit.log({
        actorId: actor.sub,
        action: 'school_year_delete_failed',
        success: false,
        targetType: 'school_year',
        targetId: label,
        details: { reason: 'wrong password' },
        ip,
      });
      throw new ForbiddenException('Incorrect password');
    }

    const g = await this.gather(label);
    const empty = Object.entries(g.counts).every(([k, v]) => k === 'schoolYear' || k === 'managed' || v === 0);
    if (empty && !g.counts.managed) throw new NotFoundException('School year not found');

    await this.db.transaction(async (tx) => {
      if (g.subIds.length) {
        await tx.delete(submissionFiles).where(inArray(submissionFiles.submissionId, g.subIds));
        await tx.delete(submissions).where(inArray(submissions.id, g.subIds));
      }
      if (g.penIds.length) await tx.delete(penalties).where(inArray(penalties.id, g.penIds));
      if (g.pids.length) {
        await tx.delete(attendanceRecords).where(inArray(attendanceRecords.projectId, g.pids));
        await tx.delete(attendanceSheets).where(inArray(attendanceSheets.projectId, g.pids));
        await tx.delete(expenses).where(inArray(expenses.projectId, g.pids));
        await tx.delete(projects).where(inArray(projects.id, g.pids));
        await tx.delete(aiChunks).where(inArray(aiChunks.sourceKey, g.pids.map((id) => `project:${id}`)));
      }
      await tx.delete(aiChunks).where(eq(aiChunks.sourceKey, `saf:${label}`));
      await tx.delete(safDues).where(eq(safDues.schoolYear, label));
      await tx.delete(safAdjustments).where(eq(safAdjustments.schoolYear, label));
      await tx.delete(safAllocations).where(eq(safAllocations.schoolYear, label));
      await tx.delete(schoolYears).where(eq(schoolYears.label, label));
    });

    // The uploaded files go after the records, and a leftover file is only logged, never fatal.
    for (const name of g.evidenceNames) await unlink(join(EVIDENCE_DIR, name)).catch(() => undefined);
    for (const name of g.sheetNames) await unlink(join(ATTENDANCE_DIR, name)).catch(() => undefined);
    await this.files.remove([...g.evidenceNames, ...g.sheetNames]).catch((e) => this.logger.warn(`Could not clear stored files: ${(e as Error).message}`));

    await this.audit.log({
      actorId: actor.sub,
      action: 'school_year_deleted',
      targetType: 'school_year',
      targetId: label,
      details: { ...g.counts },
      ip,
    });
    await this.saf.refresh(); // the balance carried into the following school year is recalculated
    return g.counts;
  }
}
