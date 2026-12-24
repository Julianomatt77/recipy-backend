import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class EtapeDto {
  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 1 })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  ordre?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 120 })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(120)
  section?: string | null;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  instruction: string;

  @ApiPropertyOptional({ type: [String], example: ['/uploads/etape.jpg'] })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsString({ each: true })
  @Matches(/^\/uploads\/[A-Za-z0-9._-]+$/, { each: true })
  @MaxLength(500, { each: true })
  photos?: string[];
}
