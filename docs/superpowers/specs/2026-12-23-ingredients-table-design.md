# Design — Table référentielle `ingredients` et module `/ingredients`

Date : 2026-12-23

## Intention

Extraire les noms d'ingrédients dans une table référentielle `ingredients` partagée entre les recettes (même principe que `categories` + `recette_categories`). Côté front, un champ texte fera une recherche en direct sur `/ingredients` ; s'il n'y a pas de résultat, le front créera l'ingrédient via `POST /ingredients` puis passera son `ingredientId` dans la recette.

## Approches considérées

1. **Par `ingredientId` uniquement + CRUD `/ingredients`** (retenue par l'utilisateur) : cohérent avec `categorieIds`, pas de doublon involontaire lors de l'enregistrement d'une recette, s'aligne sur le flux front recherche → `POST /ingredients` → création/édition de recette.
2. **Par `nom` avec find-or-create silencieux** : écartée car le front veut gérer explicitement la recherche puis le `POST`.
3. **Hybride (`ingredientId` ou `nom`)** : écartée pour rester minimal et cohérent avec le flux front retenu.

## Schéma Prisma et migration

- Nouveau modèle `Ingredient` (`@@map("ingredients")`) :
  - `id` `Int @id @default(autoincrement())`
  - `nom` `String @unique @db.VarChar(255)` (collation MySQL `utf8mb4_unicode_ci` insensible à la casse)
  - `deletedAt` `DateTime? @map("deleted_at")`
  - relation `recettes RecetteIngredient[]`
- Renommage du modèle existant `Ingredient` en `RecetteIngredient` (`@@map("recette_ingredients")`) :
  - conserve `id`, `recetteId` (`onDelete: Cascade`), `ordre`, `section`, `quantite`, `unite`, `texteBrut`, `deletedAt`
  - remplace `nom` par `ingredientId Int @map("ingredient_id")` + relation `ingredient Ingredient @relation(fields: [ingredientId], references: [id], onDelete: Restrict)`
  - index `@@index([recetteId])` et `@@index([ingredientId])`
- Migration SQL préservant les données existantes :
  1. Créer la table `ingredients`.
  2. `INSERT IGNORE INTO ingredients (nom) SELECT DISTINCT nom FROM recette_ingredients;`
  3. Ajouter la colonne `ingredient_id` nullable à `recette_ingredients`.
  4. Renseigner `ingredient_id` par jointure sur `ingredients.nom = recette_ingredients.nom`.
  5. Passer `ingredient_id` en `NOT NULL`, ajouter index + clé étrangère, supprimer la colonne `nom`.

## Module `/ingredients` (`src/ingredients/`)

Protégé par l'`AuthGuard` global comme `/categories`, même style de contrôleur/service/DTOs :

- `GET /ingredients?recherche=&limit=` : liste `{ id, nom }[]` triée par `nom` asc, hors `deletedAt`.
  - `recherche` (optionnel, string trimmé) : filtre `nom: { contains: recherche }` (insensible à la casse via MySQL).
  - `limit` (optionnel, entier `1..100`) : borne le nombre de résultats pour l'autocomplétion ; sans `limit`, renvoie tous les résultats correspondants.
- `POST /ingredients` : corps `{ nom }` (trimmé, non vide, max 255 car.) → `201 { id, nom }`, `409 Conflict` si doublon (`P2002`).
- `PATCH /ingredients/:id` : corps `{ nom }` (optionnel) → `200 { id, nom }`, `404` si absent/supprimé, `409` si doublon.
- `DELETE /ingredients/:id` : `204` soft delete en transaction sur `ingredients` et les `recette_ingredients` actifs liés (`deletedAt`).

## Impact sur `/recettes`

- Entrée (`IngredientDto` utilisé par `CreerRecetteDto` et `MettreAJourRecetteDto`) : remplace `nom` par `ingredientId` (`@ApiProperty({ type: Number, minimum: 1 })`, `@Type(() => Number) @IsInt() @Min(1)`).
- Validation (`RecettesService.verifierReferences`) : vérifie que tous les `ingredientId` fournis existent avec `deletedAt: null`, sinon `400 BadRequestException('Ingrédient introuvable')`.
- Recherche (`GET /recettes?recherche=...`) : filtre sur `ingredients: { some: { deletedAt: null, ingredient: { deletedAt: null, nom: { contains: recherche } } } }`.
- Mapping/lecture (`includeDetail` et `versRecetteDetail`) : exclut les lignes dont l'ingrédient référencé est soft-deleted (`ingredient: { deletedAt: null }`), expose `{ id, ingredientId, ordre, section, quantite, unite, nom, texteBrut }` dans `IngredientReponseDto` (`nom` vient de la jointure `ingredient.nom`, évite un appel supplémentaire au front).

## Hors périmètre

- Pas de champs supplémentaires sur `ingredients` (pas de slug, pas d'unité par défaut, pas de catégorie d'ingrédient).
- Pas de restauration automatique d'un ingrédient soft-deleted au `POST` (même comportement que `/categories` : `409`).
- Pas de changement sur `etapes`, `variantes`, `categories`, `sources` ni `photos`.

## Décisions laissées à l'implémentation (choix proposés)

- `limit` optionnel (`1..100`) sur `GET /ingredients` pour l'autocomplétion ; sans `limit`, tout est retourné (cohérent avec `GET /categories`).
- Réponse `IngredientReponseDto` conserve `nom` (issu de la jointure) en plus du nouveau champ `ingredientId`.
- `onDelete: Restrict` sur la FK `recette_ingredients.ingredient_id` (le cycle de vie passe par le soft delete).

## Tests et vérifications

- Mettre à jour `src/recettes/dto/recettes.dto.spec.ts` (`ingredientId` au lieu de `nom`).
- Ajouter un test unitaire DTO pour `src/ingredients/` (`ListerIngredientsDto`, `CreerIngredientDto`).
- Mettre à jour `test/recettes.e2e-spec.ts` et ajouter la couverture e2e de `/ingredients` (liste, recherche, création, doublon 409, renommage, suppression logique, `ingredientId` inconnu → 400).
- Exécuter `npx prisma generate`, `npm run lint`, `npx tsc --noEmit --incremental false`, `npm test` (et signaler l'exécution manuelle de `prisma migrate deploy`, `npm run build` et `npm run test:e2e` si MySQL / `dist/` ne sont pas accessibles dans le sandbox).
