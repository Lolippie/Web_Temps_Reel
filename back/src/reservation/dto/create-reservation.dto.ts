import { IsDate, IsNotEmpty, IsNumber, IsString } from 'class-validator';

export class CreateReservationDto {
  @IsString()
  @IsNotEmpty()
  nameBooker!: string;  
  
  @IsNumber()
  @IsNotEmpty()
  howMany!: number;

  @IsDate()
  @IsNotEmpty()
  date!: Date
}