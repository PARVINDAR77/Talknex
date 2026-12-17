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

export function getAllowedCorsOrigins(): Set<string> {
  const raw =
    process.env.CORS_ORIGIN ??
    'http://localhost:3000,https://emperornexus.com,https://www.emperornexus.com,https://talknex.com';
  return new Set(
    raw
      .split(',')
      .map((o) => o.trim())
      .filter((o) => o.length > 0 && o !== '*')
  );
}

const MAX_JSON_BODY_BYTES = 1_048_576; // 1 MB JSON payload cap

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

  const isProd = process.env.NODE_ENV === 'production';

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"]
        }
      },
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts: isProd
        ? { maxAge: 31536000, includeSubDomains: true, preload: true }
        : false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginEmbedderPolicy: false
    })
  );

  // Enforce Permissions-Policy & 1MB JSON payload cap early (preserves Nest rawBody buffer)
  app.use((req: any, res: any, next: () => void) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
    );
    const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
    const contentLength = Number(req.headers?.['content-length'] || 0);
    if (
      contentType.includes('application/json') &&
      Number.isFinite(contentLength) &&
      contentLength > MAX_JSON_BODY_BYTES
    ) {
      return res.status(413).json({
        success: false,
        statusCode: 413,
        message: 'JSON payload exceeds maximum 1 MB limit'
      });
    }
    return next();
  });

  app.use(cookieParser());

  app.enableCors((req: any, callback: (err: Error | null, options?: any) => void) => {
    const reqPath = String(req?.path || req?.originalUrl || '').split('?')[0];
    if (reqPath.startsWith('/api/v1/widget')) {
      callback(null, {
        origin: true,
        credentials: false,
        methods: ['GET', 'HEAD', 'POST', 'OPTIONS'],
        allowedHeaders: [
          'Content-Type',
          'X-Widget-Key',
          'X-Request-Id',
          'Idempotency-Key'
        ]
      });
      return;
    }

    callback(null, {
      origin: (
        origin: string | undefined,
        originCallback: (err: Error | null, allow?: boolean) => void
      ) => {
        const allowed = getAllowedCorsOrigins();
        if (!origin || allowed.has(origin)) {
          originCallback(null, true);
        } else {
          originCallback(new ForbiddenException('CORS origin denied'), false);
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
