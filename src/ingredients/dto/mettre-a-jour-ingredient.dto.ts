import { PartialType } from '@nestjs/swagger';
import { CreerIngredientDto } from './creer-ingredient.dto.js';

export class MettreAJourIngredientDto extends PartialType(CreerIngredientDto) {}
