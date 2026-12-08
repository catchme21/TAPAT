import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';

@Module({
  imports: [UsersModule], // the guards need UsersService
  controllers: [AttendanceController],
  providers: [AttendanceService],
})
export class AttendanceModule {}
