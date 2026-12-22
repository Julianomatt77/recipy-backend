import { ApiProperty } from '@nestjs/swagger';
import { SourceType } from '../../generated/prisma/enums.js';

export class SourceResponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty({ enum: SourceType })
  type: SourceType;

  @ApiProperty({ nullable: true })
  nom: string | null;

  @ApiProperty({ nullable: true })
  url: string | null;

  @ApiProperty({ nullable: true })
  page: number | null;

  @ApiProperty({ nullable: true })
  credit: string | null;
}
