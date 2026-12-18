import { existsSync } from 'node:fs';

if (!process.env.DATABASE_URL) {
  for (const fichier of ['.env.local', '.env']) {
    if (existsSync(fichier)) {
      process.loadEnvFile(fichier);
      break;
    }
  }
}

export function resoudreUrlBaseTest(): string {
  if (process.env.TEST_DATABASE_URL) {
    return process.env.TEST_DATABASE_URL;
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL est requise pour les tests e2e');
  }
  const urlTest = new URL(url);
  urlTest.pathname = `${urlTest.pathname.replace(/\/$/, '')}_test`;
  return urlTest.toString();
}
