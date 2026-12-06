import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateAnnouncementDto {
  @IsIn(['event', 'memo'])
  kind: 'event' | 'memo';

  @IsString() @IsNotEmpty() @MaxLength(200)
  title: string;

  @IsString() @MaxLength(3000)
  body: string;

  @Matches(DATE)
  eventDate: string;

  @IsOptional() @Matches(DATE)
  endDate?: string | null;
}

export class UpdateAnnouncementDto {
  @IsOptional() @IsIn(['event', 'memo'])
  kind?: 'event' | 'memo';

  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200)
  title?: string;

  @IsOptional() @IsString() @MaxLength(3000)
  body?: string;

  @IsOptional() @Matches(DATE)
  eventDate?: string;

  @IsOptional() @Matches(DATE)
  endDate?: string | null;
}
