import { ApiProperty } from '@nestjs/swagger';

export class CategorieResponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  nom: string;
}
