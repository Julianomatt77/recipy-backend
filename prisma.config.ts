import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// loadEnvFile keeps the first value it sees, so .env.local wins over .env (placeholders).
for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
