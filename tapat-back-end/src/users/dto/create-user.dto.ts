import { IsEmail, IsIn, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export const CREATABLE_ROLES = ['student', 'instructor', 'officer', 'admin_dean'] as const;
export type CreatableRole = (typeof CREATABLE_ROLES)[number];

export class CreateUserDto {
  @IsString() @IsNotEmpty() @MaxLength(50)
  studentId: string;

  @IsString() @IsNotEmpty() @MaxLength(150)
  fullName: string;

  @IsEmail() @MaxLength(150)
  email: string;

  @IsString() @MinLength(8) @MaxLength(72)
  password: string;

  @IsIn(CREATABLE_ROLES)
  role: CreatableRole;
}

