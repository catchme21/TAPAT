import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CancelPenaltyDto, CreateSubmissionDto, DecideDto, IssuePenaltyDto } from './dto/participation.dto';
import { ParticipationService } from './participation.service';

@Controller()
@UseGuards(AuthGuard, RolesGuard)
export class ParticipationController {
  constructor(private readonly svc: ParticipationService) {}

  // The officer picks the absent student from this list.
  @Get('participation/students')
  @Roles('officer')
  students() {
    return this.svc.students();
  }

  @Get('penalties')
  @Roles('student', 'officer')
  listPenalties(@Req() req: any) {
    return this.svc.listPenalties(req.user);
  }

  @Post('penalties')
  @Roles('officer')
  issue(@Body() dto: IssuePenaltyDto, @Req() req: any) {
    return this.svc.issuePenalty(dto, req.user, req.ip);
  }

  @Post('penalties/:id/settle')
  @Roles('officer')
  settle(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.svc.settlePenalty(id, req.user, req.ip);
  }

  @Post('penalties/:id/cancel')
  @Roles('officer')
  cancel(@Param('id', ParseIntPipe) id: number, @Body() dto: CancelPenaltyDto, @Req() req: any) {
    return this.svc.cancelPenalty(id, dto, req.user, req.ip);
  }

  @Get('submissions')
  @Roles('student', 'instructor', 'officer', 'admin_dean')
  listSubmissions(@Req() req: any) {
    return this.svc.listSubmissions(req.user);
  }

  @Post('submissions')
  @Roles('student', 'instructor', 'officer')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  create(@Body() dto: CreateSubmissionDto, @Req() req: any) {
    return this.svc.createSubmission(dto, req.user, req.ip);
  }

  @Post('submissions/:id/decide')
  @Roles('officer', 'admin_dean')
  decide(@Param('id', ParseIntPipe) id: number, @Body() dto: DecideDto, @Req() req: any) {
    return this.svc.decide(id, dto, req.user, req.ip);
  }
}
