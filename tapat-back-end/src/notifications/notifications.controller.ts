import { Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { NotificationsService } from './notifications.service';

// Everyone who is signed in sees only their own notifications.
@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  @Get()
  list(@Req() req: any) {
    return this.svc.list(req.user.sub);
  }

  @Post('read-all')
  readAll(@Req() req: any) {
    return this.svc.markAllRead(req.user.sub);
  }

  @Post(':id/read')
  read(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.svc.markRead(req.user.sub, id);
  }
}
