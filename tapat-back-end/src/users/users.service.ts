import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { DRIZZLE } from '../db/db.module';
import type { DB } from '../db/db.module';
import { users } from '../db/schema';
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

  async updatePasswordHash(id: number, passwordHash: string) {
    await this.db
      .update(users)
      .set({ passwordHash, passwordChangedAt: new Date(), mustChangePassword: false })
      .where(eq(users.id, id));
  }
}

