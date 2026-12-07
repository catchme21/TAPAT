import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles, TRANSPARENCY_ROLES } from '../auth/roles.decorator';
import { AiService } from './ai.service';
import { AskDto } from './dto/ask.dto';

@Controller('ai')
@UseGuards(AuthGuard, RolesGuard)
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get('status')
  @Roles(...TRANSPARENCY_ROLES)
  status() {
    return this.ai.status();
  }

  // The free Gemini tier is small, so questions are limited per user network address.
  @Post('ask')
  @Roles(...TRANSPARENCY_ROLES)
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  ask(@Body() dto: AskDto, @Req() req: any) {
    return this.ai.ask(dto.question, req.user);
  }

  @Post('reindex')
  @Roles('admin_dean')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  reindex() {
    return this.ai.reindex();
  }
}
