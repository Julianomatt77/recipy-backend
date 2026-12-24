import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { RecetteGroupee, RecetteParsee } from './import-parser.js';

export type CacheImport = {
  categories: Map<string, number>;
  ingredients: Map<string, number>;
};
const cachesParClient = new WeakMap<PrismaClient, CacheImport>();

/**
 * Les identifiants sont publiés dans le cache uniquement après le commit.
 * Un rollback ne laisse donc aucun identifiant non validé dans le cache.
 */
export async function importerRecette(
  prisma: PrismaClient,
  groupe: RecetteGroupee,
  recette: RecetteParsee,
  photos: Map<string, string>,
  cachePartage?: CacheImport,
): Promise<'creee' | 'miseAJour'> {
  const etapes = recette.etapes.map((etape) => ({
    ordre: etape.ordre,
    section: etape.section,
    instruction: etape.instruction,
    photos: etape.photos.map((chemin, index) => {
      const url = photos.get(chemin);
      if (!url) throw new Error(`Photo non préparée : ${chemin}`);
      return { ordre: index + 1, url };
    }),
  }));
  const photo = etapes.flatMap((etape) => etape.photos).at(-1)?.url ?? null;

  const caches = cachePartage ??
    cachesParClient.get(prisma) ?? {
      categories: new Map<string, number>(),
      ingredients: new Map<string, number>(),
    };
  const resultat = await prisma.$transaction(
    async (tx) => {
      const categories = new Map<string, number>();
      const ingredients = new Map<string, number>();
      const source =
        (await tx.source.findFirst({
          where: { url: groupe.sourceUrl, deletedAt: null },
          orderBy: { id: 'asc' },
          select: { id: true },
        })) ??
        (await tx.source.create({
          data: {
            type: 'SITE',
            nom: 'Académie du Goût',
            url: groupe.sourceUrl,
          },
          select: { id: true },
        }));

      for (const nom of new Set(groupe.categories.map((nom) => nom.trim()))) {
        if (!nom) throw new Error('Catégorie vide');
        const idCache = caches.categories.get(nom);
        if (idCache !== undefined) {
          categories.set(nom, idCache);
          continue;
        }
        const existante = await tx.categorie.findUnique({
          where: { nom },
          select: { id: true, deletedAt: true },
        });
        if (existante?.deletedAt)
          throw new Error(`Catégorie supprimée : ${nom}`);
        const categorie =
          existante ??
          (await tx.categorie.create({ data: { nom }, select: { id: true } }));
        categories.set(nom, categorie.id);
      }

      const lignes = [];
      for (const ingredient of recette.ingredients) {
        const nom = ingredient.nom.trim().toLocaleLowerCase('fr');
        if (!nom) throw new Error('Ingrédient vide');
        let id = ingredients.get(nom) ?? caches.ingredients.get(nom);
        if (id === undefined) {
          const existant = await tx.ingredient.findUnique({
            where: { nom },
            select: { id: true, deletedAt: true },
          });
          if (existant?.deletedAt)
            throw new Error(`Ingrédient supprimé : ${nom}`);
          const reference =
            existant ??
            (await tx.ingredient.create({
              data: { nom },
              select: { id: true },
            }));
          id = reference.id;
        }
        ingredients.set(nom, id);
        lignes.push({
          ingredientId: id,
          ordre: ingredient.ordre,
          section: ingredient.section,
          quantite: ingredient.quantite,
          unite: ingredient.unite,
          texteBrut: ingredient.texteBrut,
        });
      }

      const ancienne = await tx.recette.findUnique({
        where: { slug: groupe.slug },
        select: { id: true },
      });
      const donnees = {
        titre: groupe.titre,
        nbPersonnes: recette.nbPersonnes,
        photo,
        sourceId: source.id,
        deletedAt: null,
      };
      const enregistree = ancienne
        ? await tx.recette.update({
            where: { id: ancienne.id },
            data: donnees,
            select: { id: true },
          })
        : await tx.recette.create({
            data: { slug: groupe.slug, ...donnees },
            select: { id: true },
          });
      const recetteId = enregistree.id;

      if (ancienne) {
        const deletedAt = new Date();
        await tx.recetteCategorie.updateMany({
          where: { recetteId, deletedAt: null },
          data: { deletedAt },
        });
        await tx.recetteIngredient.updateMany({
          where: { recetteId, deletedAt: null },
          data: { deletedAt },
        });
        await tx.etapePhoto.updateMany({
          where: { etape: { recetteId }, deletedAt: null },
          data: { deletedAt },
        });
        await tx.etape.updateMany({
          where: { recetteId, deletedAt: null },
          data: { deletedAt },
        });
      }

      for (const categorieId of new Set(categories.values())) {
        await tx.recetteCategorie.upsert({
          where: { recetteId_categorieId: { recetteId, categorieId } },
          create: { recetteId, categorieId },
          update: { deletedAt: null },
        });
      }
      if (lignes.length)
        await tx.recetteIngredient.createMany({
          data: lignes.map((ligne) => ({ recetteId, ...ligne })),
        });
      for (const etape of etapes) {
        await tx.etape.create({
          data: {
            recetteId,
            ordre: etape.ordre,
            section: etape.section,
            instruction: etape.instruction,
            photos: { create: etape.photos },
          },
        });
      }
      return {
        statut: ancienne ? ('miseAJour' as const) : ('creee' as const),
        categories,
        ingredients,
      };
    },
    { timeout: 30000 },
  );
  for (const [nom, id] of resultat.categories) caches.categories.set(nom, id);
  for (const [nom, id] of resultat.ingredients) caches.ingredients.set(nom, id);
  if (!cachePartage) cachesParClient.set(prisma, caches);
  return resultat.statut;
}
