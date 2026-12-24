import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve } from 'node:path';
import type { FichierPdf } from './import-parser.js';

export interface OptionsImport {
  source: string;
  uploads: string;
  dryRun: boolean;
  only: string[];
  limit?: number;
}

export function lireOptions(args: string[], uploadDir?: string): OptionsImport {
  const options: OptionsImport = {
    source: '/home/julien/Documents/scraper/recettes',
    uploads: uploadDir ?? 'uploads',
    dryRun: false,
    only: [],
  };
  for (let i = 0; i < args.length; i++) {
    const option = args[i];
    if (option === '--dry-run') {
      options.dryRun = true;
      continue;
    }
    if (!['--source', '--uploads', '--only', '--limit'].includes(option)) {
      throw new Error(`Option inconnue : ${option}`);
    }
    const valeur = args[++i];
    if (!valeur || valeur.startsWith('--'))
      throw new Error(`Valeur absente pour ${option}`);
    if (option === '--source') options.source = valeur;
    if (option === '--uploads') options.uploads = valeur;
    if (option === '--only') options.only.push(valeur);
    if (option === '--limit') {
      if (
        !/^[1-9]\d*$/u.test(valeur) ||
        !Number.isSafeInteger(Number(valeur))
      ) {
        throw new Error('--limit doit être un entier positif');
      }
      options.limit = Number(valeur);
    }
  }
  return {
    ...options,
    source: resolve(options.source),
    uploads: resolve(options.uploads),
  };
}

export async function listerPdf(racine: string): Promise<FichierPdf[]> {
  const fichiers: FichierPdf[] = [];
  async function parcourir(dossier: string): Promise<void> {
    const entrees = await readdir(dossier, { withFileTypes: true });
    for (const entree of entrees) {
      const chemin = join(dossier, entree.name);
      if (entree.isDirectory()) await parcourir(chemin);
      else if (entree.isFile() && /\.pdf$/iu.test(entree.name)) {
        fichiers.push({
          cheminAbsolu: chemin,
          cheminRelatif: relative(racine, chemin),
          taille: (await stat(chemin)).size,
        });
      }
    }
  }
  await parcourir(racine);
  return fichiers;
}

export function selectionner<T extends { stem: string }>(
  recettes: T[],
  fichiers: FichierPdf[],
  only: string[],
  limit?: number,
): T[] {
  const chemins = new Map<string, string[]>();
  for (const fichier of fichiers) {
    const stem = basename(fichier.cheminAbsolu).replace(/\.pdf$/iu, '');
    const liste = chemins.get(stem) ?? [];
    liste.push(fichier.cheminRelatif.replace(/\\/gu, '/'));
    chemins.set(stem, liste);
  }
  return recettes
    .filter(
      ({ stem }) =>
        !only.length ||
        only.some(
          (motif) =>
            stem.includes(motif) ||
            (chemins.get(stem) ?? []).some((chemin) => chemin.includes(motif)),
        ),
    )
    .slice(0, limit);
}

export async function stockerPhotos(
  chemins: string[],
  dossier: string,
): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  if (chemins.length) await mkdir(dossier, { recursive: true });
  for (const chemin of new Set(chemins)) {
    const contenu = await convertirWebp(chemin);
    const nom = nomPhotoWebp(contenu);
    try {
      await writeFile(join(dossier, nom), contenu, { flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    urls.set(chemin, `/uploads/${nom}`);
  }
  return urls;
}

export async function urlPhoto(chemin: string): Promise<string> {
  return `/uploads/${nomPhotoWebp(await convertirWebp(chemin))}`;
}

function nomPhotoWebp(contenu: Buffer): string {
  return `${createHash('sha256').update(contenu).digest('hex')}.webp`;
}

function convertirWebp(chemin: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    execFile(
      'cwebp',
      ['-quiet', '-q', '85', chemin, '-o', '-'],
      { encoding: 'buffer', maxBuffer: 128 * 1024 * 1024 },
      (error, stdout) => {
        if (error) reject(error);
        else resolve(stdout);
      },
    );
  });
}
