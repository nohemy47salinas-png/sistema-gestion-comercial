import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { origenesPermitidos } from './comun/cors.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  const produccion = process.env.NODE_ENV === 'production';

  // Cabeceras de seguridad; la API solo devuelve JSON.
  app.use(helmet());
  app.disable('x-powered-by');
  // Si está detrás de Render, Railway, etc., toma la IP real del cliente (para el límite de solicitudes).
  if (produccion) app.set('trust proxy', 1);
  // Las solicitudes no necesitan ser grandes (las facturas y archivos van directo a Supabase).
  app.useBodyParser('json', { limit: '200kb' });

  app.enableCors({ origin: origenesPermitidos(process.env.FRONTEND_URL, !produccion || process.env.PERMITIR_RED_LOCAL === '1') });
  app.enableShutdownHooks();

  const puerto = process.env.PORT ?? 3001;
  await app.listen(puerto);
  new Logger('Bodega Rivera API').log(`Escuchando en el puerto ${puerto} (${produccion ? 'producción' : 'desarrollo'})`);
}
await bootstrap();
