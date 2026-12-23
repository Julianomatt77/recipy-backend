import { ApiProperty } from '@nestjs/swagger';
import { SourceType } from '../../generated/prisma/enums.js';

export class SourceResponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty({ enum: SourceType })
  type: SourceType;

  @ApiProperty({ type: String, nullable: true })
  nom: string | null;

  @ApiProperty({ type: String, nullable: true })
  url: string | null;

  @ApiProperty({ type: Number, nullable: true })
  page: number | null;

  @ApiProperty({ type: String, nullable: true })
  credit: string | null;
}
