import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreerSourceDto } from './dto/creer-source.dto.js';
import type { MettreAJourSourceDto } from './dto/mettre-a-jour-source.dto.js';
import type { SourceResponseDto } from './dto/source-response.dto.js';

const selectionSource = {
  id: true,
  type: true,
  nom: true,
  url: true,
  page: true,
  credit: true,
} as const;

@Injectable()
export class SourcesService {
  constructor(private readonly prisma: PrismaService) {}

  async lister(): Promise<SourceResponseDto[]> {
    return this.prisma.source.findMany({
      where: { deletedAt: null },
      select: selectionSource,
      orderBy: { id: 'asc' },
    });
  }

  async trouver(id: number): Promise<SourceResponseDto> {
    const source = await this.prisma.source.findFirst({
      where: { id, deletedAt: null },
      select: selectionSource,
    });
    if (!source) {
      throw new NotFoundException('Source introuvable');
    }
    return source;
  }

  async creer(dto: CreerSourceDto): Promise<SourceResponseDto> {
    return this.prisma.source.create({
      data: {
        type: dto.type,
        nom: dto.nom ?? null,
        url: dto.url ?? null,
        page: dto.page ?? null,
        credit: dto.credit ?? null,
      },
      select: selectionSource,
    });
  }

  async modifier(
    id: number,
    dto: MettreAJourSourceDto,
  ): Promise<SourceResponseDto> {
    await this.trouver(id);
    const data = {
      ...(dto.type !== undefined && { type: dto.type }),
      ...(dto.nom !== undefined && { nom: dto.nom }),
      ...(dto.url !== undefined && { url: dto.url }),
      ...(dto.page !== undefined && { page: dto.page }),
      ...(dto.credit !== undefined && { credit: dto.credit }),
    };
    return this.prisma.source.update({
      where: { id },
      data,
      select: selectionSource,
    });
  }

  async supprimer(id: number): Promise<void> {
    await this.trouver(id);
    await this.prisma.$transaction([
      this.prisma.recette.updateMany({
        where: { sourceId: id },
        data: { sourceId: null },
      }),
      this.prisma.source.update({
        where: { id },
        data: { deletedAt: new Date() },
      }),
    ]);
  }
}
