# Todo — API Recettes

Plan détaillé : `docs/superpowers/plans/2026-12-18-recipy-api.md`
Conception : `docs/superpowers/specs/2026-12-18-recipy-api-design.md`
Suivi : `SUIVI.md`

## Création de l'API

Plan détaillé : `docs/superpowers/plans/2026-12-18-recipy-api.md`
Contrainte : aucune action git par l'agent, seulement des suggestions de commits.

- [x] Task 1 — Dépendances, `prisma.config.ts`, schéma Prisma, migration `init` sur `recipy`
- [x] Task 2 — `PrismaService`, `AuthGuard`, `app.setup.ts` (CORS/ValidationPipe/statique/Swagger), setup e2e `recipy_test`
- [x] Task 3 — Module Catégories + e2e
- [x] Task 4 — Module Sources + e2e
- [x] Task 5 — Upload photos multipart + statique `/uploads` + e2e
- [x] Task 6 — DTOs Recettes, validation, slug + tests
- [x] Task 7 — Module Recettes (service/mapper/controller) + e2e complètes
- [x] Task 8 — Husky/lint-staged/scripts `check`/`typecheck`, vérifications finales, `SUIVI.md` et noms de commits

## Refactoring table référentielle `ingredients`

Design : `docs/superpowers/specs/2026-12-23-ingredients-table-design.md`

- [x] Mettre à jour `prisma/schema.prisma` (`Ingredient` + `RecetteIngredient`), créer la migration SQL et lancer `npx prisma generate` (note : `prisma validate` OK ; `prisma generate` bloqué par les droits `nobody:nogroup` sur `src/generated/prisma/{internal,models}`, vérifié avec client généré dans un dossier temporaire)
- [x] Créer `src/ingredients/` (`GET ?recherche=&limit=`, `POST`, `PATCH`, `DELETE`) et l'enregistrer dans `AppModule`
- [x] Mettre à jour `src/recettes/` (DTOs, mapper, service) pour `ingredientId` + validation + recherche via relation
- [x] Mettre à jour les tests unitaires et e2e (`src/recettes/dto/recettes.dto.spec.ts`, `src/ingredients/dto/ingredients.dto.spec.ts`, `test/e2e-utils.ts`, `test/recettes.e2e-spec.ts`, `test/ingredients.e2e-spec.ts`)
- [x] Vérifier `lint`, `tsc --noEmit --incremental false`, `npm test` et compilation temporaire + Swagger schemas

## Extension photos d’étapes et import PDF

Plan : `docs/superpowers/plans/2026-12-24-import-recettes-pdf.md`

### Task 1 — Schéma Prisma et migration

- [x] Ajouter `EtapePhoto` et la relation `Etape.photos`.
- [x] Créer la migration SQL et mettre à jour le nettoyage e2e.
- [x] Valider le schéma et régénérer le client Prisma.
- [x] Déployer la migration si MySQL est accessible et consigner le résultat.

#### Revue de la Task 1

Migration `20261224144500_etape_photos` appliquée à MySQL. Le sandbox bloquait la connexion locale, le déploiement a réussi hors sandbox après autorisation. Validation et génération Prisma, lint, typecheck, build, 38 tests unitaires et 29 tests e2e réussis sur `recipy_test`. Aucune donnée de recette importée.

### Task 2 — API des photos d’étapes

- [x] Ajouter les tests DTO et les DTO de réponse.
- [x] Inclure et mapper les photos actives dans l’ordre.
- [x] Gérer la création, le remplacement et la suppression des photos d’étapes.
- [x] Conserver les fichiers encore référencés par une recette ou une étape.
- [x] Ajouter les tests e2e et exécuter les vérifications.

#### Revue de la Task 2

Les étapes exposent leurs photos actives dans l’ordre. Le remplacement et la suppression retirent logiquement les anciennes photos et nettoient les fichiers sans référence active. Tests DTO, lint, typecheck, build, 39 tests unitaires et 30 e2e réussis sur `recipy_test`.

### Task 3 — Parseur PDF/XML

- [x] Écrire les tests de regroupement, quantités, liens et XML.
- [x] Implémenter `scripts/lib/import-parser.ts` et l’extraction Poppler.
- [x] Vérifier les tests du parseur.

#### Revue de la Task 3

Regroupement par stem, slugs des homonymes, quantités et association des images par coordonnées validés. La blanquette réelle fournit cinq photos réparties sur les quatre étapes numérotées. Tests ciblés avec Poppler réussis, ainsi que lint, typecheck, build et 57 tests unitaires. Le test PDF réel est optionnel dans la suite courante.

La résolution des imports `.js` vers les sources `.ts` fonctionne sous Vitest. Node 24 exige une compilation dédiée ou une autre stratégie d’exécution, à traiter à l’étape 1 de la Task 4.

### Task 4 — CLI d’import

- [x] Vérifier l’exécution TypeScript avec Node 24.
- [x] Implémenter la CLI, les transactions et la gestion des photos.
- [x] Tester à blanc sur les deux recettes ciblées par le plan.
- [x] Exécuter lint, typecheck, tests et build, puis documenter la revue.

#### Revue de la Task 4

Compilation dédiée via `npm run build:import` et commande `npm run import:recettes`. Les essais à blanc ont validé la blanquette (4 personnes, 5 photos) et les accras (4 personnes, aucune photo, slug désambiguïsé). Les tests de persistance couvrent les transactions, le remplacement des relations et le cache après commit avec Prisma simulé. Lint, typecheck, build et 65 tests unitaires réussis. Aucun import réel ni import global effectué.

Ne pas lancer d’import global.

### Conversion des photos importées en WebP

- [x] Convertir les images extraites avant stockage et calculer leur empreinte sur le WebP.
- [x] Vérifier les tests et l’extraction à blanc ciblée.

Revue — Conversion avec `cwebp` à qualité 85. Les cinq photos de la blanquette ont été converties à blanc. Typecheck, build et 65 tests réussis, dont la vérification du format WebP et de la déduplication.

La Task 4 utilise une compilation TypeScript dédiée pour les imports ESM et le client Prisma. Les essais sont limités aux deux recettes du plan.
