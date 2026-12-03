import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { ADMIN_ROLES, Roles } from '../auth/roles.decorator';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(AuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  @Roles(...ADMIN_ROLES)
  create(@Body() dto: CreateUserDto, @Req() req: any) {
    return this.users.create(dto, req.user.sub, req.ip);
  }

  @Get()
  @Roles(...ADMIN_ROLES)
  findAll() {
    return this.users.findAll();
  }

  @Patch(':id/status')
  @Roles(...ADMIN_ROLES)
  setStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStatusDto,
    @Req() req: any,
  ) {
    return this.users.setStatus(id, dto.status, req.user.sub, req.ip);
  }

  @Post(':id/reset-password')
  @Roles(...ADMIN_ROLES)
  resetPassword(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.users.adminResetPassword(id, req.user.sub, req.ip);
  }
}
