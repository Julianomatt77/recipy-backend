import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CategorieResponseDto } from '../../categories/dto/categorie-response.dto.js';
import { SourceResponseDto } from '../../sources/dto/source-response.dto.js';

export class IngredientReponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  ingredientId: number;

  @ApiProperty()
  ordre: number;

  @ApiProperty({ type: String, nullable: true })
  section: string | null;

  @ApiProperty({ type: Number, nullable: true })
  quantite: number | null;

  @ApiProperty({ type: String, nullable: true })
  unite: string | null;

  @ApiProperty()
  nom: string;

  @ApiProperty({ type: String, nullable: true })
  texteBrut: string | null;
}

export class EtapePhotoReponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  ordre: number;

  @ApiProperty()
  url: string;
}

export class EtapeReponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  ordre: number;

  @ApiProperty({ type: String, nullable: true })
  section: string | null;

  @ApiProperty()
  instruction: string;

  @ApiProperty({ type: [EtapePhotoReponseDto] })
  photos: EtapePhotoReponseDto[];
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

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty({ type: Number, nullable: true })
  nbPersonnes: number | null;

  @ApiProperty({ type: Number, nullable: true })
  tempsPreparationMin: number | null;

  @ApiProperty({ type: Number, nullable: true })
  tempsReposMin: number | null;

  @ApiProperty({ type: String, nullable: true })
  tempsReposTexte: string | null;

  @ApiProperty({ type: Number, nullable: true })
  tempsCuissonMin: number | null;

  @ApiProperty({ type: String, nullable: true })
  tempsCuissonTexte: string | null;

  @ApiProperty({ type: Number, nullable: true })
  temperatureFourC: number | null;

  @ApiProperty({ type: Number, nullable: true })
  thermostat: number | null;

  @ApiProperty({ type: String, nullable: true })
  photo: string | null;

  @ApiProperty({ type: Number, nullable: true })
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
