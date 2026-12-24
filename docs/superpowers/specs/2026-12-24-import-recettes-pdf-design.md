# Design — Extension photos d'étapes et script d'import PDF

Date : 2026-12-24

## Intention et pourquoi

Importer les recettes issues des PDF scrapés dans `/home/julien/Documents/scraper/recettes` (6 928 fichiers, 4 962 recettes uniques) vers MySQL et `UPLOAD_DIR`, tout en conservant les photos embarquées dans les étapes de préparation (ex. 5 photos JPEG dans `blanquette-de-dinde_9963_2.pdf`). Le schéma actuel ne dispose que d'une colonne `Recette.photo` : il faut l'étendre proprement pour rattacher les photos à chaque `Etape`.

Pour cette itération, le script est écrit et testé uniquement sur 1 ou 2 recettes (sans lancement en masse sur tout le dossier).

## Objectifs

- Étendre le schéma Prisma (`recette_etape_photos`) et l'API `/recettes` pour gérer 0..N photos ordonnées par étape, avec soft delete et nettoyage des fichiers orphelins.
- Écrire un script d'import idempotent `scripts/import-recettes.ts` (avec `--dry-run`, `--only`, `--limit`, `--source`, `--uploads`).
- Dédupliquer par stem exact (`nom_id_n`), agréger toutes les catégories (dossiers racines + chefs sans suffixe `_chiffre`) et distinguer les recettes homonymes portant des stems différents.
- Associer chaque recette à sa `Source` (`SITE`, « Académie du Goût », `https://www.academiedugout.fr/recettes/{stem}`).
- Extraire les images JPEG avec `pdftohtml -xml -fmt jpg` et les rattacher à l'étape exacte grâce aux coordonnées `(page, top, left)`.
- Valider le script uniquement sur 1 ou 2 recettes (dont `blanquette-de-dinde_9963_2.pdf`).

## Non-objectifs

- Ne pas lancer l'import complet des 4 962 recettes.
- Ne pas ajouter de galerie globale hors étapes (`recette_photos`).
- Ne pas modifier l'authentification ni le module `/photos` existant.

## Anti-objectifs

- Fusionner deux recettes différentes ayant le même nom de base (ex. `accras-de-morue_9145_2` et `accras-de-morue_6323_4`).
- Dupliquer une même recette présente dans plusieurs catégories ou créer des doublons de fichiers photo lors d'un ré-import.
- Supprimer un fichier `/uploads/...` encore référencé par `Recette.photo` ou par une autre `EtapePhoto` active.

## Contraintes

- Stack existante : NestJS 12, TypeScript 6 ESM (imports relatifs en `.js`), Prisma 7 + `@prisma/adapter-mariadb`, Node 24, Vitest.
- Soft delete transversal (`deletedAt`) sur toutes les nouvelles entités.
- Outil système disponible : `pdftohtml` (poppler-utils) — aucune nouvelle dépendance npm requise.
- Les fichiers PDF sources sont générés par `dompdf` et peuvent différer légèrement en taille entre dossiers pour un même stem (168 cas constatés).

## Approches considérées

1. **Approche A — Table `recette_etape_photos` liée à `Etape` (retenue)** : conserve `Recette.photo` pour la photo principale et ajoute `EtapePhoto` (`id`, `etapeId`, `ordre`, `url`, `deletedAt`). Fidèle à la structure réelle des PDF, respecte le soft delete et le nettoyage des fichiers orphelins, sans impact cassant sur `Recette.photo`.
2. **Approche B — Table générique `recette_photos`** (`recetteId`, `etapeId?`, ...) : écartée car plus complexe à valider sans besoin de galerie hors étape.
3. **Approche C — Colonne JSON `photos` sur `Etape`** : écartée car moins propre en MySQL/Prisma pour le soft delete et le comptage des références avant suppression sur disque.

## Décisions validées

### Schéma Prisma et migration

- Nouveau modèle `EtapePhoto` (`@@map("recette_etape_photos")`) :
  - `id` `Int @id @default(autoincrement())`
  - `etapeId` `Int @map("etape_id")`
  - `etape` `Etape @relation(fields: [etapeId], references: [id], onDelete: Cascade)`
  - `ordre` `Int`
  - `url` `String @db.VarChar(500)`
  - `deletedAt` `DateTime? @map("deleted_at")`
  - `@@index([etapeId])`
- Relation `photos EtapePhoto[]` ajoutée à `Etape`.
- `Recette.photo` est conservée comme photo principale.

### API `/recettes`

- `EtapeDto` : ajout optionnel `photos?: string[]` (chaque valeur doit matcher `/^\/uploads\/[A-Za-z0-9._-]+$/`, max 500 car.).
- `EtapePhotoReponseDto` : `{ id: number, ordre: number, url: string }`.
- `EtapeReponseDto` : ajout `photos: EtapePhotoReponseDto[]`.
- `includeDetail` et `versRecetteDetail` chargent les photos actives triées par `ordre` croissant.
- `RecettesService.creer` et `modifier` enregistrent les `EtapePhoto` dans l'ordre (`index + 1`). En `modifier`, le remplacement des étapes soft-delete aussi leurs `EtapePhoto` actives. En `supprimer`, les `EtapePhoto` actives de la recette sont soft-deleted.
- `nettoyerPhotoSiOrpheline` vérifie les références actives dans `recettes.photo` **et** dans `recette_etape_photos.url` avant de supprimer le fichier sur disque, et s'applique aussi aux URLs retirées lors d'un `PATCH` ou d'un `DELETE`.

### Script d'import (`scripts/import-recettes.ts`)

- **CLI** : `--source <dir>` (défaut `/home/julien/Documents/scraper/recettes`), `--uploads <dir>` (défaut `UPLOAD_DIR` ou `uploads`), `--dry-run`, `--only <motif>` (filtre sur stem ou chemin relatif), `--limit <n>`.
- **Regroupement et catégories** :
  - Clé de déduplication = stem exact (nom du fichier sans `.pdf`, ex. `accras-de-morue_9145_2`).
  - Catégorie d'un fichier `<cat>/<file>.pdf` = `<cat>` ; pour `chefs/<chef>_<id>/<file>.pdf` = `<chef>` sans le suffixe `_\d+` (ex. `alain-ducasse`).
  - Un stem présent dans plusieurs dossiers devient une seule recette avec l'union de ses catégories. En cas de tailles différentes entre copies, la copie la plus lourde est parsée.
- **Titre et slug** :
  - Nom de base = stem sans `_\d+_\d+$`.
  - Titre = nom de base transformé (`-` → espace, première lettre en majuscule, ex. `Accras de morue`).
  - Slug = `genererSlug(nomBase)` si unique sur l'ensemble du dossier `--source` ; en cas de collision (192 cas connus), `genererSlug(nomBase + '-' + id)` (ex. `accras-de-morue-9145`, `accras-de-morue-6323`). Le calcul est toujours effectué sur tout `--source`, même avec `--only` ou `--limit`.
- **Source** : une `Source` par recette (`type: 'SITE'`, `nom: 'Académie du Goût'`, `url: 'https://www.academiedugout.fr/recettes/' + stem`), réutilisée si une ligne active porte déjà cette `url`.
- **Parsing PDF (`pdftohtml -xml -fmt jpg`)** :
  - Extraction dans un répertoire temporaire nettoyé en `finally`.
  - Tri des nœuds `<text>` et `<image>` par `(page, top, left)`.
  - `nbPersonnes` extrait depuis `Ingrédients (N personnes)` si présent.
  - Ingrédients : sections + lignes jusqu'à `Ouvrir la liste d'ingrédients` / `Préparation`, parsing quantité/unité, nom extrait depuis l'ancre `/ingredients/<slug>_<id>` quand présente (sinon depuis le texte), `texteBrut` conservé, find-or-create sur `ingredients.nom`.
  - Étapes : titres en gras de grande taille (ex. `En amont : ...`, `Étape N : ...`), paragraphes et images JPEG rattachés à l'étape courante selon leur position `(page, top, left)`.
- **Stockage des photos** : nom de fichier déterministe par hash SHA-256 (`<sha256>.jpg`) dans `UPLOAD_DIR` pour éviter tout doublon lors d'un ré-import. `Recette.photo` = dernière photo extraite de la recette (ou `null` s'il n'y en a pas).
- **Idempotence et erreurs** : upsert par `slug` (mise à jour transactionnelle de la recette et de ses relations) ; les erreurs sur un PDF sont journalisées et comptées sans interrompre le reste, avec un résumé final.

## Décisions laissées au builder

- Découpage interne du parseur (module pur testable `scripts/lib/import-parser.ts` importé par `scripts/import-recettes.ts`).
- Détails des regex de parsing des quantités/unités françaises (`½`, `¼`, `1/2`, `g`, `kg`, `cl`, `dl`, `l`, `ml`, cuillères, etc.).
- Mode d'exécution du script TypeScript ESM avec Node 24 (`npm` script optionnel si utile, sans exécution automatique).
- Nom exact des fichiers de migration Prisma.

## Tests et vérifications

- Tests unitaires pour le parseur PDF/XML, le nettoyage des noms/chefs, la déduplication par stem, la désambiguïsation des slugs et le parsing des quantités/unités.
- Mise à jour des tests unitaires DTO (`EtapeDto.photos`) et des tests e2e `/recettes` (`photos` par étape, remplacement, soft delete, non-suppression d'une photo encore référencée).
- Exécution de `npx prisma generate`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` (et migration + e2e si MySQL local est accessible).
- Test ciblé du script (`--dry-run` puis import réel limité) uniquement sur 1 ou 2 recettes (dont `blanquette-de-dinde_9963_2.pdf` et `accras-de-morue_6323_4.pdf`), sans lancer l'import global.
