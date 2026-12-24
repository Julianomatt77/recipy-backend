import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { extrairePdf, regrouperRecettes } from './lib/import-parser.js';
import {
  lireOptions,
  listerPdf,
  selectionner,
  stockerPhotos,
  urlPhoto,
} from './lib/import-cli.js';
import { importerRecette, type CacheImport } from './lib/import-write.js';

async function main(): Promise<void> {
  for (const fichier of ['.env.local', '.env']) {
    if (existsSync(fichier)) process.loadEnvFile(fichier);
  }
  const options = lireOptions(process.argv.slice(2), process.env.UPLOAD_DIR);
  const fichiers = await listerPdf(options.source);
  const groupes = regrouperRecettes(fichiers);
  const selection = selectionner(
    groupes,
    fichiers,
    options.only,
    options.limit,
  );
  if (!selection.length) throw new Error('Aucune recette sélectionnée');

  let prisma: PrismaClient | undefined;
  const bilan = {
    total: selection.length,
    creees: 0,
    misesAJour: 0,
    erreurs: 0,
    photos: 0,
  };
  const cache: CacheImport = { categories: new Map(), ingredients: new Map() };
  try {
    if (!options.dryRun) {
      if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL manquante');
      const { PrismaMariaDb } = await import('@prisma/adapter-mariadb');
      const { PrismaClient } =
        await import('../src/generated/prisma/client.js');
      prisma = new PrismaClient({
        adapter: new PrismaMariaDb(process.env.DATABASE_URL),
      });
    }

    for (const groupe of selection) {
      let dossier: string | undefined;
      try {
        dossier = await mkdtemp(join(tmpdir(), 'recipy-import-'));
        const recette = await extrairePdf(groupe.cheminPdf, dossier);
        const chemins = recette.etapes.flatMap((etape) => etape.photos);
        if (options.dryRun) {
          const urls = new Map<string, string>();
          for (const chemin of new Set(chemins)) {
            urls.set(chemin, await urlPhoto(chemin));
          }
          const derniere = chemins.at(-1);
          console.log(
            JSON.stringify(
              {
                slug: groupe.slug,
                titre: groupe.titre,
                sourceUrl: groupe.sourceUrl,
                categories: groupe.categories,
                nbPersonnes: recette.nbPersonnes,
                nombreIngredients: recette.ingredients.length,
                premiersIngredients: recette.ingredients.slice(0, 2),
                nombreEtapes: recette.etapes.length,
                etapes: recette.etapes.map((etape) => ({
                  ordre: etape.ordre,
                  section: etape.section,
                  nombrePhotos: etape.photos.length,
                })),
                photoPrincipale: derniere ? urls.get(derniere) : null,
              },
              null,
              2,
            ),
          );
        } else if (prisma) {
          const photos = await stockerPhotos(chemins, options.uploads);
          const resultat = await importerRecette(
            prisma,
            groupe,
            recette,
            photos,
            cache,
          );
          if (resultat === 'creee') bilan.creees++;
          else bilan.misesAJour++;
        }
        bilan.photos += chemins.length;
      } catch (error) {
        bilan.erreurs++;
        console.error(
          `${groupe.stem} : ${error instanceof Error ? error.message : String(error)}`,
        );
      } finally {
        if (dossier) await rm(dossier, { recursive: true, force: true });
      }
    }
  } finally {
    if (prisma) await prisma.$disconnect();
  }
  console.log(
    JSON.stringify(
      { mode: options.dryRun ? 'dry-run' : 'import', ...bilan },
      null,
      2,
    ),
  );
  if (bilan.erreurs) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
