import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CreerIngredientDto } from './dto/creer-ingredient.dto.js';
import { IngredientRefResponseDto } from './dto/ingredient-response.dto.js';
import { ListerIngredientsDto } from './dto/lister-ingredients.dto.js';
import { MettreAJourIngredientDto } from './dto/mettre-a-jour-ingredient.dto.js';
import { IngredientsService } from './ingredients.service.js';

@ApiTags('ingredients')
@ApiBearerAuth('bearer')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@ApiServiceUnavailableResponse()
@Controller('ingredients')
export class IngredientsController {
  constructor(private readonly ingredientsService: IngredientsService) {}

  @Get()
  @ApiOperation({ summary: 'Lister ou rechercher les ingrédients' })
  @ApiOkResponse({ type: [IngredientRefResponseDto] })
  @ApiBadRequestResponse()
  lister(
    @Query() query: ListerIngredientsDto,
  ): Promise<IngredientRefResponseDto[]> {
    return this.ingredientsService.lister(query);
  }

  @Post()
  @ApiOperation({ summary: 'Créer un ingrédient' })
  @ApiCreatedResponse({ type: IngredientRefResponseDto })
  @ApiBadRequestResponse()
  @ApiConflictResponse()
  creer(@Body() dto: CreerIngredientDto): Promise<IngredientRefResponseDto> {
    return this.ingredientsService.creer(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Modifier un ingrédient' })
  @ApiOkResponse({ type: IngredientRefResponseDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  modifier(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MettreAJourIngredientDto,
  ): Promise<IngredientRefResponseDto> {
    return this.ingredientsService.modifier(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un ingrédient' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  supprimer(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.ingredientsService.supprimer(id);
  }
}
