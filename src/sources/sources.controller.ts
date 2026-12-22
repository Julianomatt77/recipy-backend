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
import { CreerSourceDto } from './dto/creer-source.dto.js';
import { MettreAJourSourceDto } from './dto/mettre-a-jour-source.dto.js';
import { SourceResponseDto } from './dto/source-response.dto.js';
import { SourcesService } from './sources.service.js';

@ApiTags('sources')
@ApiBearerAuth('bearer')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@ApiServiceUnavailableResponse()
@Controller('sources')
export class SourcesController {
  constructor(private readonly sourcesService: SourcesService) {}

  @Get()
  @ApiOperation({ summary: 'Lister les sources' })
  @ApiOkResponse({ type: [SourceResponseDto] })
  lister(): Promise<SourceResponseDto[]> {
    return this.sourcesService.lister();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Afficher une source' })
  @ApiOkResponse({ type: SourceResponseDto })
  trouver(@Param('id', ParseIntPipe) id: number): Promise<SourceResponseDto> {
    return this.sourcesService.trouver(id);
  }

  @Post()
  @ApiOperation({ summary: 'Créer une source' })
  @ApiCreatedResponse({ type: SourceResponseDto })
  creer(@Body() dto: CreerSourceDto): Promise<SourceResponseDto> {
    return this.sourcesService.creer(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Modifier une source' })
  @ApiOkResponse({ type: SourceResponseDto })
  modifier(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MettreAJourSourceDto,
  ): Promise<SourceResponseDto> {
    return this.sourcesService.modifier(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer une source' })
  @ApiNoContentResponse()
  supprimer(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.sourcesService.supprimer(id);
  }
}
