import { IsIn, IsNotEmpty, IsNumber, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class CreateYearDto {
  @Matches(/^\d{4}-\d{4}$/)
  schoolYear: string;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000)
  feePerStudent: number;
}

export class UpdateYearDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000)
  feePerStudent: number;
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
