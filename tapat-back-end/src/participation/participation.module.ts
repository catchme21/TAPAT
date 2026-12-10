import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { ParticipationController } from './participation.controller';
import { ParticipationService } from './participation.service';


@Module({
  imports: [UsersModule], // the guards need UsersService
  controllers: [ParticipationController],
  providers: [ParticipationService],
})
export class ParticipationModule {}
