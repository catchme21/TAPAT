import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class DeleteUserDto {
  @IsString() @IsNotEmpty() @MaxLength(72)
  password: string;
}
