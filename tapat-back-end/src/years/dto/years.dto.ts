import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class DeleteYearDto {
  @IsString() @IsNotEmpty() @MaxLength(72)
  password: string;

  // The school year typed out, to prove this is not a slip.
  @IsString() @IsNotEmpty() @MaxLength(20)
  confirm: string;
}
