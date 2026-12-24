import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { unlink } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import type { Prisma } from '../generated/prisma/client.js';
import { resoudreDossierUploads } from '../photos/upload-dir.js';
import { estErreurPrisma } from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreerRecetteDto } from './dto/creer-recette.dto.js';
import type { ListerRecettesDto } from './dto/lister-recettes.dto.js';
import type { MettreAJourRecetteDto } from './dto/mettre-a-jour-recette.dto.js';
import type {
  RecetteDetailDto,
  RecetteListeDto,
} from './dto/recette-response.dto.js';
import {
  includeDetail,
  includeResume,
  versRecetteDetail,
  versRecetteResume,
} from './recettes.mapper.js';
import { genererSlug } from './slug.js';

@Injectable()
export class RecettesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async lister(dto: ListerRecettesDto): Promise<RecetteListeDto> {
    const where: Prisma.RecetteWhereInput = { deletedAt: null };
    const recherche = dto.recherche?.trim();
    if (recherche) {
      where.OR = [
        { titre: { contains: recherche } },
        { description: { contains: recherche } },
        {
          ingredients: {
            some: {
              deletedAt: null,
              ingredient: { deletedAt: null, nom: { contains: recherche } },
            },
          },
        },
      ];
    }
    if (dto.categorieId !== undefined) {
      where.categories = {
        some: {
          categorieId: dto.categorieId,
          deletedAt: null,
          categorie: { deletedAt: null },
        },
      };
    }

    const [total, recettes] = await this.prisma.$transaction([
      this.prisma.recette.count({ where }),
      this.prisma.recette.findMany({
        where,
        include: includeResume,
        orderBy: { titre: 'asc' },
        skip: (dto.page - 1) * dto.limit,
        take: dto.limit,
      }),
    ]);

    return {
      items: recettes.map(versRecetteResume),
      total,
      page: dto.page,
      limit: dto.limit,
      totalPages: Math.ceil(total / dto.limit),
    };
  }

  async trouver(id: number): Promise<RecetteDetailDto> {
    const recette = await this.prisma.recette.findFirst({
      where: { id, deletedAt: null },
      include: includeDetail,
    });
    if (!recette) {
      throw new NotFoundException('Recette introuvable');
    }
    return versRecetteDetail(recette);
  }

  async trouverParSlug(slug: string): Promise<RecetteDetailDto> {
    const recette = await this.prisma.recette.findFirst({
      where: { slug, deletedAt: null },
      include: includeDetail,
    });
    if (!recette) {
      throw new NotFoundException('Recette introuvable');
    }
    return versRecetteDetail(recette);
  }

  async creer(dto: CreerRecetteDto): Promise<RecetteDetailDto> {
    const slug = dto.slug ?? genererSlug(dto.titre);
    await this.verifierReferences(
      dto.sourceId,
      dto.categorieIds,
      dto.ingredients?.map((x) => x.ingredientId),
    );

    try {
      const recette = await this.prisma.recette.create({
        data: {
          slug,
          titre: dto.titre,
          description: dto.description ?? null,
          nbPersonnes: dto.nbPersonnes ?? null,
          tempsPreparationMin: dto.tempsPreparationMin ?? null,
          tempsReposMin: dto.tempsReposMin ?? null,
          tempsReposTexte: dto.tempsReposTexte ?? null,
          tempsCuissonMin: dto.tempsCuissonMin ?? null,
          tempsCuissonTexte: dto.tempsCuissonTexte ?? null,
          temperatureFourC: dto.temperatureFourC ?? null,
          thermostat: dto.thermostat ?? null,
          photo: dto.photo ?? null,
          sourceId: dto.sourceId ?? null,
          categories: {
            create: (dto.categorieIds ?? []).map((categorieId) => ({
              categorieId,
            })),
          },
          ingredients: {
            create: (dto.ingredients ?? []).map((x, index) => ({
              ingredientId: x.ingredientId,
              ordre: x.ordre ?? index + 1,
              section: x.section ?? null,
              quantite: x.quantite ?? null,
              unite: x.unite ?? null,
              texteBrut: x.texteBrut ?? null,
            })),
          },
          etapes: {
            create: (dto.etapes ?? []).map((x, index) => ({
              ordre: x.ordre ?? index + 1,
              section: x.section ?? null,
              instruction: x.instruction,
              photos: {
                create: (x.photos ?? []).map((url, photoIndex) => ({
                  ordre: photoIndex + 1,
                  url,
                })),
              },
            })),
          },
          variantes: {
            create: (dto.variantes ?? []).map((x) => ({
              nom: x.nom,
              ajout: x.ajout,
            })),
          },
        },
        include: includeDetail,
      });
      return versRecetteDetail(recette);
    } catch (error) {
      if (estErreurPrisma(error, 'P2002')) {
        throw new ConflictException('Ce slug existe déjà');
      }
      throw error;
    }
  }

  async modifier(
    id: number,
    dto: MettreAJourRecetteDto,
  ): Promise<RecetteDetailDto> {
    const ancienne = await this.prisma.recette.findFirst({
      where: { id, deletedAt: null },
    });
    if (!ancienne) {
      throw new NotFoundException('Recette introuvable');
    }
    await this.verifierReferences(
      dto.sourceId,
      dto.categorieIds,
      dto.ingredients?.map((x) => x.ingredientId),
    );

    const anciennesPhotos =
      dto.etapes !== undefined ? await this.listerPhotosEtapes(id) : [];

    const data: Prisma.RecetteUncheckedUpdateInput = {
      ...(dto.titre !== undefined && { titre: dto.titre }),
      ...(dto.slug !== undefined && { slug: dto.slug }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.nbPersonnes !== undefined && { nbPersonnes: dto.nbPersonnes }),
      ...(dto.tempsPreparationMin !== undefined && {
        tempsPreparationMin: dto.tempsPreparationMin,
      }),
      ...(dto.tempsReposMin !== undefined && {
        tempsReposMin: dto.tempsReposMin,
      }),
      ...(dto.tempsReposTexte !== undefined && {
        tempsReposTexte: dto.tempsReposTexte,
      }),
      ...(dto.tempsCuissonMin !== undefined && {
        tempsCuissonMin: dto.tempsCuissonMin,
      }),
      ...(dto.tempsCuissonTexte !== undefined && {
        tempsCuissonTexte: dto.tempsCuissonTexte,
      }),
      ...(dto.temperatureFourC !== undefined && {
        temperatureFourC: dto.temperatureFourC,
      }),
      ...(dto.thermostat !== undefined && { thermostat: dto.thermostat }),
      ...(dto.photo !== undefined && { photo: dto.photo }),
      ...(dto.sourceId !== undefined && { sourceId: dto.sourceId }),
    };

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.recette.update({ where: { id }, data });
        const maintenant = new Date();

        if (dto.ingredients !== undefined) {
          await tx.recetteIngredient.updateMany({
            where: { recetteId: id, deletedAt: null },
            data: { deletedAt: maintenant },
          });
          if (dto.ingredients.length > 0) {
            await tx.recetteIngredient.createMany({
              data: dto.ingredients.map((x, index) => ({
                recetteId: id,
                ingredientId: x.ingredientId,
                ordre: x.ordre ?? index + 1,
                section: x.section ?? null,
                quantite: x.quantite ?? null,
                unite: x.unite ?? null,
                texteBrut: x.texteBrut ?? null,
              })),
            });
          }
        }

        if (dto.etapes !== undefined) {
          await tx.etapePhoto.updateMany({
            where: { etape: { recetteId: id }, deletedAt: null },
            data: { deletedAt: maintenant },
          });
          await tx.etape.updateMany({
            where: { recetteId: id, deletedAt: null },
            data: { deletedAt: maintenant },
          });
          for (const [index, x] of dto.etapes.entries()) {
            await tx.etape.create({
              data: {
                recetteId: id,
                ordre: x.ordre ?? index + 1,
                section: x.section ?? null,
                instruction: x.instruction,
                photos: {
                  create: (x.photos ?? []).map((url, photoIndex) => ({
                    ordre: photoIndex + 1,
                    url,
                  })),
                },
              },
            });
          }
        }

        if (dto.variantes !== undefined) {
          await tx.variante.updateMany({
            where: { recetteId: id, deletedAt: null },
            data: { deletedAt: maintenant },
          });
          if (dto.variantes.length > 0) {
            await tx.variante.createMany({
              data: dto.variantes.map((x) => ({
                recetteId: id,
                nom: x.nom,
                ajout: x.ajout,
              })),
            });
          }
        }

        if (dto.categorieIds !== undefined) {
          await tx.recetteCategorie.updateMany({
            where: { recetteId: id, deletedAt: null },
            data: { deletedAt: maintenant },
          });
          for (const categorieId of dto.categorieIds ?? []) {
            const existant = await tx.recetteCategorie.findUnique({
              where: { recetteId_categorieId: { recetteId: id, categorieId } },
            });
            if (existant) {
              await tx.recetteCategorie.update({
                where: {
                  recetteId_categorieId: { recetteId: id, categorieId },
                },
                data: { deletedAt: null },
              });
            } else {
              await tx.recetteCategorie.create({
                data: { recetteId: id, categorieId },
              });
            }
          }
        }
      });
    } catch (error) {
      if (estErreurPrisma(error, 'P2002')) {
        throw new ConflictException('Ce slug existe déjà');
      }
      if (estErreurPrisma(error, 'P2025')) {
        throw new NotFoundException('Recette introuvable');
      }
      throw error;
    }

    if (
      dto.photo !== undefined &&
      ancienne.photo &&
      ancienne.photo !== dto.photo
    ) {
      await this.nettoyerPhotoSiOrpheline(ancienne.photo);
    }
    for (const photo of new Set(anciennesPhotos)) {
      await this.nettoyerPhotoSiOrpheline(photo);
    }
    return this.trouver(id);
  }

  async supprimer(id: number): Promise<void> {
    const recette = await this.prisma.recette.findFirst({
      where: { id, deletedAt: null },
    });
    if (!recette) {
      throw new NotFoundException('Recette introuvable');
    }
    const maintenant = new Date();
    const photosEtapes = await this.listerPhotosEtapes(id);
    await this.prisma.$transaction([
      this.prisma.recetteIngredient.updateMany({
        where: { recetteId: id, deletedAt: null },
        data: { deletedAt: maintenant },
      }),
      this.prisma.etape.updateMany({
        where: { recetteId: id, deletedAt: null },
        data: { deletedAt: maintenant },
      }),
      this.prisma.etapePhoto.updateMany({
        where: { etape: { recetteId: id }, deletedAt: null },
        data: { deletedAt: maintenant },
      }),
      this.prisma.variante.updateMany({
        where: { recetteId: id, deletedAt: null },
        data: { deletedAt: maintenant },
      }),
      this.prisma.recetteCategorie.updateMany({
        where: { recetteId: id, deletedAt: null },
        data: { deletedAt: maintenant },
      }),
      this.prisma.recette.update({
        where: { id },
        data: { deletedAt: maintenant },
      }),
    ]);
    await this.nettoyerPhotoSiOrpheline(recette.photo);
    for (const photo of new Set(photosEtapes)) {
      await this.nettoyerPhotoSiOrpheline(photo);
    }
  }

  private async listerPhotosEtapes(id: number): Promise<string[]> {
    const photos = await this.prisma.etapePhoto.findMany({
      where: { etape: { recetteId: id }, deletedAt: null },
      select: { url: true },
    });
    return photos.map((photo) => photo.url);
  }

  private async verifierReferences(
    sourceId: number | null | undefined,
    categorieIds: number[] | null | undefined,
    ingredientIds?: number[],
  ): Promise<void> {
    if (sourceId !== undefined && sourceId !== null) {
      const source = await this.prisma.source.findFirst({
        where: { id: sourceId, deletedAt: null },
        select: { id: true },
      });
      if (!source) {
        throw new BadRequestException('Source introuvable');
      }
    }
    if (categorieIds !== undefined && categorieIds !== null) {
      const ids = [...new Set(categorieIds)];
      if (ids.length > 0) {
        const categories = await this.prisma.categorie.findMany({
          where: { id: { in: ids }, deletedAt: null },
          select: { id: true },
        });
        if (categories.length !== ids.length) {
          throw new BadRequestException('Catégorie introuvable');
        }
      }
    }
    if (ingredientIds !== undefined) {
      const ids = [...new Set(ingredientIds)];
      if (ids.length > 0) {
        const ingredients = await this.prisma.ingredient.findMany({
          where: { id: { in: ids }, deletedAt: null },
          select: { id: true },
        });
        if (ingredients.length !== ids.length) {
          throw new BadRequestException('Ingrédient introuvable');
        }
      }
    }
  }

  private async nettoyerPhotoSiOrpheline(photo: string | null): Promise<void> {
    if (!photo || !photo.startsWith('/uploads/')) return;
    const [recettes, etapes] = await Promise.all([
      this.prisma.recette.count({ where: { photo, deletedAt: null } }),
      this.prisma.etapePhoto.count({ where: { url: photo, deletedAt: null } }),
    ]);
    if (recettes + etapes > 0) return;

    const dossier = resolve(resoudreDossierUploads(this.config));
    const chemin = resolve(dossier, basename(photo));
    if (dirname(chemin) !== dossier) return;
    try {
      await unlink(chemin);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}
