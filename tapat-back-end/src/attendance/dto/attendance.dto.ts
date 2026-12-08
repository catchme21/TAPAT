import { Type } from 'class-transformer';
import { IsInt, IsString, Matches, MaxLength, Min } from 'class-validator';

// Multipart form: projectId arrives as text, and studentCodes is a JSON list of the students who attended.
export class AttendanceDto {
  @Type(() => Number) @IsInt() @Min(1)
  projectId: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  eventDate: string;

  @IsString() @MaxLength(100000)
  studentCodes: string;
}
