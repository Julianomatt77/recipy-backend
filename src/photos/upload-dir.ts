import { resolve } from 'node:path';
import { ConfigService } from '@nestjs/config';

export function resoudreDossierUploads(config: ConfigService): string {
  return resolve(config.get<string>('UPLOAD_DIR') ?? 'uploads');
}
