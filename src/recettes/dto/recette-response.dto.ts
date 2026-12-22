import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CategorieResponseDto } from '../../categories/dto/categorie-response.dto.js';
import { SourceResponseDto } from '../../sources/dto/source-response.dto.js';

export class IngredientReponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  ordre: number;

  @ApiProperty({ nullable: true })
  section: string | null;

  @ApiProperty({ nullable: true })
  quantite: number | null;

  @ApiProperty({ nullable: true })
  unite: string | null;

  @ApiProperty()
  nom: string;

  @ApiProperty()
  texteBrut: string;
}

export class EtapeReponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  ordre: number;

  @ApiProperty({ nullable: true })
  section: string | null;

  @ApiProperty()
  instruction: string;
}

export class VarianteReponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  nom: string;

  @ApiProperty()
  ajout: string;
}

export class RecetteResumeDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  slug: string;

  @ApiProperty()
  titre: string;

  @ApiProperty({ nullable: true })
  description: string | null;

  @ApiProperty({ nullable: true })
  nbPersonnes: number | null;

  @ApiProperty({ nullable: true })
  tempsPreparationMin: number | null;

  @ApiProperty({ nullable: true })
  tempsReposMin: number | null;

  @ApiProperty({ nullable: true })
  tempsReposTexte: string | null;

  @ApiProperty({ nullable: true })
  tempsCuissonMin: number | null;

  @ApiProperty({ nullable: true })
  tempsCuissonTexte: string | null;

  @ApiProperty({ nullable: true })
  temperatureFourC: number | null;

  @ApiProperty({ nullable: true })
  thermostat: number | null;

  @ApiProperty({ nullable: true })
  photo: string | null;

  @ApiProperty({ nullable: true })
  sourceId: number | null;

  @ApiPropertyOptional({ type: SourceResponseDto, nullable: true })
  source: SourceResponseDto | null;

  @ApiProperty({ type: [CategorieResponseDto] })
  categories: CategorieResponseDto[];

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: string;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt: string;
}

export class RecetteDetailDto extends RecetteResumeDto {
  @ApiProperty({ type: [IngredientReponseDto] })
  ingredients: IngredientReponseDto[];

  @ApiProperty({ type: [EtapeReponseDto] })
  etapes: EtapeReponseDto[];

  @ApiProperty({ type: [VarianteReponseDto] })
  variantes: VarianteReponseDto[];
}

export class RecetteListeDto {
  @ApiProperty({ type: [RecetteResumeDto] })
  items: RecetteResumeDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}
