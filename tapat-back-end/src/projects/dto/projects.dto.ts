import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const SY = /^\d{4}-\d{4}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateProjectDto {
  @IsString() @IsNotEmpty() @MaxLength(200)
  title: string;

  @IsString() @MaxLength(2000)
  description: string;

  @IsIn(['1st', '2nd'])
  semester: '1st' | '2nd';

  @IsOptional() @Matches(SY)
  schoolYear?: string;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(100000000)
  proposedBudget: number;
}

export class UpdateProjectDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200)
  title?: string;

  @IsOptional() @IsString() @MaxLength(2000)
  description?: string;

  @IsOptional() @IsIn(['1st', '2nd'])
  semester?: '1st' | '2nd';

  @IsOptional() @Matches(SY)
  schoolYear?: string;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(100000000)
  proposedBudget?: number;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(100000000)
  approvedBudget?: number;
}

export class ReviewProjectDto {
  @IsIn(['accept', 'reject'])
  decision: 'accept' | 'reject';

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(100000000)
  approvedBudget?: number;

  @IsOptional() @IsString() @MaxLength(500)
  remarks?: string;
}

export class DeliverableDto {
  @IsOptional() @IsString() @MaxLength(60)
  id?: string;

  @IsString() @IsNotEmpty() @MaxLength(120)
  label: string;

  @IsBoolean()
  done: boolean;

  @IsOptional() @IsBoolean()
  signoff?: boolean;
}

export class UpdateDeliverablesDto {
  @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => DeliverableDto)
  items: DeliverableDto[];
}

export class CreateExpenseDto {
  @IsString() @IsNotEmpty() @MaxLength(300)
  description: string;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100000000)
  amount: number;

  @IsOptional() @Matches(DATE)
  expenseDate?: string;
}

export class UpdateExpenseDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(300)
  description?: string;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100000000)
  amount?: number;

  @IsOptional() @Matches(DATE)
  expenseDate?: string;
}

export class VoidExpenseDto {
  @IsString() @IsNotEmpty() @MaxLength(300)
  reason: string;
}

export class SetSafDto {
  @Matches(SY)
  schoolYear: string;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1000000000)
  amount: number;
}
