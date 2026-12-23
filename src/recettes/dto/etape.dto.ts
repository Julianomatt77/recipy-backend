import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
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
}
