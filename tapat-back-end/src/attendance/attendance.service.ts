import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { AuditService } from '../audit/audit.service';
import { FileStoreService } from '../files/file-store.service';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { attendanceRecords, attendanceSheets, projects, users } from '../db/schema';
import type { Actor } from '../projects/projects.service';
import type { AttendanceDto } from './dto/attendance.dto';

export interface UploadedSheet {
  originalname: string;
  buffer: Buffer;
  size: number;
}

const DIR = process.env.ATTENDANCE_DIR ?? join(process.cwd(), 'uploads', 'attendance');

// The real file contents decide what a file is, never its name.
function detectFile(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.length > 12 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (buf.length > 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (buf.length > 8 && buf.subarray(0, 5).toString('ascii') === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  return null;
}

const isAttendanceReq = (d: { label: string; signoff: boolean }) => !d.signoff && /attendance/i.test(d.label);

@Injectable()
export class AttendanceService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DB,
    private readonly audit: AuditService,
    private readonly files: FileStoreService,
  ) {}

  // Attendance is a list of the students who attended. Nobody is cited here:
  // the officer cites absent students separately with Issue Citation.
  async upload(dto: AttendanceDto, file: UploadedSheet | undefined, actor: Actor, ip?: string) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(dto.studentCodes);
    } catch {
      throw new BadRequestException('The attendee list is not valid');
    }
    if (!Array.isArray(parsed) || !parsed.every((c) => typeof c === 'string' && c.length > 0 && c.length <= 50)) {
      throw new BadRequestException('The attendee list is not valid');
    }
    const codes = Array.from(new Set((parsed as string[]).map((c) => c.trim()).filter(Boolean)));
    if (codes.length === 0) throw new BadRequestException('Select at least one student who attended');
    if (codes.length > 2000) throw new BadRequestException('Too many students in one list');

    const [project] = await this.db.select().from(projects).where(eq(projects.id, dto.projectId)).limit(1);
    if (!project) throw new NotFoundException('Project not found');
    if (project.status !== 'ongoing' && project.status !== 'completed') {
      throw new BadRequestException('Attendance can only be recorded for approved projects');
    }

    const studs = await this.db
      .select({ id: users.id, studentId: users.studentId })
      .from(users)
      .where(and(eq(users.role, 'student'), inArray(users.studentId, codes)));
    const found = new Set(studs.map((s) => s.studentId));
    const unknown = codes.filter((c) => !found.has(c));
    if (unknown.length) throw new BadRequestException(`No student account has the ID: ${unknown.slice(0, 5).join(', ')}`);

    let kind: { mime: string; ext: string } | null = null;
    if (file) {
      kind = detectFile(file.buffer);
      if (!kind) throw new BadRequestException('The attendance sheet must be a JPG, PNG, WEBP or PDF file');
    }
    let path: string | null = null;
    let storedName = '';
    if (file && kind) {
      storedName = `${randomUUID()}.${kind.ext}`;
      path = join(DIR, storedName);
      await mkdir(DIR, { recursive: true });
      await writeFile(path, file.buffer, { flag: 'wx' });
      await this.files.save(storedName, file.buffer);
    }

    try {
      const result = await this.db.transaction(async (tx) => {
        const inserted = await tx
          .insert(attendanceRecords)
          .values(studs.map((s) => ({ projectId: project.id, studentUserId: s.id, eventDate: dto.eventDate, recordedBy: actor.sub })))
          .onConflictDoNothing()
          .returning({ id: attendanceRecords.id });

        if (file && kind) {
          await tx.insert(attendanceSheets).values({
            projectId: project.id,
            storedName,
            originalName: file.originalname.slice(0, 200),
            mimeType: kind.mime,
            sizeBytes: file.size,
            uploadedBy: actor.sub,
          });
        }

        // The attendance requirement on the project's checklist is ticked, which updates the TCS.
        const hasReq = project.deliverables.some(isAttendanceReq);
        const updated = project.deliverables.map((d) => (isAttendanceReq(d) ? { ...d, done: true } : d));
        const changed = updated.some((d, i) => d.done !== project.deliverables[i].done);
        if (changed) await tx.update(projects).set({ deliverables: updated, updatedAt: new Date() }).where(eq(projects.id, project.id));

        return {
          recorded: inserted.length,
          alreadyRecorded: studs.length - inserted.length,
          requirement: !hasReq ? 'none' : changed ? 'updated' : 'already done',
        };
      });

      await this.audit.log({
        actorId: actor.sub,
        action: 'attendance_recorded',
        targetType: 'project',
        targetId: String(project.id),
        details: { eventDate: dto.eventDate, attendees: result.recorded, sheet: !!file, requirement: result.requirement },
        ip,
      });
      return result;
    } catch (e) {
      if (path) {
        await unlink(path).catch(() => undefined);
        await this.files.remove([storedName]);
      }
      throw e;
    }
  }

  async summary(projectId?: number) {
    if (!projectId) return { sessions: [], sheets: [] };
    const sessions = await this.db
      .select({ eventDate: attendanceRecords.eventDate, n: count() })
      .from(attendanceRecords)
      .where(eq(attendanceRecords.projectId, projectId))
      .groupBy(attendanceRecords.eventDate)
      .orderBy(desc(attendanceRecords.eventDate));
    const rows = await this.db
      .select({ s: attendanceSheets, by: users.fullName })
      .from(attendanceSheets)
      .innerJoin(users, eq(attendanceSheets.uploadedBy, users.id))
      .where(eq(attendanceSheets.projectId, projectId))
      .orderBy(desc(attendanceSheets.createdAt));
    return {
      sessions: sessions.map((s) => ({ eventDate: s.eventDate, count: Number(s.n) })),
      sheets: rows.map((r) => ({
        id: r.s.id,
        projectId: r.s.projectId,
        originalName: r.s.originalName,
        mimeType: r.s.mimeType,
        uploadedByName: r.by,
        createdAt: r.s.createdAt,
      })),
    };
  }

  // Student IDs marked present for one event on one date. Issue Citation uses it to hide them.
  async present(projectId: number, eventDate: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) throw new BadRequestException('Invalid date');
    const rows = await this.db
      .select({ code: users.studentId })
      .from(attendanceRecords)
      .innerJoin(users, eq(attendanceRecords.studentUserId, users.id))
      .where(and(eq(attendanceRecords.projectId, projectId), eq(attendanceRecords.eventDate, eventDate)));
    return rows.map((r) => r.code);
  }

  async getFile(id: number) {
    const [s] = await this.db.select().from(attendanceSheets).where(eq(attendanceSheets.id, id)).limit(1);
    if (!s) throw new NotFoundException('File not found');
    const p = join(DIR, s.storedName);
    await this.files.restore(p, s.storedName);
    return { path: p, mimeType: s.mimeType };
  }
}





