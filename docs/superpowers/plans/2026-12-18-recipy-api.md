# API Recettes (recipy-backend) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Contrainte utilisateur :** aucune action git par l'agent (pas de `git add`, commit, branche, push). Les suggestions de commits sont fournies pour l'utilisateur uniquement.

**Goal:** Livrer une API REST NestJS en français pour gérer recettes, catégories, sources et photos, avec MySQL/Prisma, authentification déléguée à l'annuaire, validation DTO, OpenAPI et hook Husky.

**Architecture:** NestJS 12 ESM sur `NodeAdapter`, modules par domaine (`recettes`, `categories`, `sources`, `photos`) au-dessus d'un `PrismaService` unique (Prisma 7 + `@prisma/adapter-mariadb`). Un `AuthGuard` global appelle `GET {ANNUAIRE_URL}/verifier-droits` à chaque requête sauf préflight CORS ; `src/app.setup.ts` centralise CORS, `ValidationPipe`, statique `/uploads` et Swagger `/docs`.

**Tech Stack:** NestJS 12.4, TypeScript 6, Node 24, Vitest 4, Prisma 7.10.1 + MySQL, `@prisma/adapter-mariadb`, `@nestjs/swagger` 12.1.3, `class-validator` 0.15.1, `class-transformer` 0.5.1, `@nestjs/platform-node` multer, `@types/multer`, Husky 9.1.7, lint-staged 17.7.0.

**Spec:** `docs/superpowers/specs/2026-12-18-recipy-api-design.md`

## Global Constraints

- Aucune action git par l'agent ; proposer les commandes de commit à l'utilisateur.
- Routes françaises sans préfixe : `/recettes`, `/categories`, `/sources`, `/photos`, `/docs`, `/uploads/...`.
- Prisma 7.10.1 / `@prisma/client` 7.10.1 / `@prisma/adapter-mariadb` 7.10.1 ; migration appliquée à la base `recipy` locale, **aucun import ni seed**. Les scripts d'import zip/JSON et le parseur PDF sont hors périmètre.
- Tests e2e MySQL uniquement dans la base dédiée `recipy_test` ; jamais dans `recipy`.
- Toute route API exige `Authorization: Bearer <jwt>` et un utilisateur actif via l'annuaire (`ANNUAIRE_URL`, défaut `http://127.0.0.1:8000`). Swagger `/docs` et fichiers `/uploads` publics ; préflight `OPTIONS` sans JWT.
- ESM : imports relatifs avec suffixe `.js` ; pas de `__dirname` ; TypeScript strict.
- `.env.local`/`.env` : ne jamais afficher les valeurs (surtout `DATABASE_URL`). `ConfigModule` lit `['.env.local', '.env']` hors tests ; en `NODE_ENV=test`, les variables sont fournies par le setup de test.
- Suivi : mettre à jour `SUIVI.md` à chaque étape.
- Chaque tâche se termine par une suggestion de commit que l'utilisateur exécute lui-même ; l'agent ne lance aucune commande git.

## File Structure

- `prisma.config.ts`, `prisma/schema.prisma`, `prisma/migrations/...`, `src/generated/prisma/` (généré, ignoré par git/lint) : configuration et schéma MySQL.
- `src/prisma/` : `prisma.module.ts`, `prisma.service.ts`, `prisma-errors.ts`.
- `src/auth/` : `auth.types.ts`, `auth.guard.ts`, `auth.guard.spec.ts`.
- `src/categories/`, `src/sources/` : module, controller, service, DTOs.
- `src/recettes/` : module, controller, service, mapper, `slug.ts`, DTOs et specs.
- `src/photos/` : `upload-dir.ts`, `photos.module.ts`, `photos.controller.ts`, `dto/photo-response.dto.ts`.
- `src/app.setup.ts` : configuration CORS, `ValidationPipe`, statique `/uploads`, Swagger ; utilisé par `main.ts` et les e2e.
- `src/app.module.ts`, `src/main.ts` (remplacés) ; suppression de `app.controller.ts`, `app.service.ts`, `app.controller.spec.ts`.
- `test/` : `test-database.ts`, `global-setup.ts`, `setup-e2e.ts`, `app.e2e-spec.ts`, `categories-sources.e2e-spec.ts`, `photos.e2e-spec.ts`, `recettes.e2e-spec.ts`.
- `package.json`, `.oxlintrc.json`, `.prettierignore`, `.gitignore`, `.husky/pre-commit`.

## Review Focus

1. **AuthGuard & routes publiques** : un `OPTIONS` preflight, `/docs` ou `/uploads` ne doit jamais renvoyer 401 ; une panne/réponse malformée de l'annuaire doit donner 503, pas 500 ni 401.
2. **PATCH null vs absent** : `null` efface un champ nullable ou vide les catégories ; un champ absent reste inchangé ; `null` sur un champ obligatoire (`titre`, `slug`) est rejeté en 400.
3. **Cycle de vie des photos** : type/taille invalides → 400/413 ; suppression d'un fichier local uniquement si plus aucune recette ne le référence ; aucun chemin hors `/uploads/`.
4. **Isolation MySQL des tests** : les e2e créent/migrent/nettoyent uniquement `recipy_test` ; la migration de production s'applique à `recipy` sans données.
5. **Recherche, slug et routage** : slug généré depuis un titre accentué, doublon → 409 ; `recherche` trouve aussi via le nom d'un ingrédient ; `/recettes/slug/:slug` ne doit pas être avalé par `/recettes/:id`.

---

### Task 1: Dépendances, Prisma 7, schéma et migration MySQL

**Files:**
- Create: `prisma.config.ts`, `prisma/schema.prisma`
- Modify: `package.json`, `.gitignore`, `.oxlintrc.json`
- Generated: `prisma/migrations/**`, `src/generated/prisma/**`

**Interfaces:**
- Produces: modèles Prisma `Recette`, `Ingredient`, `Etape`, `Variante`, `Categorie`, `RecetteCategorie`, `Source`, enum `SourceType` ; client généré dans `src/generated/prisma` ; base `recipy` migrée.

- [ ] **Step 1: Installer les dépendances**

```bash
npm install @prisma/client@7.10.1 @prisma/adapter-mariadb@7.10.1 @nestjs/swagger@12.1.3 class-validator@0.15.1 class-transformer@0.5.1
npm install -D prisma@7.10.1 @types/multer husky@9.1.7 lint-staged@17.7.0
```

Ne pas ajouter `mariadb` : il est déjà dépendance de `@prisma/adapter-mariadb` (utilisé par le setup e2e). Ne pas lancer de commande git.

- [ ] **Step 2: Créer `prisma.config.ts`**

Charger `.env` puis `.env.local` avec `process.loadEnvFile` (Node 24) si présents, sans jamais logger les valeurs. Définir `schema: 'prisma/schema.prisma'`, `migrations: { path: 'prisma/migrations' }`, `datasource: { url: process.env.DATABASE_URL ?? '' }` via `defineConfig` de `prisma/config`. Pas de seed.

- [ ] **Step 3: Écrire `prisma/schema.prisma`**

`generator client { provider = "prisma-client", output = "../src/generated/prisma" }` ; `datasource db { provider = "mysql" }` (pas d'URL dans le schéma en Prisma 7).

Modèles et mappings :
- `Recette` (`@@map("recettes")`) : `id Int @id @default(autoincrement())`, `slug String @unique @db.VarChar(180)`, `titre String @db.VarChar(255)`, `description String? @db.Text`, `nbPersonnes Int? @map("nb_personnes")`, `tempsPreparationMin Int? @map("temps_preparation_min")`, `tempsReposMin Int? @map("temps_repos_min")`, `tempsReposTexte String? @map("temps_repos_texte") @db.VarChar(255)`, `tempsCuissonMin Int? @map("temps_cuisson_min")`, `tempsCuissonTexte String? @map("temps_cuisson_texte") @db.VarChar(255)`, `temperatureFourC Int? @map("temperature_four_c")`, `thermostat Int?`, `photo String? @db.VarChar(500)`, `sourceId Int? @map("source_id")`, `source Source? @relation(fields: [sourceId], references: [id], onDelete: SetNull)`, `categories RecetteCategorie[]`, `ingredients Ingredient[]`, `etapes Etape[]`, `variantes Variante[]`, `createdAt DateTime @default(now()) @map("created_at")`, `updatedAt DateTime @updatedAt @map("updated_at")`.
- `Ingredient` (`@@map("recette_ingredients")`, index `@@index([recetteId])`) : `id`, `recetteId Int @map("recette_id")`, `recette Recette @relation(..., onDelete: Cascade)`, `ordre Int`, `section String? @db.VarChar(120)`, `quantite Decimal? @db.Decimal(10, 2)`, `unite String? @db.VarChar(50)`, `nom String @db.VarChar(255)`, `texteBrut String @map("texte_brut") @db.Text`.
- `Etape` (`@@map("recette_etapes")`, index recetteId) : `id`, `recetteId`, relation Cascade, `ordre Int`, `section String? @db.VarChar(120)`, `instruction String @db.Text`.
- `Variante` (`@@map("recette_variantes")`, index recetteId) : `id`, `recetteId`, relation Cascade, `nom String @db.VarChar(120)`, `ajout String @db.Text`.
- `Categorie` (`@@map("categories")`) : `id`, `nom String @unique @db.VarChar(120)`, `recettes RecetteCategorie[]`.
- `RecetteCategorie` (`@@map("recette_categories")`, `@@id([recetteId, categorieId])`) : `recetteId Int @map("recette_id")`, `categorieId Int @map("categorie_id")`, relations Cascade.
- `enum SourceType { SITE LIVRE AUTRE }` ; `Source` (`@@map("sources")`) : `id`, `type SourceType`, `nom String? @db.VarChar(255)`, `url String? @db.VarChar(500)`, `page Int?`, `credit String? @db.Text`, `recettes Recette[]`.

- [ ] **Step 4: Ignorer les artefacts générés**

Ajouter `/uploads`, `/src/generated/prisma` à `.gitignore`. Ajouter `"ignorePatterns": ["src/generated/**"]` dans `.oxlintrc.json`. Créer `.prettierignore` avec `src/generated` et `dist`.

- [ ] **Step 5: Générer le client et appliquer la migration locale**

```bash
npx prisma validate
npx prisma generate
npx prisma migrate dev --name init
npx prisma migrate status
```

Expected: validate/generate OK ; migration `init` appliquée sur `recipy` (lit `DATABASE_URL` depuis `.env.local`) ; `migrate status` indique base à jour. Vérifier les tables sans afficher de secrets (`SHOW TABLES`), aucun import de données.

- [ ] **Step 6: Commit suggéré (utilisateur)**

```bash
git add prisma prisma.config.ts package.json package-lock.json .gitignore .oxlintrc.json .prettierignore
git commit -m "build(prisma): add recipe schema and initial migration"
```

---

### Task 2: Infrastructure applicative, AuthGuard, CORS, Swagger et setup e2e

**Files:**
- Create: `src/prisma/prisma.module.ts`, `src/prisma/prisma.service.ts`, `src/prisma/prisma-errors.ts`, `src/auth/auth.types.ts`, `src/auth/auth.guard.ts`, `src/auth/auth.guard.spec.ts`, `src/app.setup.ts`, `test/test-database.ts`, `test/global-setup.ts`, `test/setup-e2e.ts`, `test/app.e2e-spec.ts`
- Modify: `src/app.module.ts`, `src/main.ts`, `vitest.config.e2e.ts`
- Delete: `src/app.controller.ts`, `src/app.service.ts`, `src/app.controller.spec.ts`

**Interfaces:**
- Produces: `PrismaService` (`extends PrismaClient`, `onModuleDestroy`), `PrismaModule` (exporte `PrismaService`), `AuthGuard` (`canActivate(context): Promise<boolean>`, attache `request.user: AnnuaireUtilisateur`), `configurerApplication(app: INestApplication): void`, `resoudreDossierUploads(config: ConfigService): string` (dans Task 4 `src/photos/upload-dir.ts` ; en Task 2 utiliser un helper local ou créer ce fichier dès maintenant), `estErreurPrisma(error, code): boolean`.
- `AnnuaireUtilisateur = { id: number; nom_utilisateur: string; courriel: string; roles: string[]; statut: unknown; est_actif: boolean }`.

- [ ] **Step 1: Écrire les tests unitaires du guard**

`src/auth/auth.guard.spec.ts` avec `ConfigService` mocké (`get` retourne `http://annuaire.test`) et `vi.stubGlobal('fetch', ...)` ; `beforeEach`/`afterEach` restaurent les mocks. Context HTTP factice exposant `getRequest()` avec `{ method, headers, user }` et `getResponse()` inutile.

Cas attendus :
- `OPTIONS` sans Authorization → `true`, `fetch` non appelé.
- En-tête absent ou non `Bearer x` → `UnauthorizedException` (401), `fetch` non appelé.
- `200 { error:false, data:{ id:1, nom_utilisateur:'u', courriel:'u@test.fr', roles:['ROLE_USER'], statut:'actif', est_actif:true } }` → `true`, `request.user.courriel === 'u@test.fr'`.
- `401` → `UnauthorizedException` ; `403` → `ForbiddenException` ; `200` avec `est_actif:false` → `ForbiddenException`.
- `fetch` rejette (panne/timeout) → `ServiceUnavailableException` ; `500` → `ServiceUnavailableException` ; JSON invalide ou `error !== false` ou `data` manquant/`courriel` non string/`roles` non tableau/`est_actif` non booléen → `ServiceUnavailableException`.
- Le fetch appelé avec URL `${ANNUAIRE_URL}/verifier-droits`, méthode GET implicite, header `Authorization` recopié et un `signal` AbortSignal ; timeout 5 s.

- [ ] **Step 2: Lancer le test (échec attendu)**

Run: `npx vitest run src/auth/auth.guard.spec.ts` — FAIL car `auth.guard.ts` absent.

- [ ] **Step 3: Implémenter PrismaService, PrismaModule et AuthGuard**

`PrismaService` : `constructor(config: ConfigService) { super({ adapter: new PrismaMariaDb(config.getOrThrow<string>('DATABASE_URL')) }); }` ; import du client depuis `../generated/prisma/client.js` ; `async onModuleDestroy() { await this.$disconnect(); }`. `PrismaModule` fournit/exporte `PrismaService` (pas `@Global()`). `prisma-errors.ts` : `estErreurPrisma(error: unknown, code: string): boolean` vérifie `error instanceof Prisma.PrismaClientKnownRequestError && error.code === code` (adapter l'import au client généré).

`AuthGuard` : lit `ANNUAIRE_URL` via `ConfigService` (défaut `http://127.0.0.1:8000`, retirer un slash final) ; `OPTIONS` → `true` ; `Authorization` doit matcher `/^Bearer\s+(.+)$/i` ; `fetch` avec `AbortController` + timeout 5000 ms (clearTimeout dans `finally`) ; statuts et corps mappés exactement comme dans les tests ; `data.est_actif !== true` → `ForbiddenException('Utilisateur désactivé')` ; attacher `request.user = data` puis `true`.

- [ ] **Step 4: Vérifier les tests du guard**

Run: `npx vitest run src/auth/auth.guard.spec.ts` — PASS.

- [ ] **Step 5: Implémenter le setup applicatif et le module racine**

Créer `src/photos/upload-dir.ts` : `resoudreDossierUploads(config: ConfigService): string` → `path.resolve(config.get<string>('UPLOAD_DIR') ?? 'uploads')`.

`src/app.setup.ts` : `configurerApplication(app: INestApplication): void` :
1. `const config = app.get(ConfigService)`.
2. CORS : `const origines = config.get<string>('CORS_ORIGINS')` ; `app.enableCors({ origin: origines ? origines.split(',').map(o => o.trim()).filter(Boolean) : '*' })` — appelé avant le statique pour que `/uploads` ait les headers CORS.
3. `app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))`.
4. `mkdirSync(resoudreDossierUploads(config), { recursive: true })` puis `app.useStaticAssets(resoudreDossierUploads(config), { prefix: '/uploads/' })`.
5. Swagger : `DocumentBuilder().setTitle('Recipy API').setDescription('API REST de recettes de cuisine').setVersion('1.0').addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'bearer').build()` ; `SwaggerModule.createDocument(app, swaggerConfig)` ; `SwaggerModule.setup('docs', app, document)`.

`src/app.module.ts` : `ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'], ignoreEnvFile: process.env.NODE_ENV === 'test' })`, `PrismaModule`, et provider `{ provide: APP_GUARD, useClass: AuthGuard }`. Les modules métier (`PhotosModule`, `CategoriesModule`, `SourcesModule`, `RecettesModule`) seront ajoutés dans leurs tâches respectives afin de garder le build vert à chaque étape. Retirer le contrôleur/service sample (`app.controller.ts`, `app.service.ts`, `app.controller.spec.ts`). `src/main.ts` : `NestFactory.create(AppModule, new NodeAdapter())`, `configurerApplication(app)`, `await app.listen(process.env.PORT ?? 3000)`.

- [ ] **Step 6: Mettre en place les e2e et la base `recipy_test`**

`test/test-database.ts` : charge `.env.local` si `DATABASE_URL` absente (sans logger), expose `resoudreUrlBaseTest(): string` : utilise `TEST_DATABASE_URL` si défini, sinon dérive `DATABASE_URL` en remplaçant le nom de base par `${nom}_test` (ex. `recipy` → `recipy_test`).

`test/global-setup.ts` (Vitest globalSetup) : crée la base de test si absente via `mariadb.createConnection` (host/port/user/password issus de l'URL, sans database ; `CREATE DATABASE IF NOT EXISTS \`...\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`, valider le nom `/^[a-zA-Z0-9_]+$/`), puis `execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env: { ...process.env, DATABASE_URL: urlTest }, stdio: 'pipe' })` sans exposer l'URL ; ne touche jamais `recipy`.

`test/setup-e2e.ts` : `process.env.DATABASE_URL = resoudreUrlBaseTest()` ; `process.env.ANNUAIRE_URL = 'http://annuaire.test'` ; `process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'recipy-uploads-'))` ; créer le dossier.

`vitest.config.e2e.ts` : `globalSetup: ['./test/global-setup.ts']`, `setupFiles: ['./test/setup-e2e.ts']`.

`test/app.e2e-spec.ts` : créer l'app avec `Test.createTestingModule({ imports: [AppModule] })`, `moduleFixture.createNestApplication(new NodeAdapter())`, `configurerApplication(app)`, `await app.init()`. Tester sans JWT ni mock annuaire :
- `GET /docs` et `GET /docs-json` → 200 (Swagger public) ;
- `OPTIONS /categories` avec `Origin: http://front.test` et `Access-Control-Request-Method: POST` → 204 et header `access-control-allow-origin` ;
- `GET /uploads/absent.png` → 404 (pas 401, statique hors guard) ;
- `afterAll` ferme l'app et supprime le dossier uploads temporaire de ce worker. Les assertions de routes protégées (401) seront ajoutées en Task 7.
- Éviter l'import `supertest/types` (cause de l'échec `tsc` actuel) ; utiliser `INestApplication` sans paramètre générique ou vérifier l'import correct avec `npm run typecheck`.

- [ ] **Step 7: Vérifier unitaires, e2e et typecheck**

Run: `npx vitest run src/auth/auth.guard.spec.ts`, `npm run test:e2e`, `npm run build`, `npm run typecheck`.
Expected: PASS. Vérifier en base que `recipy_test` existe et que `recipy` reste vide.

- [ ] **Step 8: Commit suggéré (utilisateur)**

```bash
git add src test vitest.config.e2e.ts package.json
git commit -m "feat(auth): verify annuaire rights and configure app setup"
```

---

### Task 3: Module Catégories

**Files:**
- Create: `src/categories/categories.module.ts`, `src/categories/categories.controller.ts`, `src/categories/categories.service.ts`, `src/categories/dto/creer-categorie.dto.ts`, `src/categories/dto/mettre-a-jour-categorie.dto.ts`, `src/categories/dto/categorie-response.dto.ts`
- Create: `test/e2e-utils.ts`, `test/categories-sources.e2e-spec.ts`
- Modify: `src/app.module.ts` (enregistrer `CategoriesModule`)

**Interfaces:**
- Produces: `CategoriesService.lister(): Promise<CategorieResponseDto[]>`, `creer(dto: CreerCategorieDto): Promise<CategorieResponseDto>`, `modifier(id: number, dto: MettreAJourCategorieDto): Promise<CategorieResponseDto>`, `supprimer(id: number): Promise<void>`. `CategorieResponseDto = { id: number; nom: string }`.
- `test/e2e-utils.ts` expose `creerAppTest(): Promise<INestApplication>`, `mockAnnuaire(actif?: boolean): void`, `entetesAuth(): { Authorization: string }`, `viderBase(prisma: PrismaService): Promise<void>` (supprime dans l'ordre `recetteCategorie`, `ingredient`, `etape`, `variante`, `recette`, `categorie`, `source`).

- [ ] **Step 1: Écrire les tests e2e Catégories**

Dans `test/categories-sources.e2e-spec.ts` : `beforeAll` crée l'app via `creerAppTest()` ; `beforeEach` exécute `mockAnnuaire(true)` et `viderBase(app.get(PrismaService))` ; `afterAll` ferme l'app.

Tests Catégories (avec `entetesAuth()` sur chaque requête) :
- `POST /categories` `{ nom: 'Desserts' }` → 201 `{ id, nom: 'Desserts' }` ; `GET /categories` → tableau contenant l'élément ; `PATCH /categories/:id` `{ nom: 'Desserts glacés' }` → 200 nom mis à jour.
- `POST /categories` même nom → 409 ; `POST /categories` `{ nom: '   ' }` ou `{}` → 400.
- `PATCH /categories/99999` → 404 ; `DELETE /categories/99999` → 404.
- Créer via Prisma une recette liée à une catégorie (`recetteCategorie.create`), appeler `DELETE /categories/:id` → 204 ; la recette existe toujours et son lien a disparu (`recetteCategorie.findMany` vide).
- Sans JWT : `GET /categories` → 401.

- [ ] **Step 2: Lancer les tests (échec attendu)**

Run: `npm run test:e2e -- test/categories-sources.e2e-spec.ts` — FAIL (404/route inexistante).

- [ ] **Step 3: Implémenter DTOs, service, controller, module**

DTOs : `CreerCategorieDto` `{ nom }` ; `MettreAJourCategorieDto` `{ nom }` ; `nom` avec `@Transform(({ value }) => typeof value === 'string' ? value.trim() : value)`, `@IsString()`, `@IsNotEmpty()`, `@MaxLength(120)`. `CategorieResponseDto` avec `@ApiProperty()`.

`CategoriesService` : `lister` trié par `nom` asc ; `creer` catch `estErreurPrisma(e, 'P2002')` → `ConflictException('Cette catégorie existe déjà')` ; `modifier` vérifie existence (`findUnique`, sinon `NotFoundException('Catégorie introuvable')`) puis update avec catch P2002/P2025 ; `supprimer` vérifie existence puis delete (les liens `recette_categories` partent en cascade, pas les recettes).

`CategoriesController` : `@Controller('categories')`, `@ApiTags('categories')`, `@ApiBearerAuth('bearer')`, `@ApiUnauthorizedResponse()`, `@ApiForbiddenResponse()`, `@ApiServiceUnavailableResponse()` ; routes `@Get()`, `@Post()` (201 par défaut), `@Patch(':id')`, `@Delete(':id') @HttpCode(HttpStatus.NO_CONTENT)` avec `ParseIntPipe`.

`CategoriesModule` : imports `PrismaModule`, controller + service.

- [ ] **Step 4: Vérifier les tests Catégories**

Run: `npm run test:e2e -- test/categories-sources.e2e-spec.ts` — PASS pour les cas catégories.

- [ ] **Step 5: Commit suggéré (utilisateur)**

```bash
git add src/categories src/app.module.ts test
git commit -m "feat(categories): add categories CRUD module"
```

---

### Task 4: Module Sources

**Files:**
- Create: `src/sources/sources.module.ts`, `src/sources/sources.controller.ts`, `src/sources/sources.service.ts`, `src/sources/dto/creer-source.dto.ts`, `src/sources/dto/mettre-a-jour-source.dto.ts`, `src/sources/dto/source-response.dto.ts`
- Modify: `src/app.module.ts`, `test/categories-sources.e2e-spec.ts`

**Interfaces:**
- Produces: `SourcesService.lister(): Promise<SourceResponseDto[]>`, `trouver(id: number): Promise<SourceResponseDto>`, `creer(dto: CreerSourceDto): Promise<SourceResponseDto>`, `modifier(id: number, dto: MettreAJourSourceDto): Promise<SourceResponseDto>`, `supprimer(id: number): Promise<void>`.
- `SourceResponseDto = { id: number; type: SourceType; nom: string | null; url: string | null; page: number | null; credit: string | null }`.

- [ ] **Step 1: Ajouter les tests e2e Sources**

Dans la même spec : `POST /sources` `{ type: 'SITE', nom: 'Exemple', url: 'https://exemple.fr/recette', page: 2, credit: 'Auteur' }` → 201 ; `GET /sources` et `GET /sources/:id` → données ; `PATCH /sources/:id` `{ url: null, nom: 'Autre' }` → 200 avec `url: null`, `nom: 'Autre'` ; `DELETE /sources/:id` → 204 puis `GET /sources/:id` → 404.
- `POST /sources` `{ type: 'INCONNU' }` → 400 ; `{ type: 'SITE', url: 'pas-une-url' }` → 400 ; `PATCH /sources/:id` `{ type: null }` → 400 ; `PATCH /sources/99999` → 404.
- Créer directement via Prisma une recette avec `sourceId`, appeler `DELETE /sources/:id` → 204, relire la recette : elle existe et `sourceId === null`.

- [ ] **Step 2: Lancer les tests (échec attendu)**

Run: `npm run test:e2e -- test/categories-sources.e2e-spec.ts` — FAIL sur les routes `/sources`.

- [ ] **Step 3: Implémenter DTOs, service, controller, module**

`CreerSourceDto` : `type` `@IsEnum(SourceType)` obligatoire ; `nom` nullable optionnel `@IsString() @MaxLength(255)` ; `url` nullable optionnel `@IsUrl()` ; `page` nullable optionnel `@Type(() => Number) @IsInt() @Min(0)` ; `credit` nullable optionnel `@IsString()`. Utiliser `@ValidateIf((_, v) => v !== undefined && v !== null)` pour les champs nullable (création accepte absent ou null), `@ValidateIf((_, v) => v !== undefined)` pour `type` (refuse `null`).
`MettreAJourSourceDto` : tous optionnels ; `type` refuse `null` ; `nom/url/page/credit` acceptent `null` pour effacer ; utiliser les mêmes `ValidateIf`.

`SourcesService` : CRUD Prisma (`sources`), tri `id` asc ; `trouver`, `modifier`, `supprimer` lèvent `NotFoundException('Source introuvable')` si absente ; suppression laisse les recettes avec `sourceId = null` grâce à `onDelete: SetNull` (vérifier la contrainte générée par la migration).

`SourcesController` : `@Controller('sources')` ; `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id` (204), Swagger + `ParseIntPipe` comme pour les catégories.

`SourcesModule` : imports `PrismaModule`, controller + service. Ajouter au `AppModule`.

- [ ] **Step 4: Vérifier les tests**

Run: `npm run test:e2e -- test/categories-sources.e2e-spec.ts` — PASS.

- [ ] **Step 5: Commit suggéré (utilisateur)**

```bash
git add src/sources src/app.module.ts test/categories-sources.e2e-spec.ts
git commit -m "feat(sources): add structured source CRUD module"
```

---

### Task 5: Upload et service public des photos

**Files:**
- Create: `src/photos/photos.module.ts`, `src/photos/photos.controller.ts`, `src/photos/dto/photo-response.dto.ts`, `test/photos.e2e-spec.ts`
- Modify: `src/app.module.ts` (enregistrer `PhotosModule`)

**Interfaces:**
- Produces: `POST /photos` (multipart champ `photo`, JWT requis) → 201 `{ photo: "/uploads/<uuid>.<ext>" }` ; `PhotoResponseDto = { photo: string }` ; fichiers servis par `/uploads/<nom>`.

- [ ] **Step 1: Écrire les tests e2e Photos**

`test/photos.e2e-spec.ts` avec `creerAppTest()`, `mockAnnuaire(true)`, `entetesAuth()`. Tester :
- `POST /photos` sans Authorization → 401.
- Upload PNG 1×1 valide via `.attach('photo', bufferPng, { filename: 'photo.png', contentType: 'image/png' })` → 201, `body.photo` match `/^\/uploads\/[0-9a-f-]{36}\.png$/`, fichier présent dans `process.env.UPLOAD_DIR` (`path.join(..., path.basename(body.photo))`).
- `GET body.photo` sans Authorization → 200, `content-type` contient `image/png`, bytes égaux au buffer ; avec header `Origin: http://front.test` → header `access-control-allow-origin` présent.
- `POST /photos` sans fichier → 400 ; fichier `text/plain` → 400 ; fichier `image/png` de `5 * 1024 * 1024 + 1` octets → 413.
- `afterAll` ferme l'app et supprime le dossier `UPLOAD_DIR` de ce worker.

- [ ] **Step 2: Lancer les tests (échec attendu)**

Run: `npm run test:e2e -- test/photos.e2e-spec.ts` — FAIL.

- [ ] **Step 3: Implémenter PhotosModule et PhotosController**

`photos.module.ts` :
```ts
const EXTENSIONS: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
MulterModule.registerAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const dossier = resoudreDossierUploads(config);
    mkdirSync(dossier, { recursive: true });
    return {
      storage: diskStorage({
        destination: dossier,
        filename: (_req, file, cb) => cb(null, `${randomUUID()}${EXTENSIONS[file.mimetype] ?? ''}`),
      }),
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
      fileFilter: (_req, file, cb) => {
        if (!Object.hasOwn(EXTENSIONS, file.mimetype)) {
          cb(new BadRequestException('Type de photo non supporté (JPEG, PNG ou WebP attendu)'), false);
          return;
        }
        cb(null, true);
      },
    };
  },
})
```
`PhotosController` : `@Controller('photos')`, `@ApiTags('photos')`, `@ApiBearerAuth('bearer')` ; `@Post()` `@HttpCode(HttpStatus.CREATED)` `@UseInterceptors(FileInterceptor('photo'))` avec `FileInterceptor` importé de `@nestjs/platform-node` ; `@UploadedFile() file?: Express.Multer.File` ; si absent `throw new BadRequestException('Fichier photo requis (champ photo)')` ; retourne `{ photo: `/uploads/${file.filename}` }`. Swagger : `@ApiConsumes('multipart/form-data')`, `@ApiBody({ schema: { type: 'object', properties: { photo: { type: 'string', format: 'binary' } }, required: ['photo'] } })`, `@ApiCreatedResponse({ type: PhotoResponseDto })`, `@ApiBadRequestResponse()`, `@ApiResponse({ status: 413, description: 'Fichier trop volumineux' })`.

Vérifier que les erreurs Multer (LIMIT_FILE_SIZE, `BadRequestException` du `fileFilter`) ressortent bien en 413/400 via `@nestjs/platform-node` ; sinon ajouter un `ExceptionFilter` local qui mappe `MulterError.code === 'LIMIT_FILE_SIZE'` → 413 et les autres erreurs Multer → 400.

- [ ] **Step 4: Vérifier les tests Photos**

Run: `npm run test:e2e -- test/photos.e2e-spec.ts` — PASS.

- [ ] **Step 5: Commit suggéré (utilisateur)**

```bash
git add src/photos src/app.module.ts test/photos.e2e-spec.ts
git commit -m "feat(photos): add authenticated local photo upload"
```

---

### Task 6: DTOs Recettes et validation

**Files:**
- Create: `src/recettes/dto/ingredient.dto.ts`, `src/recettes/dto/etape.dto.ts`, `src/recettes/dto/variante.dto.ts`, `src/recettes/dto/creer-recette.dto.ts`, `src/recettes/dto/mettre-a-jour-recette.dto.ts`, `src/recettes/dto/lister-recettes.dto.ts`, `src/recettes/dto/recette-response.dto.ts`
- Create: `src/recettes/dto/recettes.dto.spec.ts`
- Create: `src/recettes/slug.ts`, `src/recettes/slug.spec.ts`

**Interfaces:**
- Produces: DTOs d'entrée validés par `ValidationPipe` global ; `genererSlug(titre: string): string` ; classes de réponse Swagger `RecetteResumeDto`, `RecetteDetailDto`, `RecetteListeDto`, `IngredientReponseDto`, `EtapeReponseDto`, `VarianteReponseDto`.

- [ ] **Step 1: Écrire les tests de validation et slug**

`src/recettes/dto/recettes.dto.spec.ts` valide via `new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }).transform(objet, { type: 'body', metatype: Classe })` et attend le rejet (`BadRequestException`) ou l'acceptation :
- `CreerRecetteDto` : `{ titre: 'Tarte' }` accepté ; `{}` et `{ titre: '' }` et `{ titre: null }` rejetés ; `{ titre: 'Tarte', slug: null }` rejeté ; `{ titre: 'Tarte', description: null, photo: null, sourceId: null, nbPersonnes: null, thermostat: null }` accepté ; `{ titre: 'Tarte', champInconnu: 1 }` rejeté ; `nbPersonnes: 0` rejeté ; `thermostat: 11` rejeté ; `photo: 'http://externe/x.jpg'` rejeté ; `photo: '/uploads/a.jpg'` accepté ; `ingredients: [{ nom: 'Sel', texteBrut: '1 pincée' }]` accepté ; quantité `-1` rejetée ; `ingredients: null` rejeté ; `ingredients: [{ nom: '', texteBrut: '' }]` rejeté ; étape sans instruction rejetée ; variante sans `ajout` rejetée ; `categorieIds: [1, 2]` accepté et `"1"` transformé en `1` ; `categorieIds: [1, 1]` rejeté (`ArrayUnique`) ; `sourceId: 'abc'` rejeté ; `ordre: 0` rejeté.
- `MettreAJourRecetteDto` : `{}` accepté ; tous les champs nullable à `null` acceptés (description, nbPersonnes, temps*, textes, temperatureFourC, thermostat, photo, sourceId, categorieIds) ; `titre: null`, `slug: null`, `ingredients: null`, `etapes: null`, `variantes: null` rejetés ; `{ ingredients: [] }` accepté ; `champInconnu` rejeté.
- `ListerRecettesDto` : `{ page: '2', limit: '10', categorieId: '3' }` transformé en nombres et accepté ; `page: '0'`, `limit: '101'`, `page: 'abc'` rejetés ; `{}` donne `page = 1`, `limit = 20`.

`src/recettes/slug.spec.ts` : `genererSlug('Tarte aux pommes à la cannelle') === 'tarte-aux-pommes-a-la-cannelle'` ; accents/apostrophes/espaces multiples normalisés ; chaîne sans alphanumérique → `'recette'`.

- [ ] **Step 2: Lancer les tests (échec attendu)**

Run: `npx vitest run src/recettes/dto/recettes.dto.spec.ts src/recettes/slug.spec.ts` — FAIL.

- [ ] **Step 3: Implémenter DTOs et slug**

Règles de validation (classes `class-validator` + `@Type` de `class-transformer`) :
- Champs nullable optionnels : `ValidateIf((_, v) => v !== undefined && v !== null)` + validateur ; `@Type(() => Number)` pour les entiers/décimaux, `@IsInt()`, `@Min`, `@Max`. `quantite` : `@IsNumber({ maxDecimalPlaces: 2 }) @Min(0)` ; `nbPersonnes` : `@IsInt() @Min(1)` ; `thermostat` : `@IsInt() @Min(1) @Max(10)` ; temps : `@IsInt() @Min(0)` ; `temperatureFourC` : `@IsInt()` ; `sourceId`: `@IsInt() @Min(1)` ; `photo` : `@IsString() @Matches(/^\/uploads\/[A-Za-z0-9._-]+$/)` ; chaînes de texte : `@IsString()` (maxlength selon schéma : 255 pour titres/noms, 180 slug, 120 section/nom variante/catégorie, 50 unité, 500 url/photo).
- Champs obligatoires : `titre` `@IsString() @IsNotEmpty() @MaxLength(255)` ; `slug` en création `ValidateIf((_, v) => v !== undefined)` + `@IsString() @IsNotEmpty() @MaxLength(180)` (refuse null) ; en mise à jour `ValidateIf((_, v) => v !== undefined)` + `@IsString() @IsNotEmpty() @MaxLength(180)` (null rejeté).
- Tableaux : en création et mise à jour `ValidateIf((_, v) => v !== undefined)` + `@IsArray()` + `@ValidateNested({ each: true })` + `@Type(() => X)` (refuse null) ; `categorieIds` : `ValidateIf((_, v) => v !== undefined && v !== null)` + `@IsArray()` + `@IsInt({ each: true })` + `@Type(() => Number)` + `@ArrayUnique()` (null accepté pour vider en PATCH ; en création null = vide).
- DTOs imbriqués : `IngredientDto` (`ordre?: int >= 1`, `section?`, `quantite?`, `unite?`, `nom` requis max 255, `texteBrut` requis) ; `EtapeDto` (`ordre?`, `section?`, `instruction` requis non vide) ; `VarianteDto` (`nom` requis non vide max 120, `ajout` requis non vide). Champs obligatoires imbriqués sans `IsOptional` ; champs optionnels nullable avec `ValidateIf` non-null.
- `MettreAJourRecetteDto` reprend chaque champ en optionnel avec les mêmes règles null/absent (ne pas utiliser `PartialType` qui laisse passer `null` sur les champs non nullables).
- `ListerRecettesDto` : `page = 1` (`@Type(() => Number) @IsInt() @Min(1)`), `limit = 20` (`@Type(() => Number) @IsInt() @Min(1) @Max(100)`), `recherche?` (`@IsOptional() @IsString()`), `categorieId?` (`@IsOptional() @Type(() => Number) @IsInt() @Min(1)`).
- `genererSlug` : `normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'recette'`.
- Classes de réponse Swagger avec `@ApiProperty`/`@ApiPropertyOptional({ nullable: true })` ; `RecetteResumeDto` : `id, slug, titre, description, nbPersonnes, tempsPreparationMin, tempsReposMin, tempsReposTexte, tempsCuissonMin, tempsCuissonTexte, temperatureFourC, thermostat, photo, sourceId, source: SourceResponseDto | null, categories: CategorieResponseDto[], createdAt: string, updatedAt: string` ; `RecetteDetailDto extends RecetteResumeDto` ajoute `ingredients: IngredientReponseDto[]`, `etapes: EtapeReponseDto[]`, `variantes: VarianteReponseDto[]` ; `IngredientReponseDto.quantite: number | null`.

- [ ] **Step 4: Vérifier les tests DTO et slug**

Run: `npx vitest run src/recettes/dto/recettes.dto.spec.ts src/recettes/slug.spec.ts` — PASS.

- [ ] **Step 5: Commit suggéré (utilisateur)**

```bash
git add src/recettes/dto src/recettes/slug.ts src/recettes/slug.spec.ts
git commit -m "feat(recettes): add validated DTOs and slug helper"
```

---

### Task 7: Module Recettes (service, mapper, controller) et e2e complètes

**Files:**
- Create: `src/recettes/recettes.module.ts`, `src/recettes/recettes.controller.ts`, `src/recettes/recettes.service.ts`, `src/recettes/recettes.mapper.ts`
- Create: `test/recettes.e2e-spec.ts`
- Modify: `src/app.module.ts` (enregistrer `RecettesModule`), `test/app.e2e-spec.ts` (assertions protégées finales)

**Interfaces:**
- Produces: `RecettesService.lister(query: ListerRecettesDto): Promise<RecetteListeDto>`, `trouver(id: number): Promise<RecetteDetailDto>`, `trouverParSlug(slug: string): Promise<RecetteDetailDto>`, `creer(dto: CreerRecetteDto): Promise<RecetteDetailDto>`, `modifier(id: number, dto: MettreAJourRecetteDto): Promise<RecetteDetailDto>`, `supprimer(id: number): Promise<void>`. `RecettesService` injecte `PrismaService` et `ConfigService`.
- Routes : `GET /recettes`, `GET /recettes/slug/:slug`, `GET /recettes/:id`, `POST /recettes`, `PATCH /recettes/:id`, `DELETE /recettes/:id` (204).

- [ ] **Step 1: Écrire les tests e2e Recettes**

`test/recettes.e2e-spec.ts` : `creerAppTest()`, `mockAnnuaire(true)`, `entetesAuth()`, `viderBase()` avant chaque test ; helper local pour créer catégorie/source via API. Cas :
1. Création minimale `{ titre: 'Tarte aux pommes à la cannelle' }` → 201 : `slug === 'tarte-aux-pommes-a-la-cannelle'`, `ingredients/etapes/variantes/categories` vides, `source === null`, `description === null`, `nbPersonnes === null`, `createdAt`/`updatedAt` chaînes ISO ; `POST {}` → 400 ; champ inconnu → 400 ; `quantite: -1` → 400.
2. Création complète : catégories créées, source créée, `nbPersonnes: 6`, temps, textes, `temperatureFourC: 180`, `thermostat: 6`, `photo: '/uploads/photo.jpg'`, `sourceId`, `categorieIds`, 2 ingrédients dont un sans `ordre` (attendu `ordre: 1` puis `2`), étapes, variantes → 201 ; ingrédients/étapes ordonnés ; `quantite` renvoyée en nombre ; source et catégories présentes ; `POST` même slug fourni ou même titre généré → 409 ; `sourceId: 99999` ou `categorieIds: [99999]` → 400.
3. Détail : `GET /recettes/:id` → 200 complet ; `GET /recettes/99999` → 404 ; `GET /recettes/slug/:slug` → 200 ; slug inconnu → 404.
4. Liste/recherche/pagination : créer recette A (`titre: 'Moelleux'`, `description: 'Gâteau au chocolat'`, ingrédient `nom: 'chocolat noir'`, catégorie C1) et recette B (`titre: 'Tarte'`, catégorie C2). `GET /recettes` → `{ items, total: 2, page: 1, limit: 20, totalPages: 1 }` ; chaque item n'a pas `ingredients`/`etapes`/`variantes` ; `GET /recettes?categorieId=<C1>` → total 1 (A) ; `GET /recettes?recherche=chocolat` → trouve A (via description et via nom d'ingrédient : tester aussi une recette dont seul l'ingrédient contient le terme) ; `GET /recettes?page=2&limit=1` → 1 item, `totalPages: 2` ; `page=0` ou `limit=101` → 400.
5. PATCH : `PATCH /recettes/:id` `{ description: null, ingredients: [{ nom: 'Nouveau', texteBrut: '1 c. à s. de nouveau' }], categorieIds: [] }` → 200 : description null, anciens ingrédients remplacés, catégories vidées ; un PATCH `{ titre: 'Nouveau titre' }` ne touche pas les collections ; `categorieIds: null` vide les catégories ; `titre: null` / `slug: null` / `ingredients: null` → 400 ; slug d'une autre recette → 409 ; id inconnu → 404.
6. Nettoyage photos : écrire des fichiers factices dans `process.env.UPLOAD_DIR` ; créer deux recettes partageant `/uploads/partage.png` ; `DELETE` de la première → 204 et fichier encore présent ; `DELETE` de la seconde → 204 et fichier supprimé ; créer une recette avec `/uploads/seule.png`, `PATCH { photo: null }` → 200 et fichier supprimé ; `DELETE /recettes/:id` → 204 puis `GET` → 404 et fichiers orphelins nettoyés.
7. Sans JWT : `GET /recettes` → 401 ; ajouter dans `test/app.e2e-spec.ts` les assertions protégées finales (`GET /recettes`, `/categories`, `/sources`, `/photos` sans auth → 401 ; avec mock annuaire actif + token → réponses non-401).

- [ ] **Step 2: Lancer les tests (échec attendu)**

Run: `npm run test:e2e -- test/recettes.e2e-spec.ts` — FAIL.

- [ ] **Step 3: Implémenter mapper et service**

`recettes.mapper.ts` : `versRecetteResume(recette)` et `versRecetteDetail(recette)` ; `quantite` Decimal → `number | null` (`Number(quantite)` si non null) ; `source` null ou `{ id, type, nom, url, page, credit }` ; `categories` mappées vers `{ id, nom }` triées par `nom` ; dates `.toISOString()` ; types d'entrée via `Prisma.RecetteGetPayload<{ include: typeof ... }>` (constantes `includeResume`, `includeDetail` : `source`, `categories: { include: { categorie: true } }` ; détail ajoute `ingredients/etapes` triés par `ordre` asc et `variantes` triées par `id` asc).

`RecettesService` :
- `lister(dto)` : `where` avec `categorieId` → `categories: { some: { categorieId } }` ; `recherche` non vide → `OR: [{ titre: { contains: recherche } }, { description: { contains: recherche } }, { ingredients: { some: { nom: { contains: recherche } } } }]` ; `$transaction([count({ where }), findMany({ where, include: includeResume, orderBy: { titre: 'asc' }, skip: (page-1)*limit, take: limit })])` ; retourne `{ items, total, page, limit, totalPages: Math.ceil(total / limit) }`.
- `trouver`, `trouverParSlug` : `findUnique` avec `includeDetail` ; sinon `NotFoundException('Recette introuvable')`.
- `creer(dto)` : `slug = dto.slug ?? genererSlug(dto.titre)` ; vérifier références (`sourceId` existe sinon `BadRequestException('Source introuvable')` ; `categorieIds` uniques existants sinon `BadRequestException('Catégorie introuvable')`) ; `prisma.recette.create` avec `include: includeDetail` et nested writes : scalaires (`...champs nullable avec ?? null`), `categories: { create: ids.map(categorieId => ({ categorieId })) }`, `ingredients: { create: (dto.ingredients ?? []).map((x, i) => ({ ...x, ordre: x.ordre ?? i + 1 })) }`, même logique pour `etapes`, `variantes: { create: dto.variantes ?? [] }` ; catch `P2002` → `ConflictException('Ce slug existe déjà')` ; retourne `versRecetteDetail`.
- `modifier(id, dto)` : charger la recette (`findUnique`) sinon 404 ; vérifier références si `sourceId` fourni non null et `categorieIds` fourni non null ; dans `$transaction` : construire `data` scalaire (`Prisma.RecetteUncheckedUpdateInput`) avec chaque champ présent dans le DTO (`!== undefined`, `null` inclus) ; `tx.recette.update({ where: { id }, data })` ; si `dto.ingredients !== undefined` : `tx.ingredient.deleteMany({ where: { recetteId: id } })` puis `createMany` (ordre par défaut index + 1) ; même chose pour `etapes`, `variantes` ; si `dto.categorieIds !== undefined` : `tx.recetteCategorie.deleteMany({ where: { recetteId: id } })` puis `createMany` des ids non nuls (si null ou [] → seulement deleteMany). Catch `P2002` → 409. Après commit, si `dto.photo !== undefined && ancienne.photo && ancienne.photo !== dto.photo`, appeler `nettoyerPhotoSiOrpheline(ancienne.photo)`. Retourner `trouver(id)` (ou `tx.recette.findUnique` avec include après update).
- `supprimer(id)` : charger (`findUnique`) sinon 404 ; delete (cascades) ; `nettoyerPhotoSiOrpheline(ancienne.photo)`.
- `nettoyerPhotoSiOrpheline(photo)` : ignorer si null ou ne commence pas par `/uploads/` ; compter `recette.count({ where: { photo } })` ; si 0, résoudre `resoudreDossierUploads(config)`, prendre `path.basename(photo)`, vérifier que `path.resolve(dossier, basename)` reste dans `dossier`, `unlink` en ignorant `ENOENT`.
- Utiliser `estErreurPrisma` pour P2002/P2025.

- [ ] **Step 4: Implémenter controller et module**

`RecettesController` : `@Controller('recettes')`, `@ApiTags('recettes')`, `@ApiBearerAuth('bearer')`, réponses Swagger (`RecetteDetailDto`, `RecetteListeDto`, erreurs 400/401/403/404/409/503). Déclarer `@Get('slug/:slug')` avant `@Get(':id')`. `@Param('id', ParseIntPipe)`. `@Delete(':id') @HttpCode(HttpStatus.NO_CONTENT)`. `@ApiCreatedResponse` sur POST, `@ApiOkResponse` sur GET/PATCH.

`RecettesModule` : imports `PrismaModule`, controller, service. Ajouter `RecettesModule` à `AppModule`.

- [ ] **Step 5: Vérifier toutes les e2e et le build**

Run: `npm run test:e2e`, `npm run build`, `npx vitest run`.
Expected: tous PASS.

- [ ] **Step 6: Commit suggéré (utilisateur)**

```bash
git add src/recettes src/app.module.ts test
git commit -m "feat(recettes): implement recipes CRUD with search and photo cleanup"
```

---

### Task 8: Husky, scripts, vérifications finales et suivi

**Files:**
- Create: `.husky/pre-commit`
- Modify: `package.json`, `SUIVI.md` (et compléter `.gitignore`/`.oxlintrc.json` si nécessaire)

**Interfaces:**
- Produces: `npm run check` (= `npm run lint`), `npm run typecheck` (= `tsc --noEmit`), hook `.husky/pre-commit` exécutant `npx lint-staged`, `npm run check`, `npm run typecheck` ; installation locale Husky via `prepare`.

- [ ] **Step 1: Ajouter scripts et configuration lint-staged**

Dans `package.json` :
```json
"scripts": {
  "prepare": "husky",
  "postinstall": "prisma generate",
  "check": "npm run lint",
  "typecheck": "tsc --noEmit"
},
"lint-staged": {
  "*.ts": ["prettier --write", "oxlint --fix"],
  "*.{js,mjs,json,md}": "prettier --write"
}
```
Conserver les scripts existants ; ne pas ajouter de scripts d'import/parse. `lint` reste `oxlint src/ test/` avec `src/generated/**` ignoré.

- [ ] **Step 2: Créer le hook et l'activer localement**

`.husky/pre-commit` :
```sh
npx lint-staged
npm run check
npm run typecheck
```
Rendre le fichier exécutable (`chmod +x .husky/pre-commit`) puis `npx husky` (configure `core.hooksPath` dans `.git/config` ; aucune action de commit/push/branche). Vérifier le hook sans créer de commit (`ls -la .husky/pre-commit`, `git config --get core.hooksPath` est une lecture autorisée ou vérifier via le message de husky ; ne pas lancer `git add`/`git commit`). Si `git config` est considéré comme action git, se contenter de vérifier le message de `npx husky`.

- [ ] **Step 3: Corriger le typecheck existant**

Vérifier `npm run typecheck` : aucune référence à `supertest/types` ne doit subsister ; si `App` est nécessaire, l'utiliser depuis `supertest` ou supprimer le générique. Le client Prisma généré dans `src/generated/prisma` ne doit pas casser `tsc` ; l'ajouter à `.prettierignore`/`ignorePatterns` (déjà fait Task 1).

- [ ] **Step 4: Vérifications complètes**

```bash
npm run lint
npm run typecheck
npm run build
npm test
npm run test:e2e
```

Expected: toutes les commandes passent. Vérifier que `recipy_test` est la seule base modifiée par les tests et que `recipy` ne contient que le schéma (tables vides). `npm run format` ne doit pas formater `src/generated/prisma`.

- [ ] **Step 5: Smoke test manuel de l'application**

Lancer le serveur construit sur un port libre (ex. `PORT=3100 node dist/main.js`), puis vérifier sans exposer de secrets :
- `GET http://127.0.0.1:3100/docs` → 200 HTML Swagger ;
- `GET http://127.0.0.1:3100/docs-json` → 200 avec chemins `/recettes`, `/categories`, `/sources`, `/photos` ;
- `GET http://127.0.0.1:3100/recettes` sans Authorization → 401 ;
- `OPTIONS http://127.0.0.1:3100/recettes` avec `Origin: http://front.test` et `Access-Control-Request-Method: POST` → 204/200 avec header CORS ;
- arrêter le processus proprement. La vérification avec un vrai compte annuaire est laissée à l'utilisateur (pas de JWT forgé).

- [ ] **Step 6: Mettre à jour `SUIVI.md`**

Consigner toutes les actions réalisées, les résultats des commandes, les fichiers ajoutés, les décisions, et proposer les noms de commits (sans les exécuter). Mettre à jour la liste des commits proposés pour refléter les tâches réellement livrées.

- [ ] **Step 7: Commit suggéré (utilisateur)**

```bash
git add package.json package-lock.json .husky/pre-commit SUIVI.md
git commit -m "chore(husky): add pre-commit checks and scripts"
```
