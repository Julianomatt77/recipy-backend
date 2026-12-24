import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  lireOptions,
  listerPdf,
  selectionner,
  stockerPhotos,
  urlPhoto,
} from './import-cli.js';

describe('CLI import recettes', () => {
  it('lit les filtres et refuse les limites invalides', () => {
    expect(
      lireOptions(
        ['--only', 'a', '--only', 'b', '--limit', '2', '--dry-run'],
        'photos',
      ),
    ).toMatchObject({ only: ['a', 'b'], limit: 2, dryRun: true });
    for (const args of [
      ['--limit', '0'],
      ['--limit', '1.5'],
      ['--only'],
      ['--inconnue'],
    ]) {
      expect(() => lireOptions(args)).toThrow();
    }
  });

  it('sélectionne aussi les chemins des copies avant la limite', async () => {
    const dossier = await mkdtemp(join(tmpdir(), 'recipy-cli-'));
    try {
      for (const categorie of ['dessert', 'fruit']) {
        await mkdir(join(dossier, categorie));
        await writeFile(join(dossier, categorie, 'tarte_1_2.pdf'), 'pdf');
      }
      await writeFile(join(dossier, 'fruit', 'pomme_2_2.pdf'), 'pdf');
      const fichiers = await listerPdf(dossier);
      expect(fichiers).toHaveLength(3);
      const groupes = [{ stem: 'pomme_2_2' }, { stem: 'tarte_1_2' }];
      expect(selectionner(groupes, fichiers, ['dessert/'], 1)).toEqual([
        groupes[1],
      ]);
      expect(selectionner(groupes, fichiers, [], 1)).toEqual([groupes[0]]);
    } finally {
      await rm(dossier, { recursive: true, force: true });
    }
  });

  it('réutilise une image de même contenu sans dupliquer le fichier', async () => {
    const dossier = await mkdtemp(join(tmpdir(), 'recipy-photos-'));
    try {
      const a = join(dossier, 'a.jpg');
      const b = join(dossier, 'b.jpg');
      const uploads = join(dossier, 'uploads');
      await writeFile(a, 'image');
      await writeFile(b, 'image');
      const urls = await stockerPhotos([a, b], uploads);
      expect(urls.get(a)).toBe(await urlPhoto(a));
      expect(urls.get(b)).toBe(urls.get(a));
      const fichiers = await readdir(uploads);
      expect(fichiers).toHaveLength(1);
      expect(await readFile(join(uploads, fichiers[0]), 'utf8')).toBe('image');
    } finally {
      await rm(dossier, { recursive: true, force: true });
    }
  });
});
