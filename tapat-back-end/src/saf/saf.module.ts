import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { SafController } from './saf.controller';
import { SafService } from './saf.service';

@Module({
  imports: [UsersModule], // the guards need UsersService
  controllers: [SafController],
  providers: [SafService],
  exports: [SafService],
})
export class SafModule {}
