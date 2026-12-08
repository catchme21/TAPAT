import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { createReadStream } from 'fs';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { AttendanceService, type UploadedSheet } from './attendance.service';
import { AttendanceDto } from './dto/attendance.dto';

@Controller('attendance')
@UseGuards(AuthGuard, RolesGuard)
export class AttendanceController {
  constructor(private readonly svc: AttendanceService) {}

  @Get()
  @Roles('officer', 'admin_dean')
  summary(@Query('projectId') projectId?: string) {
    return this.svc.summary(Number(projectId) || undefined);
  }

  @Get('present')
  @Roles('officer')
  present(@Query('projectId') projectId: string, @Query('eventDate') eventDate: string) {
    return this.svc.present(Number(projectId) || 0, eventDate ?? '');
  }

  // The list of students who attended, with an optional photo or PDF of the paper sheet.
  @Post()
  @Roles('officer')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  upload(@Body() dto: AttendanceDto, @UploadedFile() file: UploadedSheet | undefined, @Req() req: any) {
    return this.svc.upload(dto, file, req.user, req.ip);
  }

  @Get(':id/file')
  @Roles('officer', 'admin_dean')
  async file(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    const f = await this.svc.getFile(id);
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
}
