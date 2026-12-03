import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import { UsersService } from '../users/users.service';

// Compared when the account doesn't exist, so timing doesn't reveal valid IDs.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  async login(identifier: string, password: string, ip?: string) {
    const user = await this.users.findByIdentifier(identifier);
    const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

    if (!user || !passwordOk || user.status !== 'active') {
      // The identifier is only recorded when it belongs to a real account,
      // so mistyped passwords in the ID field never reach the log.
      await this.audit.log({
        actorId: user?.id,
        action: 'login_failed',
        success: false,
        details: user ? { reason: passwordOk ? 'inactive account' : 'wrong password' } : undefined,
        ip,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.audit.log({ actorId: user.id, action: 'login_success', ip });

    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
    return {
      accessToken,
      user: {
        id: user.id,
        studentId: user.studentId,
        fullName: user.fullName,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
    };
  }

  async changePassword(userId: number, currentPassword: string, newPassword: string, ip?: string) {
    const user = await this.users.findById(userId);
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      await this.audit.log({
        actorId: userId,
        action: 'password_change_failed',
        success: false,
        details: { reason: 'wrong current password' },
        ip,
      });
      throw new BadRequestException('Current password is incorrect');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException('New password must be different');
    }
    await this.users.updatePasswordHash(user.id, await bcrypt.hash(newPassword, 12));
    await this.audit.log({ actorId: user.id, action: 'password_changed', ip });
    return { message: 'Password updated. Please log in again.' };
  }
}
