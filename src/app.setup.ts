import { mkdirSync } from 'node:fs';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestNodeApplication } from '@nestjs/platform-node';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { resoudreDossierUploads } from './photos/upload-dir.js';

export function configurerApplication(app: INestApplication): void {
  const config = app.get(ConfigService);

  // Monté avant le statique pour que /uploads réponde aussi en cross-origin.
  const origines = config.get<string>('CORS_ORIGINS');
  app.enableCors({
    origin: origines
      ? origines
          .split(',')
          .map((origine) => origine.trim())
          .filter(Boolean)
      : '*',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const dossierUploads = resoudreDossierUploads(config);
  mkdirSync(dossierUploads, { recursive: true });
  // useStaticAssets existe sur le NodeAdapter mais pas sur l'interface générique.
  (app as NestNodeApplication).useStaticAssets(dossierUploads, {
    prefix: '/uploads/',
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Recipy API')
    .setDescription('API REST de recettes de cuisine')
    .setVersion('1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'bearer',
    )
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);
}
