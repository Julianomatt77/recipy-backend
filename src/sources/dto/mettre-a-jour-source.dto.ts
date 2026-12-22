import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { SourceType } from '../../generated/prisma/enums.js';

export class MettreAJourSourceDto {
  @ApiPropertyOptional({ enum: SourceType })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(SourceType)
  type?: SourceType;

  @ApiPropertyOptional({ nullable: true, maxLength: 255 })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(255)
  nom?: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'https://exemple.fr/recette' })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsUrl()
  @MaxLength(500)
  url?: string | null;

  @ApiPropertyOptional({ nullable: true, minimum: 0 })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  credit?: string | null;
}
