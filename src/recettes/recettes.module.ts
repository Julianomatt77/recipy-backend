import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { RecettesController } from './recettes.controller.js';
import { RecettesService } from './recettes.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [RecettesController],
  providers: [RecettesService],
})
export class RecettesModule {}
