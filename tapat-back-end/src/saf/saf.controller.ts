import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { AdjustDto, CancelDueDto, CreateYearDto, DueStatusDto, ManualDueDto, UpdateYearDto } from './dto/saf.dto';
import { SafService } from './saf.service';

// The officer manages SAF. The Dean can read it. Students only see their own records.
@Controller('saf')
@UseGuards(AuthGuard, RolesGuard)
export class SafController {
  constructor(private readonly svc: SafService) {}

  @Get('my')
  @Roles('student')
  my(@Req() req: any) {
    return this.svc.myDues(req.user);
  }

  @Get('years')
  @Roles('officer', 'admin_dean')
  years() {
    return this.svc.listYears();
  }

  @Post('years')
  @Roles('officer')
  create(@Body() dto: CreateYearDto, @Req() req: any) {
    return this.svc.createYear(dto.schoolYear, dto.fee1st, dto.fee2nd, req.user, req.ip);
  }

  @Patch('years/:label')
  @Roles('officer')
  update(@Param('label') label: string, @Body() dto: UpdateYearDto, @Req() req: any) {
    return this.svc.updateYear(label, dto.fee1st, dto.fee2nd, req.user, req.ip);
  }

  @Get('years/:label/dues')
  @Roles('officer', 'admin_dean')
  dues(@Param('label') label: string, @Query('q') q?: string, @Query('status') status?: string, @Query('semester') semester?: string) {
    return this.svc.dues(label, q, status, semester);
  }

  @Get('years/:label/adjustments')
  @Roles('officer', 'admin_dean')
  adjustments(@Param('label') label: string) {
    return this.svc.adjustments(label);
  }

  @Post('years/:label/adjust')
  @Roles('officer')
  adjust(@Param('label') label: string, @Body() dto: AdjustDto, @Req() req: any) {
    return this.svc.adjust(label, dto.amount, dto.reason, req.user, req.ip);
  }

  // Manual SAF citation, for students who registered or enrolled late.
  @Post('dues')
  @Roles('officer')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  addManual(@Body() dto: ManualDueDto, @Req() req: any) {
    return this.svc.addManual(dto, req.user, req.ip);
  }

  @Post('dues/:id/status')
  @Roles('officer')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  setStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: DueStatusDto, @Req() req: any) {
    return this.svc.setDueStatus(id, dto.status, req.user, req.ip);
  }

  @Post('dues/:id/cancel')
  @Roles('officer')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  cancel(@Param('id', ParseIntPipe) id: number, @Body() dto: CancelDueDto, @Req() req: any) {
    return this.svc.cancelDue(id, dto.reason, req.user, req.ip);
  }
}
