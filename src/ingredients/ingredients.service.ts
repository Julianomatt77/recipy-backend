import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { estErreurPrisma } from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreerIngredientDto } from './dto/creer-ingredient.dto.js';
import type { IngredientRefResponseDto } from './dto/ingredient-response.dto.js';
import type { ListerIngredientsDto } from './dto/lister-ingredients.dto.js';
import type { MettreAJourIngredientDto } from './dto/mettre-a-jour-ingredient.dto.js';

@Injectable()
export class IngredientsService {
  constructor(private readonly prisma: PrismaService) {}

  async lister(
    dto: ListerIngredientsDto = {},
  ): Promise<IngredientRefResponseDto[]> {
    const where: Prisma.IngredientWhereInput = { deletedAt: null };
    const recherche = dto.recherche?.trim();
    if (recherche) {
      where.nom = { contains: recherche };
    }

    return this.prisma.ingredient.findMany({
      where,
      select: { id: true, nom: true },
      orderBy: { nom: 'asc' },
      ...(dto.limit !== undefined && { take: dto.limit }),
    });
  }

  async creer(dto: CreerIngredientDto): Promise<IngredientRefResponseDto> {
    try {
      return await this.prisma.ingredient.create({
        data: { nom: dto.nom },
        select: { id: true, nom: true },
      });
    } catch (error) {
      if (estErreurPrisma(error, 'P2002')) {
        throw new ConflictException('Cet ingrédient existe déjà');
      }
      throw error;
    }
  }

  async modifier(
    id: number,
    dto: MettreAJourIngredientDto,
  ): Promise<IngredientRefResponseDto> {
    await this.verifierExistence(id);
    if (dto.nom === undefined) {
      return this.trouver(id);
    }
    try {
      return await this.prisma.ingredient.update({
        where: { id },
        data: { nom: dto.nom },
        select: { id: true, nom: true },
      });
    } catch (error) {
      if (estErreurPrisma(error, 'P2002')) {
        throw new ConflictException('Cet ingrédient existe déjà');
      }
      if (estErreurPrisma(error, 'P2025')) {
        throw new NotFoundException('Ingrédient introuvable');
      }
      throw error;
    }
  }

  async supprimer(id: number): Promise<void> {
    await this.verifierExistence(id);
    const maintenant = new Date();
    await this.prisma.$transaction([
      this.prisma.recetteIngredient.updateMany({
        where: { ingredientId: id, deletedAt: null },
        data: { deletedAt: maintenant },
      }),
      this.prisma.ingredient.update({
        where: { id },
        data: { deletedAt: maintenant },
      }),
    ]);
  }

  private async trouver(id: number): Promise<IngredientRefResponseDto> {
    const ingredient = await this.prisma.ingredient.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, nom: true },
    });
    if (!ingredient) {
      throw new NotFoundException('Ingrédient introuvable');
    }
    return ingredient;
  }

  private async verifierExistence(id: number): Promise<void> {
    const ingredient = await this.prisma.ingredient.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!ingredient) {
      throw new NotFoundException('Ingrédient introuvable');
    }
  }
}
