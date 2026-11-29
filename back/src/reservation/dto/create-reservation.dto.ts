import { IsDate, IsNotEmpty, IsNumber, IsString } from 'class-validator';

export class CreateReservationDto {
  @IsString()
  @IsNotEmpty()
  nameBooker!: string;

  @IsString()
  @IsNotEmpty()
  firstNameBooker!: string;

  @IsNumber()
  @IsNotEmpty()
  howMany!: number;

  @IsDate()
  @IsNotEmpty()
  date!: Date;

  guestOrders!: {
    drink: string | null;
    starter: string | null;
    mainCourse: string | null;
    dessert: string | null;
  }[];
}