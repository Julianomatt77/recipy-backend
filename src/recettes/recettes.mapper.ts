import type { Prisma } from '../generated/prisma/client.js';
import type { CategorieResponseDto } from '../categories/dto/categorie-response.dto.js';
import type { SourceResponseDto } from '../sources/dto/source-response.dto.js';
import type {
  EtapeReponseDto,
  IngredientReponseDto,
  RecetteDetailDto,
  RecetteResumeDto,
  VarianteReponseDto,
} from './dto/recette-response.dto.js';

export const includeResume = {
  source: {
    select: {
      id: true,
      type: true,
      nom: true,
      url: true,
      page: true,
      credit: true,
    },
  },
  categories: {
    where: { deletedAt: null, categorie: { deletedAt: null } },
    include: { categorie: { select: { id: true, nom: true } } },
  },
} satisfies Prisma.RecetteInclude;

export const includeDetail = {
  ...includeResume,
  ingredients: {
    where: { deletedAt: null, ingredient: { deletedAt: null } },
    include: { ingredient: { select: { id: true, nom: true } } },
    orderBy: { ordre: 'asc' },
  },
  etapes: {
    where: { deletedAt: null },
    orderBy: { ordre: 'asc' },
    include: {
      photos: { where: { deletedAt: null }, orderBy: { ordre: 'asc' } },
    },
  },
  variantes: { where: { deletedAt: null }, orderBy: { id: 'asc' } },
} satisfies Prisma.RecetteInclude;

type RecetteResumeSource = Prisma.RecetteGetPayload<{
  include: typeof includeResume;
}>;
type RecetteDetailSource = Prisma.RecetteGetPayload<{
  include: typeof includeDetail;
}>;

function versSource(
  source: RecetteResumeSource['source'],
): SourceResponseDto | null {
  if (!source) return null;
  return {
    id: source.id,
    type: source.type,
    nom: source.nom,
    url: source.url,
    page: source.page,
    credit: source.credit,
  };
}

function versCategories(
  categories: RecetteResumeSource['categories'],
): CategorieResponseDto[] {
  return categories
    .map((lien) => ({ id: lien.categorie.id, nom: lien.categorie.nom }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

export function versRecetteResume(
  recette: RecetteResumeSource,
): RecetteResumeDto {
  return {
    id: recette.id,
    slug: recette.slug,
    titre: recette.titre,
    description: recette.description,
    nbPersonnes: recette.nbPersonnes,
    tempsPreparationMin: recette.tempsPreparationMin,
    tempsReposMin: recette.tempsReposMin,
    tempsReposTexte: recette.tempsReposTexte,
    tempsCuissonMin: recette.tempsCuissonMin,
    tempsCuissonTexte: recette.tempsCuissonTexte,
    temperatureFourC: recette.temperatureFourC,
    thermostat: recette.thermostat,
    photo: recette.photo,
    sourceId: recette.sourceId,
    source: versSource(recette.source),
    categories: versCategories(recette.categories),
    createdAt: recette.createdAt.toISOString(),
    updatedAt: recette.updatedAt.toISOString(),
  };
}

export function versRecetteDetail(
  recette: RecetteDetailSource,
): RecetteDetailDto {
  const ingredients: IngredientReponseDto[] = recette.ingredients.map((x) => ({
    id: x.id,
    ingredientId: x.ingredientId,
    ordre: x.ordre,
    section: x.section,
    quantite: x.quantite === null ? null : Number(x.quantite),
    unite: x.unite,
    nom: x.ingredient.nom,
    texteBrut: x.texteBrut,
  }));
  const etapes: EtapeReponseDto[] = recette.etapes.map((x) => ({
    id: x.id,
    ordre: x.ordre,
    section: x.section,
    instruction: x.instruction,
    photos: x.photos.map((p) => ({ id: p.id, ordre: p.ordre, url: p.url })),
  }));
  const variantes: VarianteReponseDto[] = recette.variantes.map((x) => ({
    id: x.id,
    nom: x.nom,
    ajout: x.ajout,
  }));
  return {
    ...versRecetteResume(recette),
    ingredients,
    etapes,
    variantes,
  };
}
