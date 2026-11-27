import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { VersioningType } from '@nestjs/common';
import { corsOrigins } from '@wtp/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { readEnv } from './config/app-config';
import { RlsPreflightService } from './common/prisma/rls-preflight.service';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const env = readEnv(app.get(ConfigService));

  const prefixSegments = env.API_PREFIX.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  const versionMatch = prefixSegments.at(-1)?.match(/^v(\d+)$/);
  const versionSegment = versionMatch ? prefixSegments.pop()?.slice(1) : undefined;
  const basePrefix = prefixSegments.join('/');
  if (basePrefix) app.setGlobalPrefix(basePrefix);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: versionSegment ?? '1' });
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({ origin: corsOrigins(env), credentials: true, exposedHeaders: ['X-Report-Truncated'] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  const swaggerConfig = new DocumentBuilder()
    .setTitle('National Waste Traceability Platform API')
    .setDescription('API for Tunisian waste traceability operations. Regulatory rules are configurable and require authority validation.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  await app.init();
  await app.get(RlsPreflightService).enforce();
  await app.listen(env.API_PORT);
}

void bootstrap();
