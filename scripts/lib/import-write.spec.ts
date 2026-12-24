import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { RecetteGroupee, RecetteParsee } from './import-parser.js';
import { importerRecette } from './import-write.js';

const groupe: RecetteGroupee = {
  stem: 'tarte_42_2',
  nomBase: 'tarte',
  idExterne: '42',
  titre: 'Tarte',
  slug: 'tarte',
  sourceUrl: 'https://www.academiedugout.fr/recettes/tarte_42_2',
  categories: ['dessert'],
  cheminPdf: '/source/dessert/tarte_42_2.pdf',
};
const recette: RecetteParsee = {
  nbPersonnes: 4,
  ingredients: [
    {
      ordre: 1,
      section: null,
      quantite: 1,
      unite: null,
      nom: ' Pomme ',
      texteBrut: '1 pomme',
    },
    {
      ordre: 2,
      section: null,
      quantite: 2,
      unite: null,
      nom: 'pomme',
      texteBrut: '2 pommes',
    },
  ],
  etapes: [
    {
      ordre: 1,
      section: null,
      instruction: 'Cuire',
      photos: ['/tmp/a.jpg', '/tmp/b.jpg'],
    },
  ],
};
const photos = new Map([
  ['/tmp/a.jpg', '/uploads/a.jpg'],
  ['/tmp/b.jpg', '/uploads/b.jpg'],
]);

function simulation() {
  const tx = {
    source: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 1 }),
    },
    categorie: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 2 }),
    },
    ingredient: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 3 }),
    },
    recette: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 4 }),
      update: vi.fn().mockResolvedValue({ id: 4 }),
    },
    recetteCategorie: { updateMany: vi.fn(), upsert: vi.fn() },
    recetteIngredient: { updateMany: vi.fn(), createMany: vi.fn() },
    etapePhoto: { updateMany: vi.fn() },
    etape: { updateMany: vi.fn(), create: vi.fn() },
  };
  const prisma = {
    $transaction: vi.fn(
      async (fn: (transaction: typeof tx) => Promise<unknown>) => fn(tx),
    ),
  };
  return { tx, prisma, client: prisma as unknown as PrismaClient };
}

describe('importerRecette', () => {
  it('crée les références et les photos ordonnées dans une transaction', async () => {
    const { tx, prisma, client } = simulation();
    expect(await importerRecette(client, groupe, recette, photos)).toBe(
      'creee',
    );
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.ingredient.create).toHaveBeenCalledTimes(1);
    expect(tx.ingredient.create).toHaveBeenCalledWith({
      data: { nom: 'pomme' },
      select: { id: true },
    });
    expect(tx.recette.create).toHaveBeenCalledWith({
      data: {
        slug: 'tarte',
        titre: 'Tarte',
        nbPersonnes: 4,
        photo: '/uploads/b.jpg',
        sourceId: 1,
        deletedAt: null,
      },
      select: { id: true },
    });
    expect(tx.etape.create).toHaveBeenCalledWith({
      data: {
        recetteId: 4,
        ordre: 1,
        section: null,
        instruction: 'Cuire',
        photos: {
          create: [
            { ordre: 1, url: '/uploads/a.jpg' },
            { ordre: 2, url: '/uploads/b.jpg' },
          ],
        },
      },
    });
  });

  it('remplace les relations et réactive les liens de catégorie existants', async () => {
    const { tx, client } = simulation();
    tx.source.findFirst.mockResolvedValue({ id: 1 });
    tx.recette.findUnique.mockResolvedValue({ id: 4 });
    expect(await importerRecette(client, groupe, recette, photos)).toBe(
      'miseAJour',
    );
    expect(tx.source.create).not.toHaveBeenCalled();
    expect(tx.recette.update).toHaveBeenCalled();
    expect(tx.recetteCategorie.updateMany).toHaveBeenCalledWith({
      where: { recetteId: 4, deletedAt: null },
      data: { deletedAt: expect.any(Date) },
    });
    expect(tx.etapePhoto.updateMany).toHaveBeenCalledWith({
      where: { etape: { recetteId: 4 }, deletedAt: null },
      data: { deletedAt: expect.any(Date) },
    });
    expect(tx.recetteCategorie.upsert).toHaveBeenCalledWith({
      where: { recetteId_categorieId: { recetteId: 4, categorieId: 2 } },
      create: { recetteId: 4, categorieId: 2 },
      update: { deletedAt: null },
    });
  });

  it('rejette les photos non préparées avant toute écriture', async () => {
    const { prisma, client } = simulation();
    await expect(
      importerRecette(client, groupe, recette, new Map()),
    ).rejects.toThrow('Photo non préparée');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('ne réactive pas un ingrédient supprimé', async () => {
    const { tx, client } = simulation();
    tx.ingredient.findUnique.mockResolvedValue({
      id: 3,
      deletedAt: new Date(),
    });
    await expect(
      importerRecette(client, groupe, recette, photos),
    ).rejects.toThrow('Ingrédient supprimé');
    expect(tx.recette.create).not.toHaveBeenCalled();
  });

  it('ne met en cache les références qu’après une transaction réussie', async () => {
    const { tx, client } = simulation();
    const cache = {
      categories: new Map<string, number>(),
      ingredients: new Map<string, number>(),
    };
    tx.etape.create.mockRejectedValueOnce(new Error('Échec'));
    await expect(
      importerRecette(client, groupe, recette, photos, cache),
    ).rejects.toThrow('Échec');
    expect(cache.categories.size).toBe(0);
    expect(cache.ingredients.size).toBe(0);
    await importerRecette(client, groupe, recette, photos, cache);
    await importerRecette(client, groupe, recette, photos, cache);
    expect(tx.categorie.findUnique).toHaveBeenCalledTimes(2);
    expect(tx.ingredient.findUnique).toHaveBeenCalledTimes(2);
  });
});
