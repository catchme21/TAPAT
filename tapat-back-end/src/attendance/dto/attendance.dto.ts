import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

// Sent as multipart form data, so projectId arrives as text and is converted.
export class AttendanceDto {
  @Type(() => Number) @IsInt() @Min(1)
  projectId: number;

  @IsOptional() @IsString() @MaxLength(50)
  studentCode?: string;

  @IsOptional() @IsString() @MaxLength(200)
  sanction?: string;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  eventDate?: string;
}
