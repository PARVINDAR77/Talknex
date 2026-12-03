import {
  ForbiddenException,
  INestApplication,
  ValidationPipe
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AllExceptionsFilter } from './filters/http-exception.filter';
import { TransformInterceptor } from './interceptors/transform.interceptor';

function getAllowedCorsOrigins(): Set<string> {
  const raw =
    process.env.CORS_ORIGIN ?? 'http://localhost:3000,https://talknex.com';
  return new Set(
    raw
      .split(',')
      .map((o) => o.trim())
      .filter((o) => o.length > 0 && o !== '*')
  );
}

export function configureApp(app: INestApplication): void {
  const httpAdapter = app.getHttpAdapter().getInstance();
  if (typeof httpAdapter?.disable === 'function') {
    httpAdapter.disable('x-powered-by');
  }
  if (typeof httpAdapter?.set === 'function') {
    const rawHops = process.env.TRUST_PROXY_HOPS;
    const hops = rawHops !== undefined && rawHops !== '' ? Number(rawHops) : 0;
    httpAdapter.set('trust proxy', Number.isFinite(hops) && hops > 0 ? hops : false);
  }

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false
    })
  );
  app.use(cookieParser());

  app.enableCors({
    origin: (origin, callback) => {
      const allowed = getAllowedCorsOrigins();
      if (!origin || allowed.has(origin)) {
        callback(null, true);
      } else {
        callback(new ForbiddenException('CORS origin denied'), false);
      }
    },
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'Idempotency-Key',
      'X-Request-Id',
      'X-Razorpay-Signature'
    ],
    credentials: true
  });

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true }
    })
  );

  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new TransformInterceptor(app.get(Reflector)));
}
