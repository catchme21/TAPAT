import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { GeminiClient } from './gemini.client';
import { KnowledgeService } from './knowledge.service';

@Module({
  imports: [UsersModule], // the guards need UsersService
  controllers: [AiController],
  providers: [AiService, GeminiClient, KnowledgeService],
})
export class AiModule {}
