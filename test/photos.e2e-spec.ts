import { existsSync, readFileSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { creerAppTest, entetesAuth, mockAnnuaire } from './e2e-utils.js';

const bufferPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

describe('Photos (e2e)', () => {
  let app: INestApplication;
  const dossierUploads = process.env.UPLOAD_DIR as string;

  beforeAll(async () => {
    app = await creerAppTest();
  });

  beforeEach(() => {
    mockAnnuaire(true);
  });

  afterAll(async () => {
    await app.close();
    rmSync(dossierUploads, { recursive: true, force: true });
  });

  it('exige un JWT', async () => {
    await request(app.getHttpServer())
      .post('/photos')
      .attach('photo', bufferPng, {
        filename: 'photo.png',
        contentType: 'image/png',
      })
      .expect(401);
  });

  it('envoie une photo PNG et la sert publiquement avec CORS', async () => {
    const envoi = await request(app.getHttpServer())
      .post('/photos')
      .set(entetesAuth())
      .attach('photo', bufferPng, {
        filename: 'photo.png',
        contentType: 'image/png',
      })
      .expect(201);

    expect(envoi.body.photo).toMatch(/^\/uploads\/[0-9a-f-]{36}\.png$/);
    const fichier = join(dossierUploads, basename(envoi.body.photo));
    expect(existsSync(fichier)).toBe(true);
    expect(readFileSync(fichier)).toEqual(bufferPng);

    const reponse = await request(app.getHttpServer())
      .get(envoi.body.photo)
      .set('Origin', 'http://front.test')
      .expect(200);
    expect(reponse.headers['content-type']).toContain('image/png');
    expect(reponse.headers['access-control-allow-origin']).toBeDefined();
    expect(Buffer.from(reponse.body as Buffer)).toEqual(bufferPng);
  });

  it('refuse une requête sans fichier ou avec un mauvais type', async () => {
    await request(app.getHttpServer())
      .post('/photos')
      .set(entetesAuth())
      .expect(400);

    await request(app.getHttpServer())
      .post('/photos')
      .set(entetesAuth())
      .attach('photo', Buffer.from('texte'), {
        filename: 'photo.txt',
        contentType: 'text/plain',
      })
      .expect(400);
  });

  it('refuse un fichier de plus de 5 Mo en 413', async () => {
    await request(app.getHttpServer())
      .post('/photos')
      .set(entetesAuth())
      .attach('photo', Buffer.alloc(5 * 1024 * 1024 + 1), {
        filename: 'grand.png',
        contentType: 'image/png',
      })
      .expect(413);
  });
});
