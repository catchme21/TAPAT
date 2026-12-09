import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, or, sql } from 'drizzle-orm';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { announcements, attendanceRecords, attendanceSheets, auditLogs, expenses, penalties, projects, safAdjustments, safAllocations, safDues, schoolYears, submissions, users } from '../db/schema';
import { CREATABLE_ROLES, CreateUserDto } from './dto/create-user.dto';

function generateTemporaryPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(12);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('') + '#7';
}

@Injectable()
export class UsersService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DB,
    private readonly audit: AuditService,
  ) {}

  async findByIdentifier(identifier: string) {
    const where = identifier.includes('@')
      ? eq(users.email, identifier.trim().toLowerCase())
      : eq(users.studentId, identifier.trim());
    const [user] = await this.db.select().from(users).where(where).limit(1);
    return user;
  }

  async findById(id: number) {
    const [user] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return user;
  }

  async findAll() {
    return this.db
      .select({
        id: users.id,
        studentId: users.studentId,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        status: users.status,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(users.createdAt);
  }

  async create(dto: CreateUserDto, actorId: number, ip?: string) {
    // Second line of defense: only these roles are created here.
    if (!CREATABLE_ROLES.includes(dto.role)) {
      throw new BadRequestException('Only student, instructor, officer and Dean accounts can be created');
    }
    const passwordHash = await bcrypt.hash(dto.password, 12);
    try {
      const [created] = await this.db
        .insert(users)
        .values({
          studentId: dto.studentId.trim(),
          fullName: dto.fullName.trim(),
          email: dto.email.trim().toLowerCase(),
          role: dto.role,
          passwordHash,
          mustChangePassword: true, // the admin knows the first password, so it must be replaced
        })
        .returning({
          id: users.id,
          studentId: users.studentId,
          fullName: users.fullName,
          email: users.email,
          role: users.role,
          status: users.status,
          createdAt: users.createdAt,
        });
      await this.audit.log({
        actorId,
        action: 'user_created',
        targetType: 'user',
        targetId: String(created.id),
        details: { role: created.role },
        ip,
      });
      return created;
    } catch (e: any) {
      const code = e?.code ?? e?.cause?.code;
      if (code === '23505') {
        await this.audit.log({
          actorId,
          action: 'user_create_failed',
          success: false,
          details: { reason: 'duplicate student ID or email' },
          ip,
        });
        throw new ConflictException('Student ID or email already exists');
      }
      throw e;
    }
  }

  async setStatus(id: number, status: 'active' | 'inactive', actorId: number, ip?: string) {
    const target = await this.findById(id);
    if (!target) throw new NotFoundException('User not found');
    if (!(CREATABLE_ROLES as readonly string[]).includes(target.role)) {
      throw new ForbiddenException('Only student, instructor, officer and Dean accounts can be changed here');
    }
    await this.db.update(users).set({ status }).where(eq(users.id, id));
    await this.audit.log({
      actorId,
      action: 'user_status_changed',
      targetType: 'user',
      targetId: String(id),
      details: { status },
      ip,
    });
    return { id, status };
  }

  async adminResetPassword(id: number, actorId: number, ip?: string) {
    const target = await this.findById(id);
    if (!target) throw new NotFoundException('User not found');
    if (!(CREATABLE_ROLES as readonly string[]).includes(target.role)) {
      throw new ForbiddenException('Only student, instructor, officer and Dean passwords can be reset here');
    }
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, 12);
    await this.db
      .update(users)
      .set({ passwordHash, passwordChangedAt: new Date(), mustChangePassword: true })
      .where(eq(users.id, id));
    await this.audit.log({
      actorId,
      action: 'password_reset_by_admin',
      targetType: 'user',
      targetId: String(id),
      ip,
    });
    return { temporaryPassword };
  }

  async deleteUser(id: number, password: string, actor: { sub: number }, ip?: string) {
    // The System Administrator's own password is checked here, not only in the browser.
    const admin = await this.findById(actor.sub);
    if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
      await this.audit.log({
        actorId: actor.sub,
        action: 'user_delete_failed',
        success: false,
        targetType: 'user',
        targetId: String(id),
        details: { reason: 'wrong password' },
        ip,
      });
      throw new ForbiddenException('Incorrect password');
    }
    if (id === actor.sub) throw new BadRequestException('You cannot delete your own account');

    const target = await this.findById(id);
    if (!target) throw new NotFoundException('User not found');
    if (!(CREATABLE_ROLES as readonly string[]).includes(target.role)) {
      throw new ForbiddenException('System Administrator accounts cannot be deleted here');
    }

    // Budget history must keep its owner, so accounts that appear in it are deactivated, not deleted.
    const [usedProject] = await this.db
      .select({ id: projects.id })
      .from(projects)
      .where(or(eq(projects.createdBy, id), eq(projects.reviewedBy, id)))
      .limit(1);
    const [usedExpense] = await this.db.select({ id: expenses.id }).from(expenses).where(eq(expenses.recordedBy, id)).limit(1);
    const [usedSaf] = await this.db.select({ id: safAllocations.id }).from(safAllocations).where(eq(safAllocations.updatedBy, id)).limit(1);
    const [usedPenalty] = await this.db.select({ id: penalties.id }).from(penalties).where(or(eq(penalties.studentUserId, id), eq(penalties.issuedBy, id))).limit(1);
    const [usedSubmission] = await this.db.select({ id: submissions.id }).from(submissions).where(or(eq(submissions.submittedBy, id), eq(submissions.reviewedBy, id))).limit(1);
    const [usedAnnouncement] = await this.db.select({ id: announcements.id }).from(announcements).where(eq(announcements.publishedBy, id)).limit(1);
    const [usedSheet] = await this.db.select({ id: attendanceSheets.id }).from(attendanceSheets).where(eq(attendanceSheets.uploadedBy, id)).limit(1);
    const [usedDue] = await this.db.select({ id: safDues.id }).from(safDues).where(or(and(eq(safDues.studentUserId, id), eq(safDues.status, 'paid')), eq(safDues.settledBy, id))).limit(1);
    const [usedAdj] = await this.db.select({ id: safAdjustments.id }).from(safAdjustments).where(eq(safAdjustments.recordedBy, id)).limit(1);
    const [usedYear] = await this.db.select({ id: schoolYears.id }).from(schoolYears).where(eq(schoolYears.createdBy, id)).limit(1);
    const [usedAttendance] = await this.db.select({ id: attendanceRecords.id }).from(attendanceRecords).where(or(eq(attendanceRecords.studentUserId, id), eq(attendanceRecords.recordedBy, id))).limit(1);
    if (usedProject || usedExpense || usedSaf || usedPenalty || usedSubmission || usedAnnouncement || usedSheet || usedDue || usedAdj || usedYear || usedAttendance) {
      throw new ConflictException('This account has project or budget records, so it cannot be deleted. Deactivate it instead.');
    }

    const label = `${target.fullName} (${target.studentId}, ${target.role})`;
    await this.db.transaction(async (tx) => {
      // The audit entries stay. They keep a snapshot of who the actor was.
      await tx
        .update(auditLogs)
        .set({
          actorId: null,
          details: sql`coalesce(${auditLogs.details}, '{}'::jsonb) || ${JSON.stringify({ deletedActor: label })}::jsonb`,
        })
        .where(eq(auditLogs.actorId, id));
      await tx.delete(safDues).where(and(eq(safDues.studentUserId, id), or(eq(safDues.status, 'unpaid'), eq(safDues.status, 'cancelled'))));
      await tx.delete(users).where(eq(users.id, id));
    });
    await this.audit.log({
      actorId: actor.sub,
      action: 'user_deleted',
      targetType: 'user',
      targetId: String(id),
      details: { deleted: label },
      ip,
    });
    return { id };
  }

  async updatePasswordHash(id: number, passwordHash: string) {
    await this.db
      .update(users)
      .set({ passwordHash, passwordChangedAt: new Date(), mustChangePassword: false })
      .where(eq(users.id, id));
  }
}











