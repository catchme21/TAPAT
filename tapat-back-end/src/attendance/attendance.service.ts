import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { AuditService } from '../audit/audit.service';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { attendanceSheets, penalties, projects, users } from '../db/schema';
import { NotificationsService } from '../notifications/notifications.service';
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
    private readonly notifications: NotificationsService,
  ) {}

  async upload(dto: AttendanceDto, file: UploadedSheet | undefined, actor: Actor, ip?: string) {
    if (!file) throw new BadRequestException('Attach the attendance sheet');
    const kind = detectFile(file.buffer);
    if (!kind) throw new BadRequestException('The attendance sheet must be a JPG, PNG, WEBP or PDF file');

    const [project] = await this.db.select().from(projects).where(eq(projects.id, dto.projectId)).limit(1);
    if (!project) throw new NotFoundException('Project not found');
    if (project.status !== 'ongoing' && project.status !== 'completed') {
      throw new BadRequestException('Attendance can only be uploaded for approved projects');
    }

    let student: { id: number; studentId: string } | undefined;
    if (dto.studentCode?.trim()) {
      if (!dto.sanction?.trim()) throw new BadRequestException('Enter the sanction for the absent student');
      const [s] = await this.db
        .select({ id: users.id, studentId: users.studentId })
        .from(users)
        .where(and(eq(users.studentId, dto.studentCode.trim()), eq(users.role, 'student')))
        .limit(1);
      if (!s) throw new BadRequestException('No student account has that ID');
      student = s;
    }

    const storedName = `${randomUUID()}.${kind.ext}`;
    const path = join(DIR, storedName);
    await mkdir(DIR, { recursive: true });
    await writeFile(path, file.buffer, { flag: 'wx' });

    try {
      const result = await this.db.transaction(async (tx) => {
        const [sheet] = await tx
          .insert(attendanceSheets)
          .values({ projectId: project.id, storedName, originalName: file.originalname.slice(0, 200), mimeType: kind.mime, sizeBytes: file.size, uploadedBy: actor.sub })
          .returning({ id: attendanceSheets.id });

        let penaltyId: number | null = null;
        if (student) {
          const [pen] = await tx
            .insert(penalties)
            .values({
              studentUserId: student.id,
              projectId: project.id,
              eventName: project.title,
              eventDate: dto.eventDate ?? new Date().toISOString().slice(0, 10),
              sanction: dto.sanction!.trim(),
              issuedBy: actor.sub,
            })
            .returning({ id: penalties.id });
          penaltyId = pen.id;
        }

        // The attendance requirement on the project's checklist is ticked, which updates the TCS.
        const hasReq = project.deliverables.some(isAttendanceReq);
        const updated = project.deliverables.map((d) => (isAttendanceReq(d) ? { ...d, done: true } : d));
        const changed = updated.some((d, i) => d.done !== project.deliverables[i].done);
        if (changed) await tx.update(projects).set({ deliverables: updated, updatedAt: new Date() }).where(eq(projects.id, project.id));

        return { sheetId: sheet.id, penaltyId, requirement: !hasReq ? 'none' : changed ? 'updated' : 'already done' };
      });

      await this.audit.log({
        actorId: actor.sub,
        action: 'attendance_uploaded',
        targetType: 'project',
        targetId: String(project.id),
        details: { cited: !!student, requirement: result.requirement },
        ip,
      });
      if (student) {
        await this.notifications.notifyUsers([student.id], 'New attendance citation', `You were marked absent at ${project.title}. You may appeal it.`, '/app/records');
      }
      return result;
    } catch (e) {
      await unlink(path).catch(() => undefined);
      throw e;
    }
  }

  async list(projectId?: number) {
    const rows = await this.db
      .select({ s: attendanceSheets, by: users.fullName, title: projects.title })
      .from(attendanceSheets)
      .innerJoin(users, eq(attendanceSheets.uploadedBy, users.id))
      .innerJoin(projects, eq(attendanceSheets.projectId, projects.id))
      .where(projectId ? eq(attendanceSheets.projectId, projectId) : undefined)
      .orderBy(desc(attendanceSheets.createdAt));
    return rows.map((r) => ({
      id: r.s.id,
      projectId: r.s.projectId,
      projectTitle: r.title,
      originalName: r.s.originalName,
      mimeType: r.s.mimeType,
      sizeBytes: r.s.sizeBytes,
      uploadedByName: r.by,
      createdAt: r.s.createdAt,
    }));
  }

  async getFile(id: number) {
    const [s] = await this.db.select().from(attendanceSheets).where(eq(attendanceSheets.id, id)).limit(1);
    if (!s) throw new NotFoundException('File not found');
    return { path: join(DIR, s.storedName), mimeType: s.mimeType };
  }
}
