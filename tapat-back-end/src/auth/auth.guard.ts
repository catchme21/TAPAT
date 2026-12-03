import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const [type, token] = req.headers.authorization?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) throw new UnauthorizedException();

    let payload: { sub: number; iat: number };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException();
    }

    const user = await this.users.findById(payload.sub);
    if (!user || user.status !== 'active') throw new UnauthorizedException();

    // Tokens issued before the last password change are no longer valid.
    if (Math.floor(user.passwordChangedAt.getTime() / 1000) > payload.iat) {
      throw new UnauthorizedException();
    }

    // A temporary password only allows changing the password, nothing else.
    if (user.mustChangePassword && req.path !== '/auth/change-password') {
      throw new ForbiddenException('PASSWORD_CHANGE_REQUIRED');
    }

    req.user = { sub: user.id, role: user.role };
    return true;
  }
}
