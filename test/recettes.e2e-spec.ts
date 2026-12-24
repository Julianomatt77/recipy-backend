import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  creerAppTest,
  entetesAuth,
  mockAnnuaire,
  viderBase,
} from './e2e-utils.js';

describe('Recettes (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const dossierUploads = process.env.UPLOAD_DIR as string;

  beforeAll(async () => {
    app = await creerAppTest();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    mockAnnuaire(true);
    await viderBase(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  async function creerCategorie(nom: string) {
    const reponse = await request(app.getHttpServer())
      .post('/categories')
      .set(entetesAuth())
      .send({ nom })
      .expect(201);
    return reponse.body as { id: number; nom: string };
  }

  async function creerIngredient(nom: string) {
    const reponse = await request(app.getHttpServer())
      .post('/ingredients')
      .set(entetesAuth())
      .send({ nom })
      .expect(201);
    return reponse.body as { id: number; nom: string };
  }

  async function creerSource() {
    const reponse = await request(app.getHttpServer())
      .post('/sources')
      .set(entetesAuth())
      .send({ type: 'SITE', nom: 'Exemple', url: 'https://exemple.fr' })
      .expect(201);
    return reponse.body as { id: number };
  }

  it('crée une recette minimale et valide les champs', async () => {
    const reponse = await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({ titre: 'Tarte aux pommes à la cannelle' })
      .expect(201);

    expect(reponse.body).toMatchObject({
      slug: 'tarte-aux-pommes-a-la-cannelle',
      titre: 'Tarte aux pommes à la cannelle',
      description: null,
      nbPersonnes: null,
      source: null,
      ingredients: [],
      etapes: [],
      variantes: [],
      categories: [],
    });
    expect(new Date(reponse.body.createdAt).toISOString()).toBe(
      reponse.body.createdAt,
    );
    expect(new Date(reponse.body.updatedAt).toISOString()).toBe(
      reponse.body.updatedAt,
    );

    await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({})
      .expect(400);
    await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({ titre: 'Tarte', champInconnu: 1 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({
        titre: 'Tarte',
        ingredients: [{ ingredientId: 1, texteBrut: '1 pincée', quantite: -1 }],
      })
      .expect(400);
  });

  it('crée une recette complète avec collections et références', async () => {
    const categorie1 = await creerCategorie('Desserts');
    const categorie2 = await creerCategorie('Pâtisserie');
    const farine = await creerIngredient('Farine');
    const sel = await creerIngredient('Sel');
    const source = await creerSource();

    const reponse = await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({
        titre: 'Gâteau complet',
        description: 'Un bon gâteau',
        nbPersonnes: 6,
        tempsPreparationMin: 20,
        tempsReposMin: 60,
        tempsCuissonMin: 30,
        temperatureFourC: 180,
        thermostat: 6,
        photo: '/uploads/photo.jpg',
        sourceId: source.id,
        categorieIds: [categorie2.id, categorie1.id],
        ingredients: [
          {
            ingredientId: farine.id,
            texteBrut: '200 g de farine',
            quantite: 200,
            unite: 'g',
          },
          { ingredientId: sel.id, texteBrut: '1 pincée' },
        ],
        etapes: [
          { instruction: 'Mélanger' },
          { ordre: 1, instruction: 'Cuire' },
        ],
        variantes: [{ nom: 'Chocolat', ajout: 'Ajouter 100 g de chocolat' }],
      })
      .expect(201);

    expect(
      reponse.body.ingredients.map((x: { ordre: number }) => x.ordre),
    ).toEqual([1, 2]);
    expect(reponse.body.ingredients[0]).toMatchObject({
      ingredientId: farine.id,
      nom: 'Farine',
      quantite: 200,
    });
    expect(
      reponse.body.etapes.map((x: { instruction: string }) => x.instruction),
    ).toEqual(['Mélanger', 'Cuire']);
    expect(reponse.body.variantes).toHaveLength(1);
    expect(reponse.body.source).toMatchObject({
      id: source.id,
      nom: 'Exemple',
    });
    expect(reponse.body.categories.map((x: { nom: string }) => x.nom)).toEqual([
      'Desserts',
      'Pâtisserie',
    ]);

    await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({ titre: 'Gâteau complet' })
      .expect(409);
    await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({ titre: 'Autre', slug: 'gâteau-complet' })
      .expect(409);
    await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({ titre: 'Autre', sourceId: 99999 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({ titre: 'Autre', categorieIds: [99999] })
      .expect(400);
    await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({
        titre: 'Autre',
        ingredients: [{ ingredientId: 99999, texteBrut: 'Inconnu' }],
      })
      .expect(400);
  });

  it('expose le détail par id et par slug', async () => {
    const creation = await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({ titre: 'Tarte' })
      .expect(201);

    const parId = await request(app.getHttpServer())
      .get(`/recettes/${creation.body.id}`)
      .set(entetesAuth())
      .expect(200);
    expect(parId.body).toEqual(creation.body);

    const parSlug = await request(app.getHttpServer())
      .get('/recettes/slug/tarte')
      .set(entetesAuth())
      .expect(200);
    expect(parSlug.body).toEqual(creation.body);

    await request(app.getHttpServer())
      .get('/recettes/99999')
      .set(entetesAuth())
      .expect(404);
    await request(app.getHttpServer())
      .get('/recettes/slug/inconnu')
      .set(entetesAuth())
      .expect(404);
  });

  it('liste, filtre par catégorie, recherche et pagine', async () => {
    const categorie1 = await creerCategorie('Chocolat');
    const categorie2 = await creerCategorie('Tartes');
    const farine = await creerIngredient('farine');
    const chocolatNoir = await creerIngredient('chocolat noir');

    const recetteA = await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({
        titre: 'Moelleux',
        description: 'Gâteau au chocolat',
        categorieIds: [categorie1.id],
        ingredients: [{ ingredientId: farine.id, texteBrut: '100 g' }],
      })
      .expect(201);
    await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({
        titre: 'Tarte',
        categorieIds: [categorie2.id],
        ingredients: [{ ingredientId: chocolatNoir.id, texteBrut: '50 g' }],
      })
      .expect(201);

    const liste = await request(app.getHttpServer())
      .get('/recettes')
      .set(entetesAuth())
      .expect(200);
    expect(liste.body).toMatchObject({
      total: 2,
      page: 1,
      limit: 20,
      totalPages: 1,
    });
    expect(liste.body.items).toHaveLength(2);
    expect(liste.body.items[0]).not.toHaveProperty('ingredients');
    expect(liste.body.items[0]).not.toHaveProperty('etapes');
    expect(liste.body.items[0]).not.toHaveProperty('variantes');

    const parCategorie = await request(app.getHttpServer())
      .get(`/recettes?categorieId=${categorie1.id}`)
      .set(entetesAuth())
      .expect(200);
    expect(parCategorie.body.total).toBe(1);
    expect(parCategorie.body.items[0].id).toBe(recetteA.body.id);

    const parDescription = await request(app.getHttpServer())
      .get('/recettes?recherche=chocolat')
      .set(entetesAuth())
      .expect(200);
    expect(parDescription.body.total).toBe(2);
    expect(
      parDescription.body.items.map((x: { id: number }) => x.id),
    ).toContain(recetteA.body.id);

    const parIngredient = await request(app.getHttpServer())
      .get('/recettes?recherche=noir')
      .set(entetesAuth())
      .expect(200);
    expect(parIngredient.body.total).toBe(1);
    expect(parIngredient.body.items[0].titre).toBe('Tarte');

    const page2 = await request(app.getHttpServer())
      .get('/recettes?page=2&limit=1')
      .set(entetesAuth())
      .expect(200);
    expect(page2.body).toMatchObject({
      total: 2,
      page: 2,
      limit: 1,
      totalPages: 2,
    });
    expect(page2.body.items).toHaveLength(1);

    await request(app.getHttpServer())
      .get('/recettes?page=0')
      .set(entetesAuth())
      .expect(400);
    await request(app.getHttpServer())
      .get('/recettes?limit=101')
      .set(entetesAuth())
      .expect(400);
  });

  it('modifie partiellement et remplace les collections', async () => {
    const categorie = await creerCategorie('Desserts');
    const ancien = await creerIngredient('Ancien');
    const nouveau = await creerIngredient('Nouveau');
    const creation = await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({
        titre: 'Tarte',
        description: 'Ancienne description',
        categorieIds: [categorie.id],
        ingredients: [{ ingredientId: ancien.id, texteBrut: '1' }],
      })
      .expect(201);

    const patch = await request(app.getHttpServer())
      .patch(`/recettes/${creation.body.id}`)
      .set(entetesAuth())
      .send({
        description: null,
        ingredients: [
          { ingredientId: nouveau.id, texteBrut: '1 c. à s. de nouveau' },
        ],
        categorieIds: [],
      })
      .expect(200);
    expect(patch.body.description).toBeNull();
    expect(patch.body.ingredients).toHaveLength(1);
    expect(patch.body.ingredients[0]).toMatchObject({
      ingredientId: nouveau.id,
      nom: 'Nouveau',
    });
    expect(patch.body.categories).toEqual([]);

    const patchTitre = await request(app.getHttpServer())
      .patch(`/recettes/${creation.body.id}`)
      .set(entetesAuth())
      .send({ titre: 'Nouveau titre' })
      .expect(200);
    expect(patchTitre.body.titre).toBe('Nouveau titre');
    expect(patchTitre.body.ingredients).toHaveLength(1);

    const patchCategories = await request(app.getHttpServer())
      .patch(`/recettes/${creation.body.id}`)
      .set(entetesAuth())
      .send({ categorieIds: [categorie.id] })
      .expect(200);
    expect(patchCategories.body.categories).toHaveLength(1);

    const patchNull = await request(app.getHttpServer())
      .patch(`/recettes/${creation.body.id}`)
      .set(entetesAuth())
      .send({ categorieIds: null })
      .expect(200);
    expect(patchNull.body.categories).toEqual([]);

    for (const corps of [
      { titre: null },
      { slug: null },
      { ingredients: null },
    ]) {
      await request(app.getHttpServer())
        .patch(`/recettes/${creation.body.id}`)
        .set(entetesAuth())
        .send(corps)
        .expect(400);
    }

    await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({ titre: 'Autre', slug: 'autre' })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/recettes/${creation.body.id}`)
      .set(entetesAuth())
      .send({ slug: 'autre' })
      .expect(409);
    await request(app.getHttpServer())
      .patch('/recettes/99999')
      .set(entetesAuth())
      .send({ titre: 'X' })
      .expect(404);
  });

  it('nettoie les photos orphelines en respectant les photos partagées', async () => {
    writeFileSync(join(dossierUploads, 'partage.png'), 'photo');
    writeFileSync(join(dossierUploads, 'seule.png'), 'photo');

    const premiere = await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({ titre: 'Première', photo: '/uploads/partage.png' })
      .expect(201);
    const seconde = await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({ titre: 'Seconde', photo: '/uploads/partage.png' })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/recettes/${premiere.body.id}`)
      .set(entetesAuth())
      .expect(204);
    expect(existsSync(join(dossierUploads, 'partage.png'))).toBe(true);

    await request(app.getHttpServer())
      .delete(`/recettes/${seconde.body.id}`)
      .set(entetesAuth())
      .expect(204);
    expect(existsSync(join(dossierUploads, 'partage.png'))).toBe(false);

    const seule = await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({ titre: 'Seule', photo: '/uploads/seule.png' })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/recettes/${seule.body.id}`)
      .set(entetesAuth())
      .send({ photo: null })
      .expect(200);
    expect(existsSync(join(dossierUploads, 'seule.png'))).toBe(false);

    await request(app.getHttpServer())
      .delete(`/recettes/${seule.body.id}`)
      .set(entetesAuth())
      .expect(204);
    await request(app.getHttpServer())
      .get(`/recettes/${seule.body.id}`)
      .set(entetesAuth())
      .expect(404);

    const supprimee = await prisma.recette.findUnique({
      where: { id: seule.body.id },
    });
    expect(supprimee?.deletedAt).toBeInstanceOf(Date);
  });

  it('ordonne et nettoie les photos d’étapes encore ou non référencées', async () => {
    for (const nom of ['partage-etape.jpg', 'etape-seule.jpg', 'autre.jpg']) {
      writeFileSync(join(dossierUploads, nom), 'photo');
    }
    const creation = await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({
        titre: 'Photos étapes',
        photo: '/uploads/partage-etape.jpg',
        etapes: [
          {
            instruction: 'Cuire',
            photos: ['/uploads/partage-etape.jpg', '/uploads/etape-seule.jpg'],
          },
        ],
      })
      .expect(201);
    expect(creation.body.etapes[0].photos).toMatchObject([
      { ordre: 1, url: '/uploads/partage-etape.jpg' },
      { ordre: 2, url: '/uploads/etape-seule.jpg' },
    ]);

    await request(app.getHttpServer())
      .patch(`/recettes/${creation.body.id}`)
      .set(entetesAuth())
      .send({ etapes: [{ instruction: 'Servir' }] })
      .expect(200);
    expect(existsSync(join(dossierUploads, 'etape-seule.jpg'))).toBe(false);
    expect(existsSync(join(dossierUploads, 'partage-etape.jpg'))).toBe(true);

    await request(app.getHttpServer())
      .patch(`/recettes/${creation.body.id}`)
      .set(entetesAuth())
      .send({ photo: null })
      .expect(200);
    expect(existsSync(join(dossierUploads, 'partage-etape.jpg'))).toBe(false);

    const premiere = await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({
        titre: 'Première étape',
        etapes: [{ instruction: 'Cuire', photos: ['/uploads/autre.jpg'] }],
      })
      .expect(201);
    const seconde = await request(app.getHttpServer())
      .post('/recettes')
      .set(entetesAuth())
      .send({
        titre: 'Deuxième étape',
        etapes: [{ instruction: 'Cuire', photos: ['/uploads/autre.jpg'] }],
      })
      .expect(201);
    await request(app.getHttpServer())
      .delete(`/recettes/${premiere.body.id}`)
      .set(entetesAuth())
      .expect(204);
    expect(existsSync(join(dossierUploads, 'autre.jpg'))).toBe(true);
    expect(
      await prisma.etapePhoto.findFirst({
        where: { etapeId: premiere.body.etapes[0].id },
      }),
    ).toMatchObject({ deletedAt: expect.any(Date) });
    await request(app.getHttpServer())
      .delete(`/recettes/${seconde.body.id}`)
      .set(entetesAuth())
      .expect(204);
    expect(existsSync(join(dossierUploads, 'autre.jpg'))).toBe(false);
  });

  it('exige un JWT', async () => {
    await request(app.getHttpServer()).get('/recettes').expect(401);
  });
});
