# Design — API REST Recettes (recipy-backend)

Date : 2026-12-18

## Intention

Construire dans `recipy-backend` (NestJS 12, TypeScript 6, ESM, Vitest) une API REST de gestion de recettes de cuisine. Les recettes contiennent titre, slug, description, catégories, source, temps de préparation / repos / cuisson, température / thermostat, photo, ingrédients structurés, étapes et variantes. Les données vivent dans MySQL via Prisma. L'authentification est déléguée à l'annuaire externe (`~/www/annuaire`, `http://127.0.0.1:8000/`), la documentation à `@nestjs/swagger`, la validation des DTO à `class-validator` + `class-transformer` via un `ValidationPipe` global, et les contrôles avant commit à Husky + lint-staged.

## Objectifs

- CRUD complet en français sur les recettes, avec pagination, filtre catégorie et recherche texte.
- Gestion des catégories (N:N) et des sources (entité structurée, N:1 côté recette).
- Upload de photos en multipart vers un stockage local, servi publiquement sous `/uploads/...`.
- Toutes les routes API protégées par un `AuthGuard` global qui appelle `GET {ANNUAIRE_URL}/verifier-droits` à chaque requête avec le JWT Bearer reçu.
- Validation stricte des DTO, réponses et erreurs documentées dans OpenAPI (`/docs`).
- Schéma Prisma + migration appliqués à la base MySQL locale ; **aucun chargement de données d'exemple par l'agent**.
- Le script d'import (zip/JSON) et le parseur des PDF sont **reportés à plus tard** et ne font pas partie de cette implémentation.
- Hook Husky `pre-commit` : `npx lint-staged && npm run check && npm run typecheck`.
- Suivi complet dans `SUIVI.md` ; aucune action git de commit/push/branche par l'agent.

## Règle transversale : soft delete

Tous les `DELETE` du projet sont des suppressions logiques : la ligne reste en base avec une colonne `deletedAt` (`deleted_at`) renseignée à la date de suppression. Les lectures (`GET`, relations, recherches) excluent les lignes supprimées. Les références vers une entité supprimée sont nettoyées explicitement (ex. `recette_categories` supprimées, `recette.sourceId` mis à `null`).

## Non-objectifs

- Pas de login/inscription/refresh token dans recipy-backend : l'annuaire reste la seule source d'authentification.
- Pas de migration de la base legacy `jm_recettes` ni de script d'import (zip ou JSON) ni de parseur PDF dans cette implémentation : reportés à plus tard.
- Pas de propriétaire par recette, pas de restriction par rôle (toute personne authentifiée active peut lire et écrire) — choix utilisateur « Tout authentifié ».
- Pas de stockage objet externe (S3, etc.) : stockage local uniquement.
- Pas d'import automatique dans MySQL pendant `migrate` ou au démarrage de l'application.
- Pas de données inventées : les champs absents des exemples restent `null`.

## Approches considérées

1. **Validation JWT locale RS256** (clé publique de l'annuaire) : rapide, mais l'utilisateur a choisi l'appel réseau à `/verifier-droits` pour valider les droits à chaque requête.
2. **Appel `/verifier-droits` à chaque requête** (retenu) : cohérent avec l'annuaire qui reste autorité sur l'activité du compte et les rôles ; coût d'un aller-retour HTTP par requête et dépendance à la disponibilité de l'annuaire.
3. **Modèle de données** : schéma complet du zip retenu (plutôt que le minimum demandé), catégories N:N (table `Categorie` + relation), source structurée (table `Source` avec type SITE/LIVRE/AUTRE, nom, url, page, crédit).
4. **Photos** : upload multipart + stockage local (retenu) plutôt qu'URL externe seule ; fichiers publics via `/uploads/...` et API protégée.
5. **Exemples PDF** : le parseur et l'import sont reportés à plus tard ; l'API et le schéma peuvent recevoir les recettes via REST.

## Contrat REST (sans préfixe global)

Toutes les routes JSON exigent `Authorization: Bearer <jwt>` et un utilisateur actif auprès de l'annuaire. Les photos sous `/uploads/...` et Swagger `/docs` sont publics.

### Recettes (`/recettes`)

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/recettes?page=1&limit=20&recherche=&categorieId=` | Liste paginée ; réponse `{ items, total, page, limit, totalPages }` ; `items` = résumés (sans ingrédients/étapes/variantes) |
| GET | `/recettes/:id` | Détail complet (source, catégories, ingrédients, étapes, variantes) ; 404 si absent |
| GET | `/recettes/slug/:slug` | Détail complet par slug unique ; 404 si absent |
| POST | `/recettes` | Création ; 201 ; corps `CreerRecetteDto` ; 409 si slug déjà pris |
| PATCH | `/recettes/:id` | Mise à jour partielle ; 200 ; les collections fournies remplacent les collections existantes dans une transaction |
| DELETE | `/recettes/:id` | Suppression ; 204 ; supprime aussi le fichier photo local s'il appartient à `/uploads/` |

Champs d'une recette (JSON API en camelCase français) :

- `id`, `slug` (`string` unique, généré depuis `titre` si absent en création), `titre` (obligatoire), `description` (optionnelle, texte), `nbPersonnes` (entier optionnel >= 1 : nombre de personnes).
- `tempsPreparationMin`, `tempsReposMin`, `tempsCuissonMin` (entiers >= 0, optionnels).
- `tempsReposTexte`, `tempsCuissonTexte` (chaînes optionnelles).
- `temperatureFourC` (entier optionnel), `thermostat` (entier optionnel, 1..10).
- `photo` (chaîne optionnelle : URL locale `/uploads/...`).
- `sourceId` (entier optionnel) et relation `source` en réponse.
- `categorieIds` (tableau d'entiers optionnel) en entrée ; `categories` (`{ id, nom }[]`) en réponse.
- `ingredients` : tableau d'objets `{ ordre?, section?, quantite?, unite?, nom, texteBrut }` ; `ordre` par défaut = index + 1 ; `quantite` décimal >= 0.
- `etapes` : tableau d'objets `{ ordre?, section?, instruction }` ; `instruction` obligatoire non vide.
- `variantes` : tableau d'objets `{ nom, ajout }` (les deux obligatoires non vides).
- `createdAt`, `updatedAt` (ISO 8601, en réponse uniquement).

Règles de mise à jour : `PATCH` accepte les mêmes champs que `POST`, tous optionnels ; `null` explicite efface un champ nullable ; un champ absent n'est pas modifié. Les tableaux fournis remplacent le contenu existant.

Recherche (`recherche`) : insensible à la casse via la collation MySQL `utf8mb4_unicode_ci`, sur `titre`, `description` et `nom` des ingrédients (`OR` Prisma, jointure `ingredients.some`).

CORS : `app.enableCors` configurable par `CORS_ORIGINS` (liste séparée par virgules ; si non défini, origine `*` en développement) ; le middleware CORS est monté avant les routes et le middleware statique pour que `/uploads` soit lisible en cross-origin ; les requêtes `OPTIONS` preflight passent sans JWT.

Suppression/nettoyage des photos : lorsqu'une recette est supprimée, ou que `photo` est remplacé/effacé, le fichier local sous `/uploads/` est supprimé seulement si plus aucune autre recette ne le référence (pas de suppression d'une photo partagée).

### Catégories (`/categories`)

- `GET /categories` : liste `{ id, nom }[]`.
- `POST /categories` : `{ nom }` (obligatoire, unique) ; 201 ; 409 si doublon.
- `PATCH /categories/:id` : `{ nom }` ; 200.
- `DELETE /categories/:id` : 204 ; dissocie les recettes liées (la recette reste).

### Sources (`/sources`)

- `GET /sources`, `GET /sources/:id`, `POST /sources`, `PATCH /sources/:id`, `DELETE /sources/:id`.
- Champs : `type` (`SITE` | `LIVRE` | `AUTRE`, obligatoire), `nom` (optionnel), `url` (optionnelle, URL valide), `page` (entier >= 0 optionnel), `credit` (optionnel).
- Suppression : les recettes liées conservent leur existence avec `sourceId = null` (`onDelete: SetNull`).

### Photos (`/photos`)

- `POST /photos` : `multipart/form-data`, champ `photo` (fichier unique) ; authentification requise.
- Types acceptés : `image/jpeg`, `image/png`, `image/webp` ; taille max 5 Mo ; nom aléatoire (UUID + extension) dans `UPLOAD_DIR` (défaut `uploads/`).
- Réponse 201 : `{ photo: "/uploads/<nom>" }`.
- `photo` peut ensuite être fourni dans `POST /recettes` ou `PATCH /recettes/:id`.
- Fichiers servis publiquement par le middleware statique de `NodeAdapter` sous `/uploads/` (hors guard).
- En cas de refus de type/taille : 400/413 selon erreur Multer ; nettoyage des fichiers temporaires.

## Modèle de données Prisma

MySQL, Prisma 7.10.1 (dernière version stable alignée CLI/client), migrations versionnées via Prisma Migrate, client généré via `prisma generate`. En Prisma 7 : `prisma.config.ts` porte `schema`, `migrations.path` et `datasource.url` (variables chargées explicitement depuis `.env.local` puis `.env`) ; Prisma Client utilise l'adaptateur `@prisma/adapter-mariadb` construit avec `DATABASE_URL` (obligatoire en v7, plus de moteur Rust autonome), et le client généré dans `src/generated/prisma` avec `provider = "prisma-client"`. Un seul `PrismaService` (provider exporté par `PrismaModule`), injection dans les services ; aucun `new PrismaClient()` ailleurs ; déconnexion sur `onModuleDestroy`.

Modèles (noms de tables physiques alignés sur le zip quand il existe) :

- `Recette` (`recettes`) : id, slug unique, titre, description, nbPersonnes nullable, temps*, température, thermostat, photo, sourceId nullable, createdAt/updatedAt, relations vers `Ingredient`, `Etape`, `Variante`, `Categorie` (N:N implicite ou table de jointure `recette_categories`), `Source` (N:1, `onDelete: SetNull`).
- `Ingredient` (`recette_ingredients`) : id, recetteId (`onDelete: Cascade`), ordre, section?, quantite? (`Decimal(10,2)`), unite?, nom, texteBrut.
- `Etape` (`recette_etapes`) : id, recetteId (`onDelete: Cascade`), ordre, section?, instruction (texte).
- `Variante` (`recette_variantes`) : id, recetteId (`onDelete: Cascade`), nom, ajout.
- `Categorie` (`categories`) : id, nom unique.
- `Source` (`sources`) : id, type enum `SourceType` (`SITE`, `LIVRE`, `AUTRE`), nom?, url?, page?, credit?.

Index : slug unique, catégorie nom unique ; clés étrangères indexées par Prisma/MySQL. `quantite` est exposée en nombre dans les réponses JSON (conversion depuis `Decimal`), `null` si absente.

## Authentification (annuaire)

- `AuthGuard` global enregistré via `APP_GUARD` ; toutes les routes des contrôleurs API passent par lui (Swagger et `/uploads` sont en dehors du routeur Nest / du guard). Les requêtes `OPTIONS` (preflight CORS) passent sans JWT.
- À chaque requête : récupère `Authorization: Bearer <token>` ; si absent/mal formé → 401. Appelle `GET {ANNUAIRE_URL}/verifier-droits` avec ce header via `fetch` natif Node 24 et timeout 5 s.
- Réponse attendue de l'annuaire : `200 { error: false, data: { id, nom_utilisateur, courriel, roles, statut, est_actif } }`.
- Si l'annuaire répond 401 → 401 ; 403 ou `est_actif !== true` → 403 ; erreur réseau/timeout/5xx/réponse inattendue → 503 ; si `error !== false` ou données invalides → 401/503 selon cas.
- L'utilisateur authentifié est attaché à la requête (`request.user`) pour un usage futur ; aucun stockage local d'utilisateur n'est créé.
- `ANNUAIRE_URL` configurable par variable d'environnement (défaut `http://127.0.0.1:8000`), chargé via `ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] })` pour que `.env.local` (gitignoré) soit bien lu.

## Validation, erreurs, OpenAPI

- `ValidationPipe` global : `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true` ; DTO en classes avec décorateurs `class-validator` et `@Type` (`class-transformer`) pour les nombres, tableaux et objets imbriqués.
- Champs nullable : `null` accepté en `PATCH` pour effacer ; en création un champ absent reste `undefined`/`null` sans passer par `@IsOptional()` qui laisse `null` passer à tort (utiliser `@ValidateIf`).
- Codes : 400 validation/paramètre invalide, 401 non authentifié, 403 compte inactif/accès refusé, 404 ressource absente, 409 conflit d'unicité (slug, nom de catégorie), 413 fichier trop volumineux, 503 annuaire indisponible.
- `@nestjs/swagger` : `DocumentBuilder` avec titre, description, version, schéma `bearer` (`Authorization`), `SwaggerModule.setup('docs', app, document)` ; décorateurs `@ApiTags`, `@ApiOperation`, `@ApiBearerAuth`, `@ApiResponse` sur contrôleurs et DTO ; document accessible sur `/docs`.
- `main.ts` : conserve `NodeAdapter` et `process.env.PORT ?? 3000` ; ajoute le pipe global, la config Swagger et le montage statique `useStaticAssets(uploadDir, { prefix: '/uploads/' })` (ou équivalent NodeAdapter) ; suppression du contrôleur/service sample « Hello World » au profit des modules métier.

## Scripts et import (reportés)

- Aucun script d'import (zip ou JSON) ni parseur PDF n'est écrit dans cette implémentation ; aucune commande npm d'import/parse n'est ajoutée.
- Aucun seed Prisma, aucun chargement de données d'exemple.
- La migration Prisma est appliquée à la base locale `recipy` ; les éventuels scripts d'import et le parseur des 501 PDF seront définis plus tard.
- Le dossier `uploads/` (fichiers photos déposés à l'exécution) est ajouté au `.gitignore`.

## Husky, lint-staged, checks

- Dépendances dev : `husky`, `lint-staged`.
- `package.json` : `"prepare": "husky"` ; scripts `check` = `npm run lint` (oxlint), `typecheck` = `tsc --noEmit` ; correction de l'erreur existante `test/app.e2e-spec.ts` en important `App` depuis `supertest` (`import type { App } from 'supertest'`) au lieu de `supertest/types`.
- `.husky/pre-commit` : `npx lint-staged && npm run check && npm run typecheck`.
- Configuration `lint-staged` : Prettier sur les fichiers stagés (`*.{ts,js,mjs,json,md}`) et oxlint sur les `*.ts` (fix puis restage) ; `format` global sur `src/**/*.ts` et `test/**/*.ts`.
- L'installation de Husky via `prepare` modifie localement `.git/config` (`core.hooksPath`) ; aucune opération de commit/push/branche n'est effectuée par l'agent (accord utilisateur obtenu).

## Tests et vérifications

- Tests unitaires (Vitest) : DTO/validation (cas null vs absent, imbrication), service recettes (règles de remplacement, conflits), guard d'authentification (200/error/401/403/503 avec `fetch` mocké).
- Test e2e : application Nest avec `PrismaService` et/ou `AuthGuard` mockés ou base locale selon faisabilité ; vérifier au minimum routes protégées sans JWT (401), CRUD recette avec token mocké valide via annuaire mocké, validation d'un corps invalide (400), OpenAPI `/docs`. Les tests e2e qui touchent MySQL écrivent dans une base dédiée `recipy_test` (créée/initialisée séparément via `TEST_DATABASE_URL` ou dérivée de `DATABASE_URL`, nettoyée entre les tests) et jamais dans `recipy`.
- Vérifications manuelles après implémentation : `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, démarrage serveur sur port libre, appels curl non authentifiés (401), `/docs` et `/uploads/...`. La vérification authentifiée réelle est laissée à l'utilisateur avec son compte annuaire (pas de génération de JWT avec la clé privée, pas de secret demandé) ; elle est couverte par les tests e2e avec annuaire simulé.
- La migration MySQL sera appliquée à la base locale ; aucun import de données ne sera lancé par l'agent.

## Décisions prises par le builder

- Format des réponses paginées : `{ items, total, page, limit, totalPages }` ; DTO en camelCase français côté API.
- Fichier de suivi : `SUIVI.md` à la racine (mis à jour à chaque étape).
- Nettoyage photo : suppression du fichier local uniquement si aucune autre recette ne le référence.
- Pas de JWT forgé pour les vérifications manuelles ; tests e2e avec annuaire simulé.
- Scripts d'import zip/JSON et parseur PDF : non implémentés dans cette itération (reportés à plus tard).
- Décisions complémentaires validées : `nbPersonnes` ajouté au schéma et à l'API ; base de test dédiée `recipy_test` ; CORS configurable activé ; `recherche` sur titre + description + noms d'ingrédients ; route `GET /recettes/slug/:slug` ajoutée.
- CORS par défaut : si `CORS_ORIGINS` est vide/non défini, autoriser `*` (à restreindre en production via la variable) ; middleware CORS avant les routes et le statique.
- Aucun point de conception en attente de réponse.

## Suivi

Toutes les actions et étapes sont consignées dans `SUIVI.md`.
