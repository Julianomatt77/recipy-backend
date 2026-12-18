# CLAUDE.md

Mirror of `AGENTS.md` for Claude Code; keep both files in sync.

## Workflow (from `.agents/rules/workflow.md`)

Follow `.agents/rules/workflow.md` on every task (mirror: `.claude/rules/workflow.md`):

- **Plan mode by default**: enter plan mode for any non-trivial task (3+ steps or architectural decisions). Write the plan with checkable items to `tasks/todo.md`, verify it before implementation, and mark items off as you go. If work goes sideways, stop and re-plan; use plan mode for verification too.
- **Subagents**: offload research, exploration, and parallel analysis to subagents; one task per subagent.
- **Self-improvement loop**: after any correction from the user, record the pattern in `tasks/lessons.md` and review lessons at session start.
- **Verification before done**: never mark a task complete without proving it works — run the relevant checks, diff behaviour against main when relevant, and add a review section to `tasks/todo.md`.
- **Elegance (balanced)**: for non-trivial changes, pause and ask whether there is a more elegant solution; skip for simple, obvious fixes.
- **Autonomous bug fixing**: given a bug report, read the logs/errors/failing tests and fix the root cause without hand-holding, including failing CI.
- **Core principles**: simplest change possible, minimal impact, root causes only, no temporary fixes.

## Commands

- `npm test` — Vitest unit tests (`**/*.spec.ts`). Run one file with `npx vitest run src/app.controller.spec.ts`.
- `npm run test:e2e` — e2e tests (`**/*.e2e-spec.ts`, config `vitest.config.e2e.ts`).
- `npm run lint` — oxlint on `src/` and `test/`. `npm run format` — Prettier on both.
- `npm run build` — `nest build` (typechecks `src/` via `tsconfig.build.json`, which excludes tests).
- `npm run start:dev` — watch mode. `npm run start:prod` — `node dist/main` after a build.
- Known issue: `npx tsc --noEmit` fails on `test/app.e2e-spec.ts` (`Cannot find module 'supertest/types'`); rely on `npm run build` for app typechecking.

## Stack and quirks

- NestJS 12 (`@nestjs/core` 12.x), TypeScript 6, ESM (`"type": "module"` in `package.json`). Relative imports must end in `.js` (e.g. `./app.module.js`); use `import.meta.dirname`, not `__dirname`. tsconfig uses `nodenext`, `strict: true`, `isolatedModules`.
- `src/main.ts` boots with `NodeAdapter` from `@nestjs/platform-node` (the fastest HTTP adapter) and listens on `process.env.PORT ?? 3000`.
- `src/app.module.ts` imports `ConfigModule.forRoot()` (loads `.env`; `.env.local` is gitignored) and registers `AppController`/`AppService`, still the starter "Hello World!" sample.
- Tests use Vitest 4 with `globals: true` (`describe`/`it`/`expect` need no import). Unit tests sit beside the code as `*.spec.ts`; e2e tests live in `test/`.
- When a task says how to test, follow it; otherwise cover the behaviour you change with focused tests rather than adding broad e2e suites.
- No CI config is committed. `.oxlintrc.json` turns off `@typescript-eslint/no-explicit-any` and warns on `@typescript-eslint/no-floating-promises`.

## NestJS guidance and skills

NestJS APIs move fast: check https://docs.nestjs.com/llms.txt or the installed version before relying on memory. Official NestJS agent skills are installed in `.agents/skills/` and mirrored in `.claude/skills/`; update them with `npx @nestjs/skills add --agent all`. Load the matching skill before working in its area:

- `nestjs` — framework basics and common agent mistakes
- `nestjs-feature` — modules, controllers, services, validation, HTTP/SSE endpoints
- `nestjs-data` — persistence with `@nestjs/drizzle` / `@nestjs/typeorm`
- `nestjs-auth` — `@nestjs/authentication` and `@nestjs/authorization`
- `nestjs-testing` — unit/e2e testing with `@nestjs/testing` + Vitest
- `nestjs-production` — config, observability, health checks, rate limiting, OpenAPI

NestJS conventions to keep:

- Prefer first-party `@nestjs/*` packages over adding another library when one exists; the `nestjs` skill links the full list.
- Request validation uses Standard Schema (Zod, Valibot, ArkType, ...) via `StandardSchemaValidationPipe` with `@Body({ schema })` / `@Param('id', { schema })`; `class-validator` still works through `ValidationPipe`.
- A route handler can return a web `Response`, `ReadableStream`, or async generator, and Nest streams it as it is produced.

## GBrain Configuration (configured by /setup-gbrain)
- Mode: local-stdio
- Engine: pglite
- Config file: ~/.gbrain/config.json (mode 0600)
- Setup date: 2026-12-18
- MCP registered: Claude Code, OpenCode
- Artifacts sync: off
- Current repo policy: read-write
