import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

export class IssuePenaltyDto {
  @IsString() @IsNotEmpty() @MaxLength(50)
  studentCode: string;

  @IsString() @IsNotEmpty() @MaxLength(200)
  eventName: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  eventDate: string;

  @IsString() @IsNotEmpty() @MaxLength(200)
  sanction: string;

  @IsOptional() @IsInt() @Min(1)
  projectId?: number;
}

export class CancelPenaltyDto {
  @IsString() @IsNotEmpty() @MaxLength(300)
  reason: string;
}

// Sent as multipart form data, so numbers arrive as text and must be converted.
export class CreateSubmissionDto {
  @IsIn(['suggestion', 'concern', 'appeal'])
  type: 'suggestion' | 'concern' | 'appeal';

  @IsString() @IsNotEmpty() @MaxLength(200)
  title: string;

  @IsString() @IsNotEmpty() @MaxLength(3000)
  details: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  penaltyId?: number;
}

export class DecideDto {
  @IsIn(['accepted', 'declined'])
  decision: 'accepted' | 'declined';

  @IsOptional() @IsString() @MaxLength(500)
  response?: string;
}
