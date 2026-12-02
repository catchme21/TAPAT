import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @IsString() @IsNotEmpty() @MaxLength(150)
  identifier: string; // student ID or email

  @IsString() @IsNotEmpty() @MaxLength(72)
  password: string;
}