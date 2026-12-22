import { BadRequestException, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-node';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resoudreDossierUploads } from './upload-dir.js';
import { PhotosController } from './photos.controller.js';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

@Module({
  imports: [
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const dossier = resoudreDossierUploads(config);
        mkdirSync(dossier, { recursive: true });
        return {
          storage: diskStorage({
            destination: dossier,
            filename: (_req, file, cb) =>
              cb(null, `${randomUUID()}${EXTENSIONS[file.mimetype] ?? ''}`),
          }),
          limits: { fileSize: 5 * 1024 * 1024, files: 1 },
          fileFilter: (_req, file, cb) => {
            if (!Object.hasOwn(EXTENSIONS, file.mimetype)) {
              cb(
                new BadRequestException(
                  'Type de photo non supporté (JPEG, PNG ou WebP attendu)',
                ),
                false,
              );
              return;
            }
            cb(null, true);
          },
        };
      },
    }),
  ],
  controllers: [PhotosController],
})
export class PhotosModule {}
