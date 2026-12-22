import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { estErreurPrisma } from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CategorieResponseDto } from './dto/categorie-response.dto.js';
import type { CreerCategorieDto } from './dto/creer-categorie.dto.js';
import type { MettreAJourCategorieDto } from './dto/mettre-a-jour-categorie.dto.js';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async lister(): Promise<CategorieResponseDto[]> {
    return this.prisma.categorie.findMany({
      where: { deletedAt: null },
      select: { id: true, nom: true },
      orderBy: { nom: 'asc' },
    });
  }

  async creer(dto: CreerCategorieDto): Promise<CategorieResponseDto> {
    try {
      return await this.prisma.categorie.create({
        data: { nom: dto.nom },
        select: { id: true, nom: true },
      });
    } catch (error) {
      if (estErreurPrisma(error, 'P2002')) {
        throw new ConflictException('Cette catégorie existe déjà');
      }
      throw error;
    }
  }

  async modifier(
    id: number,
    dto: MettreAJourCategorieDto,
  ): Promise<CategorieResponseDto> {
    await this.verifierExistence(id);
    if (dto.nom === undefined) {
      return this.trouver(id);
    }
    try {
      return await this.prisma.categorie.update({
        where: { id },
        data: { nom: dto.nom },
        select: { id: true, nom: true },
      });
    } catch (error) {
      if (estErreurPrisma(error, 'P2002')) {
        throw new ConflictException('Cette catégorie existe déjà');
      }
      if (estErreurPrisma(error, 'P2025')) {
        throw new NotFoundException('Catégorie introuvable');
      }
      throw error;
    }
  }

  async supprimer(id: number): Promise<void> {
    await this.verifierExistence(id);
    await this.prisma.$transaction([
      this.prisma.recetteCategorie.updateMany({
        where: { categorieId: id, deletedAt: null },
        data: { deletedAt: new Date() },
      }),
      this.prisma.categorie.update({
        where: { id },
        data: { deletedAt: new Date() },
      }),
    ]);
  }

  private async trouver(id: number): Promise<CategorieResponseDto> {
    const categorie = await this.prisma.categorie.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, nom: true },
    });
    if (!categorie) {
      throw new NotFoundException('Catégorie introuvable');
    }
    return categorie;
  }

  private async verifierExistence(id: number): Promise<void> {
    const categorie = await this.prisma.categorie.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!categorie) {
      throw new NotFoundException('Catégorie introuvable');
    }
  }
}
