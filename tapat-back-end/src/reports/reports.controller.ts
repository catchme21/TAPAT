import { Controller, Get, NotFoundException, Param, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { DEAN_ROLES, Roles } from '../auth/roles.decorator';
import { ReportsService } from './reports.service';

const KINDS = ['projects', 'expenses', 'tcs'];

@Controller('reports')
@UseGuards(AuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly svc: ReportsService) {}

  // Reports are for the Dean.
  @Get(':kind')
  @Roles(...DEAN_ROLES)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async get(@Param('kind') kind: string, @Query('schoolYear') schoolYear: string | undefined, @Req() req: any, @Res() res: Response) {
    if (!KINDS.includes(kind)) throw new NotFoundException('Unknown report');
    const sy = schoolYear && /^\d{4}-\d{4}$/.test(schoolYear) ? schoolYear : undefined;
    const { filename, csv } = await this.svc.build(kind, sy, req.user, req.ip);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  }
}
