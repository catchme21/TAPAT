import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { UsersModule } from '../users/users.module';
import { OverviewController } from './overview.controller';
import { OverviewService } from './overview.service';

@Module({
  imports: [UsersModule, ProjectsModule], // guards need UsersService; the overview reuses ProjectsService
  controllers: [OverviewController],
  providers: [OverviewService],
})
export class OverviewModule {}
