import { Module } from '@nestjs/common';
import { SafModule } from '../saf/saf.module';
import { UsersModule } from '../users/users.module';
import { YearsAdminController } from './years.controller';
import { YearsAdminService } from './years.service';

@Module({
  imports: [UsersModule, SafModule],
  controllers: [YearsAdminController],
  providers: [YearsAdminService],
})
export class YearsAdminModule {}
