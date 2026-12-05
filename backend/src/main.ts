import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Acepta el frontend configurado y cualquier equipo de la red local (tablet, celular)
  // que abra el sistema en el puerto 3000.
  app.enableCors({
    origin: [
      process.env.FRONTEND_URL ?? 'http://localhost:3000',
      /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):3000$/,
    ],
  });
  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
