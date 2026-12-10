import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DeleteYearDto } from './dto/years.dto';
import { YearsAdminService } from './years.service';

// Only the System Administrator can remove a whole school year.
@Controller('admin/school-years')
@UseGuards(AuthGuard, RolesGuard)
export class YearsAdminController {
  constructor(private readonly svc: YearsAdminService) {}

  @Get()
  @Roles('system_admin')
  list() {
    return this.svc.list();
  }

  // Needs the administrator's password and the school year typed out. Limited to 3 tries a minute.
  @Post(':label/delete')
  @Roles('system_admin')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  delete(@Param('label') label: string, @Body() dto: DeleteYearDto, @Req() req: any) {
    return this.svc.deleteYear(label, dto.password, dto.confirm, req.user, req.ip);
  }
}
