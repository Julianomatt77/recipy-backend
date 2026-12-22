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
import { CreerRecetteDto } from './dto/creer-recette.dto.js';
import { ListerRecettesDto } from './dto/lister-recettes.dto.js';
import { MettreAJourRecetteDto } from './dto/mettre-a-jour-recette.dto.js';
import {
  RecetteDetailDto,
  RecetteListeDto,
} from './dto/recette-response.dto.js';
import { RecettesService } from './recettes.service.js';

@ApiTags('recettes')
@ApiBearerAuth('bearer')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@ApiServiceUnavailableResponse()
@Controller('recettes')
export class RecettesController {
  constructor(private readonly recettesService: RecettesService) {}

  @Get()
  @ApiOperation({ summary: 'Lister les recettes' })
  @ApiOkResponse({ type: RecetteListeDto })
  @ApiBadRequestResponse()
  lister(@Query() query: ListerRecettesDto): Promise<RecetteListeDto> {
    return this.recettesService.lister(query);
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Afficher une recette par slug' })
  @ApiOkResponse({ type: RecetteDetailDto })
  @ApiNotFoundResponse()
  trouverParSlug(@Param('slug') slug: string): Promise<RecetteDetailDto> {
    return this.recettesService.trouverParSlug(slug);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Afficher une recette' })
  @ApiOkResponse({ type: RecetteDetailDto })
  @ApiNotFoundResponse()
  trouver(@Param('id', ParseIntPipe) id: number): Promise<RecetteDetailDto> {
    return this.recettesService.trouver(id);
  }

  @Post()
  @ApiOperation({ summary: 'Créer une recette' })
  @ApiCreatedResponse({ type: RecetteDetailDto })
  @ApiBadRequestResponse()
  @ApiConflictResponse()
  creer(@Body() dto: CreerRecetteDto): Promise<RecetteDetailDto> {
    return this.recettesService.creer(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Modifier une recette' })
  @ApiOkResponse({ type: RecetteDetailDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  modifier(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MettreAJourRecetteDto,
  ): Promise<RecetteDetailDto> {
    return this.recettesService.modifier(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer une recette' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  supprimer(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.recettesService.supprimer(id);
  }
}
