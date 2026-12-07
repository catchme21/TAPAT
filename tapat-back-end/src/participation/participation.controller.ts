import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, Res, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { createReadStream } from 'fs';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CancelPenaltyDto, CreateSubmissionDto, DecideDto, IssuePenaltyDto } from './dto/participation.dto';
import { ParticipationService, type UploadedImage } from './participation.service';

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

  // Multipart: the text fields plus up to 3 images (5 MB each). Appeals need at least one image.
  @Post('submissions')
  @Roles('student', 'instructor', 'officer')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseInterceptors(FilesInterceptor('files', 3, { limits: { fileSize: 5 * 1024 * 1024, files: 3 } }))
  create(@Body() dto: CreateSubmissionDto, @UploadedFiles() files: UploadedImage[], @Req() req: any) {
    return this.svc.createSubmission(dto, files ?? [], req.user, req.ip);
  }

  @Get('evidence/:id')
  @Roles('student', 'officer', 'admin_dean')
  async evidence(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Res() res: Response) {
    const f = await this.svc.getEvidence(id, req.user);
    res.setHeader('Content-Type', f.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', 'inline');
    const stream = createReadStream(f.path);
    stream.on('error', () => {
      if (!res.headersSent) res.status(404).end();
    });
    stream.pipe(res);
  }

  @Post('submissions/:id/decide')
  @Roles('officer', 'admin_dean')
  decide(@Param('id', ParseIntPipe) id: number, @Body() dto: DecideDto, @Req() req: any) {
    return this.svc.decide(id, dto, req.user, req.ip);
  }
}

