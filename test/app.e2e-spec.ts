import { rmSync } from 'node:fs';
import type { INestApplication } from '@nestjs/common';
import { NodeAdapter } from '@nestjs/platform-node';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configurerApplication } from './../src/app.setup.js';

describe('Application (e2e)', () => {
  let app: INestApplication;
  const dossierUploads = process.env.UPLOAD_DIR as string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication(new NodeAdapter());
    configurerApplication(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    rmSync(dossierUploads, { recursive: true, force: true });
  });

  it('sert la documentation Swagger', async () => {
    await request(app.getHttpServer()).get('/docs').expect(200);
    const document = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    expect(document.body.info.title).toBe('Recipy API');

    const schemas = document.body.components.schemas;
    expect(schemas.RecetteDetailDto.properties.tempsReposMin).toMatchObject({
      type: 'number',
      nullable: true,
    });
    expect(schemas.RecetteDetailDto.properties.tempsReposTexte).toMatchObject({
      type: 'string',
      nullable: true,
    });
    expect(schemas.IngredientReponseDto.properties.quantite).toMatchObject({
      type: 'number',
      nullable: true,
    });
    expect(schemas.SourceResponseDto.properties.nom).toMatchObject({
      type: 'string',
      nullable: true,
    });
  });

  it('répond au preflight CORS sans JWT', async () => {
    const reponse = await request(app.getHttpServer())
      .options('/categories')
      .set('Origin', 'http://front.test')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);

    expect(reponse.headers['access-control-allow-origin']).toBeDefined();
  });

  it('sert /uploads hors du guard', async () => {
    await request(app.getHttpServer()).get('/uploads/absent.png').expect(404);
  });

  it('protège les routes API sans JWT', async () => {
    for (const route of [
      '/recettes',
      '/categories',
      '/ingredients',
      '/sources',
    ]) {
      await request(app.getHttpServer()).get(route).expect(401);
    }
    await request(app.getHttpServer()).post('/photos').expect(401);
  });
});
