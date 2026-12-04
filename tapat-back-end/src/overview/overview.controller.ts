import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles, TRANSPARENCY_ROLES } from '../auth/roles.decorator';
import { OverviewService } from './overview.service';

@Controller('overview')
@UseGuards(AuthGuard, RolesGuard)
export class OverviewController {
  constructor(private readonly svc: OverviewService) {}

  @Get()
  @Roles(...TRANSPARENCY_ROLES)
  get(@Req() req: any, @Query('schoolYear') schoolYear?: string, @Query('semester') semester?: string) {
    return this.svc.get(req.user, schoolYear, semester);
  }
}
