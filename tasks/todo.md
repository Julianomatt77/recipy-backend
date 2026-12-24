# Todo — API Recettes

Plan détaillé : `docs/superpowers/plans/2026-12-18-recipy-api.md`
Conception : `docs/superpowers/specs/2026-12-18-recipy-api-design.md`
Suivi : `SUIVI.md`

## Extension photos d’étapes et import PDF

Plan : `docs/superpowers/plans/2026-12-24-import-recettes-pdf.md`

### Task 1 — Schéma Prisma et migration

- [x] Ajouter `EtapePhoto` et la relation `Etape.photos`.
- [x] Créer la migration SQL et mettre à jour le nettoyage e2e.
- [x] Valider le schéma et régénérer le client Prisma.
- [x] Déployer la migration si MySQL est accessible et consigner le résultat.

Les Tasks 2 et suivantes restent à réaliser selon le plan.

#### Revue de la Task 1

Migration `20261224144500_etape_photos` appliquée à MySQL. Le sandbox bloquait la connexion locale, le déploiement a réussi hors sandbox après autorisation. Validation et génération Prisma, lint, typecheck, build, 38 tests unitaires et 29 tests e2e réussis sur `recipy_test`. Aucune donnée de recette importée.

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
