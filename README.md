# Recipy Backend

API REST de gestion de recettes de cuisine (NestJS 12, TypeScript 6, ESM, Prisma 7 / MySQL).

## Prérequis

- Node.js 24
- MySQL 8 accessible localement
- L'annuaire SSO (`~/www/annuaire`) lancé sur `http://127.0.0.1:8000` pour l'authentification

## Installation

```bash
npm install
```

Copier `.env` vers `.env.local` et renseigner les variables :

| Variable | Rôle | Défaut |
|---|---|---|
| `DATABASE_URL` | URL MySQL Prisma (ex. `mysql://user:pass@127.0.0.1:3306/recipy`) | requis |
| `TEST_DATABASE_URL` | URL MySQL des tests e2e (base `recipy_test` par défaut, dérivée de `DATABASE_URL`) | optionnel |
| `ANNUAIRE_URL` | Base URL de l'annuaire SSO | `http://127.0.0.1:8000` |
| `CORS_ORIGINS` | Origines autorisées séparées par des virgules | `*` |
| `UPLOAD_DIR` | Dossier de stockage des photos | `uploads` |
| `PORT` | Port HTTP | `3000` |

Appliquer les migrations :

```bash
npx prisma migrate deploy
```

## Lancer l'application

```bash
npm run start:dev    # mode watch
npm run start        # sans watch
npm run build && npm run start:prod
```

L'application expose :

- Swagger : `http://localhost:3000/docs` (JSON : `/docs-json`)
- Fichiers statiques : `/uploads/...`
- Routes métier à venir (protégées par JWT Bearer) : `/recettes`, `/categories`, `/sources`, `/photos`

## Authentification

Toutes les routes API exigent `Authorization: Bearer <jwt>`. Le guard global appelle
`GET {ANNUAIRE_URL}/verifier-droits` à chaque requête (timeout 5 s) et attache
l'utilisateur à `request.user`. Les préflights `OPTIONS`, `/docs` et `/uploads`
restent publics.

## Tests et qualité

```bash
npm test             # tests unitaires (Vitest)
npm run test:e2e     # tests e2e sur la base recipy_test
npm run lint         # oxlint
npm run format       # prettier
npm run build        # build + vérification TypeScript
npx tsc --noEmit     # typecheck seul
```

Les tests e2e créent automatiquement la base `recipy_test` et y appliquent les
migrations ; la base `recipy` n'est jamais touchée.

## Structure

- `src/auth` : `AuthGuard` et types utilisateur annuaire
- `src/prisma` : `PrismaModule`, `PrismaService`, helpers d'erreurs Prisma
- `src/photos` : résolution du dossier d'uploads
- `src/app.setup.ts` : CORS, `ValidationPipe`, statique `/uploads`, Swagger
- `prisma/` : schéma et migrations
- `test/` : setup e2e (`global-setup.ts`, `setup-e2e.ts`, `test-database.ts`)
- `docs/superpowers/` et `SUIVI.md` : conception, plan et suivi
