# Import des recettes PDF

Prérequis de l’extraction

- Node 24, le client Prisma généré et `pdftohtml` de Poppler.
- Pour l’écriture, `DATABASE_URL` dans l’environnement, `.env.local` ou `.env`.

Depuis la racine du dépôt, vérifier d’abord les recettes ciblées

```bash
npm run import:recettes -- --only blanquette-de-dinde_9963_2 --only accras-de-morue_6323_4 --dry-run
```

La commande compile les sources dans `dist-import/`. `--source` remplace le dossier du scraper, `--uploads` remplace le dossier de photos et `--limit` limite la sélection après regroupement. Plusieurs options `--only` sont combinées.

Pour importer uniquement les recettes vérifiées, retirer `--dry-run` en conservant les filtres `--only`. L’import réel met à jour les recettes de même slug et remplace leurs étapes, ingrédients et catégories. Les photos sont stockées sous leur empreinte SHA-256. Aucune écriture en base ou dans les uploads n’a lieu en mode à blanc.
