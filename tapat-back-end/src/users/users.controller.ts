import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { ACCOUNT_ROLES, Roles } from '../auth/roles.decorator';
import { CreateUserDto } from './dto/create-user.dto';
import { DeleteUserDto } from './dto/delete-user.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(AuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  @Roles(...ACCOUNT_ROLES)
  create(@Body() dto: CreateUserDto, @Req() req: any) {
    return this.users.create(dto, req.user.sub, req.ip);
  }

  @Get()
  @Roles(...ACCOUNT_ROLES)
  findAll() {
    return this.users.findAll();
  }

  @Patch(':id/status')
  @Roles(...ACCOUNT_ROLES)
  setStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStatusDto,
    @Req() req: any,
  ) {
    return this.users.setStatus(id, dto.status, req.user.sub, req.ip);
  }

  @Post(':id/reset-password')
  @Roles(...ACCOUNT_ROLES)
  resetPassword(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.users.adminResetPassword(id, req.user.sub, req.ip);
  }

  // Needs the System Administrator's own password, and is limited to 5 tries a minute.
  @Post(':id/delete')
  @Roles(...ACCOUNT_ROLES)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  deleteUser(@Param('id', ParseIntPipe) id: number, @Body() dto: DeleteUserDto, @Req() req: any) {
    return this.users.deleteUser(id, dto.password, req.user, req.ip);
  }
}
