import { execFileSync } from 'node:child_process';
import mariadb from 'mariadb';
import { resoudreUrlBaseTest } from './test-database.js';

export default async function globalSetup(): Promise<void> {
  const urlTest = resoudreUrlBaseTest();
  const url = new URL(urlTest);
  const nomBase = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!/^[a-zA-Z0-9_]+$/.test(nomBase)) {
    throw new Error('Nom de base de test invalide');
  }

  const connexion = await mariadb.createConnection({
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    allowPublicKeyRetrieval: true,
  });
  try {
    await connexion.query(
      `CREATE DATABASE IF NOT EXISTS \`${nomBase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await connexion.end();
  }

  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: urlTest },
    stdio: 'pipe',
  });
}
