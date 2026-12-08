import { Module } from '@nestjs/common';
import { SafModule } from '../saf/saf.module';
import { UsersModule } from '../users/users.module';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';

@Module({
  imports: [UsersModule, SafModule], // the guards need UsersService, and budgets depend on the SAF
  controllers: [ProjectsController],
  providers: [ProjectsService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
