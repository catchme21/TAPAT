import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { DEAN_ROLES, Roles, TRANSPARENCY_ROLES } from '../auth/roles.decorator';
import {
  CreateExpenseDto,
  CreateProjectDto,
  ReviewProjectDto,
  SetSafDto,
  UpdateDeliverablesDto,
  UpdateExpenseDto,
  UpdateProjectDto,
  VoidExpenseDto,
} from './dto/projects.dto';
import { ProjectsService } from './projects.service';

@Controller()
@UseGuards(AuthGuard, RolesGuard)
export class ProjectsController {
  constructor(private readonly svc: ProjectsService) {}

  // Everyone in the transparency roles can read. The System Administrator cannot.
  @Get('projects')
  @Roles(...TRANSPARENCY_ROLES)
  list(@Req() req: any, @Query('status') status?: string) {
    return this.svc.list(req.user, status);
  }

  @Get('projects/:id')
  @Roles(...TRANSPARENCY_ROLES)
  detail(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.svc.detail(id, req.user);
  }

  @Post('projects')
  @Roles('officer')
  create(@Body() dto: CreateProjectDto, @Req() req: any) {
    return this.svc.create(dto, req.user, req.ip);
  }

  @Patch('projects/:id')
  @Roles('officer', ...DEAN_ROLES)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProjectDto, @Req() req: any) {
    return this.svc.update(id, dto, req.user, req.ip);
  }

  @Post('projects/:id/review')
  @Roles(...DEAN_ROLES)
  review(@Param('id', ParseIntPipe) id: number, @Body() dto: ReviewProjectDto, @Req() req: any) {
    return this.svc.review(id, dto, req.user, req.ip);
  }

  @Post('projects/:id/reopen')
  @Roles(...DEAN_ROLES)
  reopen(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.svc.reopen(id, req.user, req.ip);
  }

  @Post('projects/:id/complete')
  @Roles(...DEAN_ROLES)
  complete(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.svc.complete(id, req.user, req.ip);
  }

  @Patch('projects/:id/deliverables')
  @Roles('officer', ...DEAN_ROLES)
  deliverables(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDeliverablesDto, @Req() req: any) {
    return this.svc.updateDeliverables(id, dto, req.user, req.ip);
  }

  @Post('projects/:id/expenses')
  @Roles('officer')
  addExpense(@Param('id', ParseIntPipe) id: number, @Body() dto: CreateExpenseDto, @Req() req: any) {
    return this.svc.addExpense(id, dto, req.user, req.ip);
  }

  @Patch('expenses/:id')
  @Roles('officer', ...DEAN_ROLES)
  updateExpense(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateExpenseDto, @Req() req: any) {
    return this.svc.updateExpense(id, dto, req.user, req.ip);
  }

  @Post('expenses/:id/void')
  @Roles('officer', ...DEAN_ROLES)
  voidExpense(@Param('id', ParseIntPipe) id: number, @Body() dto: VoidExpenseDto, @Req() req: any) {
    return this.svc.voidExpense(id, dto.reason, req.user, req.ip);
  }

  @Get('saf')
  @Roles(...TRANSPARENCY_ROLES)
  saf(@Query('schoolYear') schoolYear?: string) {
    return this.svc.saf(schoolYear);
  }

  @Put('saf')
  @Roles(...DEAN_ROLES)
  setSaf(@Body() dto: SetSafDto, @Req() req: any) {
    return this.svc.setSaf(dto, req.user, req.ip);
  }
}

