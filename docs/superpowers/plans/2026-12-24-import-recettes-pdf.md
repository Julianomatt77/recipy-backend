# Extension photos d'étapes et script d'import PDF — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Étendre le schéma Prisma et l'API `/recettes` pour stocker des photos ordonnées par étape (`recette_etape_photos`), puis écrire et tester (sur 1–2 recettes uniquement) le script d'import idempotent des PDF de `/home/julien/Documents/scraper/recettes`.

**Architecture:** Une table `recette_etape_photos` liée à `recette_etapes` expose `photos: { id, ordre, url }[]` sur chaque étape tout en conservant `Recette.photo` comme photo principale et en mutualisant le nettoyage des fichiers `/uploads/...` orphelins. Le script d'import s'appuie sur un module pur et testable `scripts/lib/import-parser.ts` (utilisant `pdftohtml -xml -fmt jpg` pour préserver les coordonnées `(page, top, left)` texte/image et les liens `academiedugout.fr/ingredients/...`) orchestré par `scripts/import-recettes.ts` directement via Prisma Client + `UPLOAD_DIR`.

**Tech Stack:** NestJS 12, TypeScript 6 (ESM, imports `.js`), Prisma 7 (`@prisma/adapter-mariadb`), MySQL, Node 24, Vitest 4, `pdftohtml` (poppler-utils).

**Spec:** [2026-12-24-import-recettes-pdf-design.md](../specs/2026-12-24-import-recettes-pdf-design.md)

## Global Constraints

- Aucune nouvelle dépendance npm ; utiliser uniquement les paquets déjà installés, Node 24 (`node:fs`, `node:crypto`, `node:child_process`, `process.loadEnvFile`) et `pdftohtml` (poppler-utils).
- ESM strict : imports relatifs terminés par `.js`, `import.meta.dirname` au lieu de `__dirname`.
- Soft delete transversal (`deletedAt`) sur `EtapePhoto` et toutes les requêtes/relations.
- URLs photo validées par `/^\/uploads\/[A-Za-z0-9._-]+$/` et `maxLength: 500`.
- Ne **jamais** lancer l'import complet sur tout `/home/julien/Documents/scraper/recettes` : tester uniquement en `--dry-run` (et éventuellement sur 1–2 recettes ciblées comme `blanquette-de-dinde_9963_2.pdf` et `accras-de-morue_6323_4.pdf`).
- Aucune action git (commit/push/branche) non demandée par l'utilisateur.
- Vérifications projet : `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` (et `npm run test:e2e` si MySQL local est accessible).

## Review Focus

1. **Photo partagée entre `Recette.photo` et `EtapePhoto.url`** : supprimer ou remplacer l'une des deux références ne doit pas effacer le fichier `/uploads/...` tant que l'autre référence reste active. (Testé en Task 2, e2e `test/recettes.e2e-spec.ts`.)
2. **Copies d'un même stem de tailles différentes (168 cas réels)** : `regrouperRecettes` doit sélectionner le fichier le plus lourd tout en conservant l'union de toutes les catégories. (Testé en Task 3, `scripts/lib/import-parser.spec.ts`.)
3. **Homonymes avec `--only` ou `--limit`** : deux stems distincts partageant un nom de base (`accras-de-morue_9145_2` vs `accras-de-morue_6323_4`) doivent recevoir `accras-de-morue-9145` et `accras-de-morue-6323` même lors d'un import filtré sur un seul stem. (Testé en Task 3, `scripts/lib/import-parser.spec.ts`.)
4. **Quantités françaises variées** : fractions Unicode (`½`, `¼`, `¾`), fractions ASCII (`1/2`, `1/4`), virgule décimale (`1,5`), absence de quantité (`Sel`, `Le bouillon de cuisson`) ne doivent jamais produire `NaN` ni plus de 2 décimales. (Testé en Task 3, `scripts/lib/import-parser.spec.ts`.)
5. **Images avant la première étape ou URLs invalides dans `EtapeDto.photos`** : `EtapeDto` doit rejeter les URLs externes / traversals (`../`) / `null` (400), et le parseur XML ne doit pas perdre ni faire planter une image placée avant le premier titre d'étape. (Testé en Task 2 `recettes.dto.spec.ts` et Task 3 `import-parser.spec.ts`.)

---

### Task 1: Schéma Prisma `EtapePhoto` et migration

**Files:**

- Modify: `prisma/schema.prisma:62-75`
- Create: `prisma/migrations/20261224144500_etape_photos/migration.sql`
- Modify: `test/e2e-utils.ts:49-59`

**Interfaces:**

- Produces: modèle Prisma `EtapePhoto` (`prisma.etapePhoto`) avec champs `id`, `etapeId`, `etape`, `ordre`, `url`, `deletedAt`, table `recette_etape_photos`, relation `photos EtapePhoto[]` sur `Etape`.

- [ ] **Step 1: Mettre à jour `prisma/schema.prisma`**

Ajouter `photos EtapePhoto[]` sur `Etape` et créer le modèle :

```prisma
model EtapePhoto {
  id        Int       @id @default(autoincrement())
  etapeId   Int       @map("etape_id")
  etape     Etape     @relation(fields: [etapeId], references: [id], onDelete: Cascade)
  ordre     Int
  url       String    @db.VarChar(500)
  deletedAt DateTime? @map("deleted_at")

  @@index([etapeId])
  @@map("recette_etape_photos")
}
```

- [ ] **Step 2: Créer la migration SQL `prisma/migrations/20261224144500_etape_photos/migration.sql`**

Créer la table `recette_etape_photos` (`id` INT AUTO_INCREMENT PK, `etape_id` INT NOT NULL, `ordre` INT NOT NULL, `url` VARCHAR(500) NOT NULL, `deleted_at` DATETIME(3) NULL, INDEX `recette_etape_photos_etape_id_idx` (`etape_id`), FK `recette_etape_photos_etape_id_fkey` vers `recette_etapes(id) ON DELETE CASCADE ON UPDATE CASCADE), encodage `utf8mb4_unicode_ci` cohérent avec les migrations existantes.

- [ ] **Step 3: Mettre à jour `test/e2e-utils.ts`**

Dans `viderBase(prisma)`, ajouter `await prisma.etapePhoto.deleteMany();` avant `await prisma.etape.deleteMany();`.

- [ ] **Step 4: Régénérer le client Prisma**

Run: `npx prisma generate`
Expected: `Generated Prisma Client` sans erreur.

- [ ] **Step 5: Vérifier l'application de la migration si MySQL est accessible**

Run: `npx prisma migrate deploy`
Expected: migration `20261224144500_etape_photos` appliquée (si MySQL est inaccessible dans le sandbox, le noter pour exécution utilisateur).

---

### Task 2: Extension de l'API `/recettes` pour `Etape.photos`

**Files:**

- Modify: `src/recettes/dto/etape.dto.ts`
- Modify: `src/recettes/dto/recette-response.dto.ts`
- Modify: `src/recettes/recettes.mapper.ts`
- Modify: `src/recettes/recettes.service.ts`
- Modify: `src/recettes/dto/recettes.dto.spec.ts`
- Modify: `test/recettes.e2e-spec.ts`

**Interfaces:**

- Consumes: `EtapePhoto` / `etape.photos` depuis Task 1.
- Produces:
  - `EtapeDto.photos?: string[]` (chaque élément matche `/^\/uploads\/[A-Za-z0-9._-]+$/`, max 500 car.)
  - `EtapePhotoReponseDto`: `{ id: number; ordre: number; url: string }`
  - `EtapeReponseDto.photos: EtapePhotoReponseDto[]`

- [ ] **Step 1: Écrire les tests unitaires DTO qui échouent dans `src/recettes/dto/recettes.dto.spec.ts`**

Ajouter dans `describe('CreerRecetteDto')` les assertions suivantes :

- `etapes: [{ instruction: 'Cuire', photos: ['/uploads/a.jpg', '/uploads/b.jpg'] }]` est accepté.
- `etapes: [{ instruction: 'Cuire' }]` est accepté (`photos` absent).
- `etapes: [{ instruction: 'Cuire', photos: ['http://externe/a.jpg'] }]`, `photos: ['/uploads/../secret.jpg']`, `photos: null`, et `photos: ['']` sont rejetés avec `BadRequestException`.

- [ ] **Step 2: Lancer le test DTO pour confirmer l'échec**

Run: `npx vitest run src/recettes/dto/recettes.dto.spec.ts`
Expected: FAIL (`property photos should not exist`).

- [ ] **Step 3: Mettre à jour `src/recettes/dto/etape.dto.ts` et `src/recettes/dto/recette-response.dto.ts`**

- Dans `EtapeDto` : ajouter `@ApiPropertyOptional({ type: [String], example: ['/uploads/etape.jpg'] })`, `@ValidateIf((_, value) => value !== undefined)`, `@IsArray()`, `@IsString({ each: true })`, `@Matches(/^\/uploads\/[A-Za-z0-9._-]+$/, { each: true })`, `@MaxLength(500, { each: true })`, `photos?: string[];`.
- Dans `recette-response.dto.ts` : ajouter `EtapePhotoReponseDto` (`id`, `ordre`, `url`) et le champ `@ApiProperty({ type: [EtapePhotoReponseDto] }) photos: EtapePhotoReponseDto[];` dans `EtapeReponseDto`.

- [ ] **Step 4: Mettre à jour `src/recettes/recettes.mapper.ts`**

- Dans `includeDetail.etapes` : inclure `photos: { where: { deletedAt: null }, orderBy: { ordre: 'asc' } }`.
- Dans `versRecetteDetail` : mapper `photos: x.photos.map((p) => ({ id: p.id, ordre: p.ordre, url: p.url }))`.

- [ ] **Step 5: Mettre à jour `src/recettes/recettes.service.ts`**

- `creer` : dans `etapes.create`, ajouter `photos: { create: (x.photos ?? []).map((url, photoIndex) => ({ ordre: photoIndex + 1, url })) }`.
- `modifier` :
  - Récupérer avant la transaction les URLs actives de `EtapePhoto` liées à la recette si `dto.etapes !== undefined`.
  - Dans la transaction, quand `dto.etapes !== undefined`, soft-delete les `etapePhoto` actives (`where: { etape: { recetteId: id }, deletedAt: null }`), soft-delete les `etape` actives, puis recréer chaque étape avec ses `photos` imbriquées (`tx.etape.create` au lieu de `createMany` afin de créer les `EtapePhoto` dans le même flux).
  - Après la transaction, appeler `nettoyerPhotoSiOrpheline` sur chaque ancienne URL d'étape qui n'est plus dans les nouvelles étapes (ainsi que l'existant pour `ancienne.photo`).
- `supprimer` :
  - Récupérer les URLs actives de `EtapePhoto` de la recette avant la transaction.
  - Ajouter `this.prisma.etapePhoto.updateMany({ where: { etape: { recetteId: id }, deletedAt: null }, data: { deletedAt: maintenant } })` dans la transaction.
  - Après la transaction, appeler `nettoyerPhotoSiOrpheline` sur `recette.photo` et sur chaque URL unique des étapes supprimées.
- `nettoyerPhotoSiOrpheline(photo)` : compter les références actives dans `this.prisma.recette.count({ where: { photo, deletedAt: null } })` **et** `this.prisma.etapePhoto.count({ where: { url: photo, deletedAt: null } })`. Ne supprimer sur disque que si la somme vaut `0`.

- [ ] **Step 6: Mettre à jour `test/recettes.e2e-spec.ts`**

Ajouter un test couvrant :

- Création d'une recette avec `photo: '/uploads/partage-etape.jpg'` et une étape contenant `photos: ['/uploads/partage-etape.jpg', '/uploads/etape-seule.jpg']` → vérifier l'ordre (`1`, `2`) et les URLs retournées.
- `PATCH` remplaçant les étapes sans `etape-seule.jpg` → `etape-seule.jpg` est supprimé sur disque, `partage-etape.jpg` reste présent car référencé par `recette.photo`.
- `PATCH` mettant `photo: null` → `partage-etape.jpg` est supprimé sur disque.
- `DELETE` d'une recette ayant une photo d'étape unique → soft-delete `etape_photos` en base et supprime le fichier sur disque ; si partagée avec une autre recette (en `Recette.photo` ou `EtapePhoto.url`), le fichier reste présent.

- [ ] **Step 7: Exécuter les vérifications Task 2**

Run: `npx vitest run src/recettes/dto/recettes.dto.spec.ts && npm run lint && npm run typecheck && npm run build`
Expected: PASS. (Et `npm run test:e2e` si MySQL est joignable.)

---

### Task 3: Parseur PDF/XML pur (`scripts/lib/import-parser.ts`)

**Files:**

- Create: `scripts/lib/import-parser.ts`
- Create: `scripts/lib/import-parser.spec.ts`

**Interfaces:**

- Consumes: `genererSlug` depuis `../../src/recettes/slug.js`.
- Produces:

  ```ts
  export interface FichierPdf {
    cheminAbsolu: string;
    cheminRelatif: string;
    taille: number;
  }

  export interface RecetteGroupee {
    stem: string;
    nomBase: string;
    idExterne: string;
    titre: string;
    slug: string;
    sourceUrl: string;
    categories: string[];
    cheminPdf: string;
  }

  export interface IngredientParse {
    ordre: number;
    section: string | null;
    quantite: number | null;
    unite: string | null;
    nom: string;
    texteBrut: string;
  }

  export interface EtapeParsee {
    ordre: number;
    section: string | null;
    instruction: string;
    photos: string[]; // chemins absolus ou src extraits du XML
  }

  export interface RecetteParsee {
    nbPersonnes: number | null;
    ingredients: IngredientParse[];
    etapes: EtapeParsee[];
  }

  export function extraireCategorie(cheminRelatif: string): string;
  export function parserStem(stem: string): {
    nomBase: string;
    idExterne: string;
    variante: string;
    titre: string;
  };
  export function regrouperRecettes(fichiers: FichierPdf[]): RecetteGroupee[];
  export function extraireNomDepuisLienIngredient(
    href: string | null,
  ): string | null;
  export function parserQuantiteEtUnite(texteBrut: string): {
    quantite: number | null;
    unite: string | null;
    nomFallback: string;
  };
  export function parserXmlRecette(xml: string): RecetteParsee;
  export function extrairePdf(
    cheminPdf: string,
    tempDir: string,
  ): Promise<RecetteParsee>;
  ```

- [ ] **Step 1: Écrire `scripts/lib/import-parser.spec.ts` avec les tests qui échouent**

Couvrir explicitement :

- `extraireCategorie('aperitif/accras-de-morue_6323_4.pdf')` → `'aperitif'`.
- `extraireCategorie('chefs/alain-ducasse_4/blanquette-de-dinde_9963_2.pdf')` → `'alain-ducasse'`.
- `parserStem('accras-de-morue_6323_4')` → `{ nomBase: 'accras-de-morue', idExterne: '6323', variante: '4', titre: 'Accras de morue' }`.
- `regrouperRecettes` :
  - même stem `accras-de-morue_9145_2` dans `facile/`, `aperitif/`, `poisson/` avec tailles différentes → 1 seule recette, `categories: ['aperitif', 'facile', 'poisson']`, `cheminPdf` pointe vers la copie la plus lourde.
  - deux stems distincts `accras-de-morue_9145_2` et `accras-de-morue_6323_4` → 2 recettes distinctes, slugs `'accras-de-morue-9145'` et `'accras-de-morue-6323'`, `sourceUrl: 'https://www.academiedugout.fr/recettes/accras-de-morue_9145_2'` / `'.../accras-de-morue_6323_4'`.
  - stem sans collision `blanquette-de-dinde_9963_2` → slug `'blanquette-de-dinde'`.
- `parserQuantiteEtUnite` :
  - `'300 g de petits champignons de Paris'` → `{ quantite: 300, unite: 'g', ... }`
  - `'½ citron'` → `{ quantite: 0.5, unite: null, ... }`
  - `'1/4 de piment antillais'` → `{ quantite: 0.25, unite: null, ... }`
  - `'1,5 l de bouillon'` → `{ quantite: 1.5, unite: 'l', ... }`
  - `'2 cuillères à soupe d’huile'` → `{ quantite: 2, unite: 'cuillères à soupe', ... }`
  - `'Sel'` → `{ quantite: null, unite: null, nomFallback: 'Sel' }`
  - `'1/3 g de safran'` → `quantite: 0.33` (arrondi à 2 décimales max, jamais `NaN`).
- `extraireNomDepuisLienIngredient('https://www.academiedugout.fr/ingredients/champignon-de-paris_850')` → `'champignon de paris'` ; lien glossaire (`/glossaire/...`) → `null`.
- `parserXmlRecette` sur un extrait XML réaliste (calqué sur `blanquette-de-dinde_9963_2.pdf`, incluant `Ingrédients (4 personnes)`, sections d'ingrédients, ancres, entités HTML, étapes multi-pages et 2 images à l'étape 1 + 1 image à l'étape 2) : vérifie `nbPersonnes === 4`, sections/ingrédients/ordre, étapes/instructions/ordre, et association exacte des images aux étapes.
- `parserXmlRecette` avec une `<image>` avant tout titre d'étape (Review Focus #5) : ne plante pas et rattache l'image à la première étape créée (ou conserve une étape dédiée si aucune étape texte n'existe).

- [ ] **Step 2: Lancer les tests pour vérifier l'échec**

Run: `npx vitest run scripts/lib/import-parser.spec.ts`
Expected: FAIL (module introuvable).

- [ ] **Step 3: Implémenter `scripts/lib/import-parser.ts`**

Points d'implémentation précis :

- `extraireCategorie` : découpe sur `/` ou `path.sep` ; si premier segment === `'chefs'` et 2e segment présent, retire `/_\d+$/` du 2e segment.
- `regrouperRecettes` : regroupe par `stem`, choisit le fichier de `taille` maximale, trie les catégories avec `localeCompare('fr')`, calcule `nomBase` counts pour déterminer les collisions (`base` vs `genererSlug(nomBase + '-' + idExterne)`). En cas d'extrême collision où même `nomBase-idExterne` se répéterait, suffixer `-${variante}`.
- `parserXmlRecette` : parse `<page number="...">`, `<fontspec id="..." size="..."/>`, `<text top="..." left="..." height="..." font="...">...</text>` et `<image top="..." left="..." src="..."/>`. Décode les entités XML/HTML (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`, `&#x...;`, `&#...;`). Trie tous les éléments par `(page, top, left)`. Fusionne les segments `<text>` partageant la même ligne (`page` identique et `|top - prevTop| <= 4`) afin que les phrases coupées par des balises `<a>` restent sur une seule ligne. Identifie les titres de sections/étapes (font size >= `fontSizePreparation - 8` ou bold >= `fontSizeCorps + 2` ou matching `/^(Étape\s+\d+|En amont)\s*:/i`). Ignore `☐` et `Ouvrir la liste d'ingrédients`.
- `extrairePdf` : lance `execFile('pdftohtml', ['-xml', '-fmt', 'jpg', cheminPdf, join(tempDir, 'recette.xml')])`, lit `recette.xml`, retourne `parserXmlRecette(xml)`.

- [ ] **Step 4: Lancer les tests pour vérifier le passage**

Run: `npx vitest run scripts/lib/import-parser.spec.ts`
Expected: PASS.

---

### Task 4: Script CLI `scripts/import-recettes.ts` et tests ciblés sur 1–2 recettes

**Files:**

- Create: `scripts/import-recettes.ts`
- Modify: `tasks/todo.md` (ajouter suivi + section Review)

**Interfaces:**

- Consumes: `regrouperRecettes`, `extrairePdf`, `FichierPdf` depuis `./lib/import-parser.js` ; `PrismaClient` depuis `../src/generated/prisma/client.js` ; `PrismaMariaDb` depuis `@prisma/adapter-mariadb`.
- Produces: script exécutable en ligne de commande acceptant `--source <dir>`, `--uploads <dir>`, `--dry-run`, `--only <motif>`, `--limit <n>`.

- [ ] **Step 1: Vérifier comment Node 24 exécute un script `.ts` importé avec `src/generated/prisma/client.js`**

Run: `node -e "import('./scripts/lib/import-parser.ts').then(m => console.log(Object.keys(m)))"`
Expected: affiche les exports sans erreur (sinon ajouter `tsc` dédié ou utiliser une syntaxe strip-types compatible sans `enum`/parameter properties).

- [ ] **Step 2: Implémenter `scripts/import-recettes.ts`**

Comportement précis :

1. Charge `.env.local` puis `.env` via `process.loadEnvFile` (si existants).
2. Parse les arguments CLI :
   - `--source <dir>` (défaut `/home/julien/Documents/scraper/recettes`)
   - `--uploads <dir>` (défaut `process.env.UPLOAD_DIR ?? 'uploads'`)
   - `--dry-run` (boolean, défaut `false`)
   - `--only <motif>` (filtre sur `stem` ou chemin relatif contenant `<motif>`, peut être répété)
   - `--limit <n>` (entier positif optionnel)
3. Scanne récursivement `--source` pour collecter tous les `.pdf` (`FichierPdf[]`) et appelle **toujours** `regrouperRecettes(fichiers)` sur l'ensemble afin de préserver la détection de collisions même avec `--only` ou `--limit`.
4. Applique `--only` puis `--limit` sur la liste `RecetteGroupee[]`.
5. Pour chaque recette :
   - Crée un dossier temporaire unique via `mkdtemp(join(tmpdir(), 'recipy-import-'))`, extrait via `extrairePdf`, nettoie en `finally` avec `rm(tempDir, { recursive: true, force: true })`.
   - En mode `--dry-run` : affiche un résumé structuré (`slug`, `titre`, `sourceUrl`, `categories`, `nbPersonnes`, nombre d'ingrédients + 2 premiers, nombre d'étapes + nombre de photos par étape, `photoPrincipale` = dernière photo ou `null`), sans toucher ni à la base ni à `UPLOAD_DIR`.
   - En mode réel :
     - Copie chaque image extraite sous `UPLOAD_DIR/<sha256>.jpg` (hash SHA-256 du contenu, n'écrit pas si le fichier existe déjà) et construit son URL `/uploads/<sha256>.jpg`. `photoPrincipale` = dernière URL de la recette (ou `null`).
     - Find-or-create `Source` par `url` active (`type: 'SITE'`, `nom: 'Académie du Goût'`, `url: recette.sourceUrl`).
     - Find-or-create `Categorie` par `nom` (avec mise en cache en mémoire `Map<string, number>`).
     - Find-or-create `Ingredient` par `nom` (normalisé en minuscules + trim, mise en cache en mémoire `Map<string, number>`).
     - Upsert `Recette` par `slug` dans une transaction (en mise à jour : soft-delete des anciennes relations actives `recetteCategorie`, `recetteIngredient`, `etapePhoto`, `etape`, puis recréation propre ; réactive `recetteCategorie` si le couple `(recetteId, categorieId)` existait déjà).
6. Intercepte les erreurs par recette, les journalise avec le `stem`, continue le lot, et affiche un résumé final (`total`, `creees`, `misesAJour`, `erreurs`, `photos`).

- [ ] **Step 3: Tester le script en `--dry-run` sur 2 recettes réelles**

Run: `node scripts/import-recettes.ts --only blanquette-de-dinde_9963_2 --only accras-de-morue_6323_4 --dry-run`
Expected:

- `blanquette-de-dinde_9963_2` : slug `blanquette-de-dinde`, catégorie `alain-ducasse` incluse, source `https://www.academiedugout.fr/recettes/blanquette-de-dinde_9963_2`, `nbPersonnes: 4`, 5 photos réparties sur les étapes (`Étape 1` = 2, `Étape 2` = 1, `Étape 3` = 1, `Étape 4` = 1).
- `accras-de-morue_6323_4` : slug `accras-de-morue-6323` (collision détectée avec `9145`), catégorie `aperitif`, source `https://www.academiedugout.fr/recettes/accras-de-morue_6323_4`, `nbPersonnes: 4`, 0 photo.
- **Ne pas** lancer d'import global.

- [ ] **Step 4: Lancer la suite de vérifications finale**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: toutes les commandes réussissent (signaler si `npm run test:e2e` ou `npx prisma migrate deploy` n'a pas pu tourner faute de MySQL local).
Mettre à jour `tasks/todo.md` avec la section Review.
