import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  creerAppTest,
  entetesAuth,
  mockAnnuaire,
  viderBase,
} from './e2e-utils.js';

describe('Ingrédients (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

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

  it('crée, liste, recherche, limite et modifie un ingrédient', async () => {
    const tomate = await request(app.getHttpServer())
      .post('/ingredients')
      .set(entetesAuth())
      .send({ nom: '  Tomate  ' })
      .expect(201);
    expect(tomate.body).toEqual({
      id: expect.any(Number),
      nom: 'Tomate',
    });

    await request(app.getHttpServer())
      .post('/ingredients')
      .set(entetesAuth())
      .send({ nom: 'Tomate cerise' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/ingredients')
      .set(entetesAuth())
      .send({ nom: 'Farine' })
      .expect(201);

    const tous = await request(app.getHttpServer())
      .get('/ingredients')
      .set(entetesAuth())
      .expect(200);
    expect(tous.body.map((x: { nom: string }) => x.nom)).toEqual([
      'Farine',
      'Tomate',
      'Tomate cerise',
    ]);

    const recherche = await request(app.getHttpServer())
      .get('/ingredients?recherche=tom')
      .set(entetesAuth())
      .expect(200);
    expect(recherche.body.map((x: { nom: string }) => x.nom)).toEqual([
      'Tomate',
      'Tomate cerise',
    ]);

    const limite = await request(app.getHttpServer())
      .get('/ingredients?recherche=tom&limit=1')
      .set(entetesAuth())
      .expect(200);
    expect(limite.body).toHaveLength(1);
    expect(limite.body[0].nom).toBe('Tomate');

    const modification = await request(app.getHttpServer())
      .patch(`/ingredients/${tomate.body.id}`)
      .set(entetesAuth())
      .send({ nom: 'Tomate rouge' })
      .expect(200);
    expect(modification.body).toEqual({
      id: tomate.body.id,
      nom: 'Tomate rouge',
    });
  });

  it('refuse un doublon en 409 et valide les entrées en 400', async () => {
    await request(app.getHttpServer())
      .post('/ingredients')
      .set(entetesAuth())
      .send({ nom: 'Farine' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/ingredients')
      .set(entetesAuth())
      .send({ nom: 'farine' })
      .expect(409);

    await request(app.getHttpServer())
      .post('/ingredients')
      .set(entetesAuth())
      .send({ nom: '   ' })
      .expect(400);

    await request(app.getHttpServer())
      .get('/ingredients?limit=0')
      .set(entetesAuth())
      .expect(400);
  });

  it('renvoie 404 pour un ingrédient inconnu', async () => {
    await request(app.getHttpServer())
      .patch('/ingredients/99999')
      .set(entetesAuth())
      .send({ nom: 'Inconnu' })
      .expect(404);

    await request(app.getHttpServer())
      .delete('/ingredients/99999')
      .set(entetesAuth())
      .expect(404);
  });

  it('supprime logiquement un ingrédient et les lignes de recettes liées', async () => {
    const ingredient = await request(app.getHttpServer())
      .post('/ingredients')
      .set(entetesAuth())
      .send({ nom: 'Sucre' })
      .expect(201);

    const recette = await prisma.recette.create({
      data: {
        slug: 'tarte-sucre',
        titre: 'Tarte sucre',
        ingredients: {
          create: {
            ingredientId: ingredient.body.id,
            ordre: 1,
            texteBrut: '50 g de sucre',
          },
        },
      },
    });

    await request(app.getHttpServer())
      .delete(`/ingredients/${ingredient.body.id}`)
      .set(entetesAuth())
      .expect(204);

    const recetteRestante = await prisma.recette.findUnique({
      where: { id: recette.id },
    });
    expect(recetteRestante).not.toBeNull();
    expect(
      await prisma.recetteIngredient.findMany({ where: { deletedAt: null } }),
    ).toEqual([]);

    const ingredientSupprime = await prisma.ingredient.findUnique({
      where: { id: ingredient.body.id },
    });
    expect(ingredientSupprime?.deletedAt).toBeInstanceOf(Date);

    const listeApresSuppression = await request(app.getHttpServer())
      .get('/ingredients')
      .set(entetesAuth())
      .expect(200);
    expect(listeApresSuppression.body).toEqual([]);
  });

  it('exige un JWT', async () => {
    await request(app.getHttpServer()).get('/ingredients').expect(401);
  });
});
