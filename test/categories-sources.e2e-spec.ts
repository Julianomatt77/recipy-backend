import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  creerAppTest,
  entetesAuth,
  mockAnnuaire,
  viderBase,
} from './e2e-utils.js';

describe('Catégories et sources (e2e)', () => {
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

  describe('Catégories', () => {
    it('crée, liste et modifie une catégorie', async () => {
      const creation = await request(app.getHttpServer())
        .post('/categories')
        .set(entetesAuth())
        .send({ nom: 'Desserts' })
        .expect(201);
      expect(creation.body).toEqual({
        id: expect.any(Number),
        nom: 'Desserts',
      });

      const liste = await request(app.getHttpServer())
        .get('/categories')
        .set(entetesAuth())
        .expect(200);
      expect(liste.body).toContainEqual(creation.body);

      const modification = await request(app.getHttpServer())
        .patch(`/categories/${creation.body.id}`)
        .set(entetesAuth())
        .send({ nom: 'Desserts glacés' })
        .expect(200);
      expect(modification.body).toEqual({
        id: creation.body.id,
        nom: 'Desserts glacés',
      });
    });

    it('refuse un doublon en 409', async () => {
      await request(app.getHttpServer())
        .post('/categories')
        .set(entetesAuth())
        .send({ nom: 'Desserts' })
        .expect(201);

      await request(app.getHttpServer())
        .post('/categories')
        .set(entetesAuth())
        .send({ nom: 'Desserts' })
        .expect(409);
    });

    it('refuse un nom vide ou absent en 400', async () => {
      await request(app.getHttpServer())
        .post('/categories')
        .set(entetesAuth())
        .send({ nom: '   ' })
        .expect(400);

      await request(app.getHttpServer())
        .post('/categories')
        .set(entetesAuth())
        .send({})
        .expect(400);
    });

    it('renvoie 404 pour une catégorie inconnue', async () => {
      await request(app.getHttpServer())
        .patch('/categories/99999')
        .set(entetesAuth())
        .send({ nom: 'Inconnue' })
        .expect(404);

      await request(app.getHttpServer())
        .delete('/categories/99999')
        .set(entetesAuth())
        .expect(404);
    });

    it('supprime une catégorie sans supprimer les recettes liées', async () => {
      const categorie = await request(app.getHttpServer())
        .post('/categories')
        .set(entetesAuth())
        .send({ nom: 'Desserts' })
        .expect(201);

      const recette = await prisma.recette.create({
        data: {
          slug: 'tarte-test',
          titre: 'Tarte test',
          categories: {
            create: { categorieId: categorie.body.id },
          },
        },
      });

      await request(app.getHttpServer())
        .delete(`/categories/${categorie.body.id}`)
        .set(entetesAuth())
        .expect(204);

      const recetteRestante = await prisma.recette.findUnique({
        where: { id: recette.id },
      });
      expect(recetteRestante).not.toBeNull();
      expect(await prisma.recetteCategorie.findMany()).toEqual([]);

      const categorieSupprimee = await prisma.categorie.findUnique({
        where: { id: categorie.body.id },
      });
      expect(categorieSupprimee).not.toBeNull();
      expect(categorieSupprimee?.deletedAt).toBeInstanceOf(Date);

      const listeApresSuppression = await request(app.getHttpServer())
        .get('/categories')
        .set(entetesAuth())
        .expect(200);
      expect(listeApresSuppression.body).toEqual([]);
    });

    it('exige un JWT', async () => {
      await request(app.getHttpServer()).get('/categories').expect(401);
    });
  });
});
