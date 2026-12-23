import { ApiProperty } from '@nestjs/swagger';

export class IngredientRefResponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  nom: string;
}
