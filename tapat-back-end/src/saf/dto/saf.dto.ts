import { IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class CreateYearDto {
  @Matches(/^\d{4}-\d{4}$/)
  schoolYear: string;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000)
  fee1st: number;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000)
  fee2nd: number;
}

export class UpdateYearDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000)
  fee1st: number;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000)
  fee2nd: number;
}

export class DueStatusDto {
  @IsIn(['paid', 'unpaid'])
  status: 'paid' | 'unpaid';
}

// The new TOTAL allocation for the year. The system records the difference as an adjustment.
export class AdjustDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1000000000)
  amount: number;

  @IsString() @IsNotEmpty() @MaxLength(300)
  reason: string;
}

// A contribution the officer adds by hand, for example for a student who registered or enrolled late.
export class ManualDueDto {
  @IsString() @IsNotEmpty() @MaxLength(50)
  studentCode: string;

  @Matches(/^\d{4}-\d{4}$/)
  schoolYear: string;

  @IsIn(['1st', '2nd', 'both'])
  semester: '1st' | '2nd' | 'both';

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(100000)
  amount?: number;

  @IsString() @IsNotEmpty() @MaxLength(200)
  reason: string;
}

export class CancelDueDto {
  @IsString() @IsNotEmpty() @MaxLength(200)
  reason: string;
}
