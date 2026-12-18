import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resoudreUrlBaseTest } from './test-database.js';

process.env.DATABASE_URL = resoudreUrlBaseTest();
process.env.ANNUAIRE_URL = 'http://annuaire.test';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'recipy-uploads-'));
mkdirSync(process.env.UPLOAD_DIR, { recursive: true });
