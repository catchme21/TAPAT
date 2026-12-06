import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles, TRANSPARENCY_ROLES } from '../auth/roles.decorator';
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto/announcements.dto';

@Controller('announcements')
@UseGuards(AuthGuard, RolesGuard)
export class AnnouncementsController {
  constructor(private readonly svc: AnnouncementsService) {}

  @Get()
  @Roles(...TRANSPARENCY_ROLES)
  list() {
    return this.svc.list();
  }

  @Post()
  @Roles('officer', 'admin_dean')
  create(@Body() dto: CreateAnnouncementDto, @Req() req: any) {
    return this.svc.create(dto, req.user, req.ip);
  }

  @Patch(':id')
  @Roles('officer', 'admin_dean')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAnnouncementDto, @Req() req: any) {
    return this.svc.update(id, dto, req.user, req.ip);
  }

  @Post(':id/archive')
  @Roles('officer', 'admin_dean')
  archive(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.svc.archive(id, req.user, req.ip);
  }
}
