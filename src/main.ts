import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import {NodeAdapter} from "@nestjs/platform-node";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, new NodeAdapter());
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
