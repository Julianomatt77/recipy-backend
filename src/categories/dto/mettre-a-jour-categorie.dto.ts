import { PartialType } from '@nestjs/swagger';
import { CreerCategorieDto } from './creer-categorie.dto.js';

export class MettreAJourCategorieDto extends PartialType(CreerCategorieDto) {}
