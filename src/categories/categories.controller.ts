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
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CategoriesService } from './categories.service.js';
import { CategorieResponseDto } from './dto/categorie-response.dto.js';
import { CreerCategorieDto } from './dto/creer-categorie.dto.js';
import { MettreAJourCategorieDto } from './dto/mettre-a-jour-categorie.dto.js';

@ApiTags('categories')
@ApiBearerAuth('bearer')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@ApiServiceUnavailableResponse()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'Lister les catégories' })
  @ApiOkResponse({ type: [CategorieResponseDto] })
  lister(): Promise<CategorieResponseDto[]> {
    return this.categoriesService.lister();
  }

  @Post()
  @ApiOperation({ summary: 'Créer une catégorie' })
  @ApiCreatedResponse({ type: CategorieResponseDto })
  creer(@Body() dto: CreerCategorieDto): Promise<CategorieResponseDto> {
    return this.categoriesService.creer(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Modifier une catégorie' })
  @ApiOkResponse({ type: CategorieResponseDto })
  modifier(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MettreAJourCategorieDto,
  ): Promise<CategorieResponseDto> {
    return this.categoriesService.modifier(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer une catégorie' })
  @ApiNoContentResponse()
  supprimer(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.categoriesService.supprimer(id);
  }
}
