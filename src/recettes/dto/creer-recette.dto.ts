import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { EtapeDto } from './etape.dto.js';
import { IngredientDto } from './ingredient.dto.js';
import { VarianteDto } from './variante.dto.js';

const estPresentEtNonNull = (_: unknown, value: unknown) =>
  value !== undefined && value !== null;

export class CreerRecetteDto {
  @ApiProperty({ maxLength: 255, example: 'Tarte aux pommes' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  titre: string;

  @ApiPropertyOptional({ maxLength: 180 })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  slug?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @ValidateIf(estPresentEtNonNull)
  @IsString()
  description?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 1 })
  @ValidateIf(estPresentEtNonNull)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  nbPersonnes?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0 })
  @ValidateIf(estPresentEtNonNull)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  tempsPreparationMin?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0 })
  @ValidateIf(estPresentEtNonNull)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  tempsReposMin?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @ValidateIf(estPresentEtNonNull)
  @IsString()
  @MaxLength(255)
  tempsReposTexte?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0 })
  @ValidateIf(estPresentEtNonNull)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  tempsCuissonMin?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @ValidateIf(estPresentEtNonNull)
  @IsString()
  @MaxLength(255)
  tempsCuissonTexte?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  @ValidateIf(estPresentEtNonNull)
  @Type(() => Number)
  @IsInt()
  temperatureFourC?: number | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: 10,
  })
  @ValidateIf(estPresentEtNonNull)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  thermostat?: number | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '/uploads/photo.jpg',
  })
  @ValidateIf(estPresentEtNonNull)
  @IsString()
  @Matches(/^\/uploads\/[A-Za-z0-9._-]+$/)
  @MaxLength(500)
  photo?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 1 })
  @ValidateIf(estPresentEtNonNull)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sourceId?: number | null;

  @ApiPropertyOptional({ type: [Number], nullable: true })
  @ValidateIf(estPresentEtNonNull)
  @IsArray()
  @IsInt({ each: true })
  @Type(() => Number)
  @ArrayUnique()
  categorieIds?: number[] | null;

  @ApiPropertyOptional({ type: [IngredientDto] })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IngredientDto)
  ingredients?: IngredientDto[];

  @ApiPropertyOptional({ type: [EtapeDto] })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EtapeDto)
  etapes?: EtapeDto[];

  @ApiPropertyOptional({ type: [VarianteDto] })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VarianteDto)
  variantes?: VarianteDto[];
}
