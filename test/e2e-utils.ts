import type { INestApplication } from '@nestjs/common';
import { NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configurerApplication } from '../src/app.setup.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';

const utilisateurActif = {
  id: 1,
  nom_utilisateur: 'test',
  courriel: 'test@example.fr',
  roles: ['ROLE_USER'],
  statut: 'actif',
  est_actif: true,
};

export async function creerAppTest(): Promise<INestApplication> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication(new NodeAdapter());
  configurerApplication(app);
  await app.init();
  return app;
}

export function mockAnnuaire(actif = true): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: false,
            data: { ...utilisateurActif, est_actif: actif },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    ),
  );
}

export function entetesAuth(): { Authorization: string } {
  return { Authorization: 'Bearer jeton-test' };
}

export async function viderBase(prisma: PrismaService): Promise<void> {
  await prisma.recetteCategorie.deleteMany();
  await prisma.recetteIngredient.deleteMany();
  await prisma.etapePhoto.deleteMany();
  await prisma.etape.deleteMany();
  await prisma.variante.deleteMany();
  await prisma.recette.deleteMany();
  await prisma.ingredient.deleteMany();
  await prisma.categorie.deleteMany();
  await prisma.source.deleteMany();
}
