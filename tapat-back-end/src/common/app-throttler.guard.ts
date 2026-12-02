import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  // Login attempts are counted per IP + account, so one student's failed
  // attempts don't lock out a classmate on the same network.
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const id = req.body?.identifier;
    if (req.path === '/auth/login' && typeof id === 'string') {
      return `${req.ip}:${id.trim().toLowerCase()}`;
    }
    return req.ip;
  }
}