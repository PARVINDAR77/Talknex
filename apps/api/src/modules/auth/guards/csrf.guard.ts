import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import * as crypto from 'node:crypto';
import {
  IS_PUBLIC_KEY,
  SKIP_CSRF_KEY,
  AuthenticatedUser
} from '../../../common/decorators/auth.decorators';
import {
  ADMIN_CSRF_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  isAdminRequestPath
} from '../auth.controller';
import { getAllowedCorsOrigins } from '../../../common/app-config';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function extractOriginFromHeader(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method.toUpperCase())) {
      return true;
    }

    const skipCsrf = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (skipCsrf) {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    const user = (request as any).user as AuthenticatedUser | undefined;

    if (isPublic && !user) {
      return true;
    }

    const isAdminRoute = isAdminRequestPath(request);
    const cookieCsrf = isAdminRoute
      ? request.cookies?.[ADMIN_CSRF_COOKIE_NAME] || request.cookies?.[CSRF_COOKIE_NAME]
      : request.cookies?.[CSRF_COOKIE_NAME];

    // Non-browser Bearer token API clients without session cookies skip CSRF double-submit
    if (user?.authMode === 'bearer' && !cookieCsrf) {
      return true;
    }

    // Defense-in-depth: if browser sends Origin or Referer, it MUST match allowlisted CORS origins
    const originHeader = Array.isArray(request.headers['origin'])
      ? request.headers['origin'][0]
      : request.headers['origin'];
    const refererHeader = Array.isArray(request.headers['referer'])
      ? request.headers['referer'][0]
      : request.headers['referer'];

    const incomingOrigin =
      extractOriginFromHeader(originHeader) || extractOriginFromHeader(refererHeader);
    if (incomingOrigin) {
      const allowed = getAllowedCorsOrigins();
      const host = request.headers['host'];
      const sameHostAllowed =
        host &&
        (incomingOrigin === `https://${host}` || incomingOrigin === `http://${host}`);
      if (!allowed.has(incomingOrigin) && !sameHostAllowed) {
        throw new ForbiddenException('Origin not permitted for authenticated mutation');
      }
    }

    const headerCsrf = request.headers['x-csrf-token'];
    const headerValue = Array.isArray(headerCsrf) ? headerCsrf[0] : headerCsrf;

    if (!cookieCsrf || !headerValue || typeof headerValue !== 'string') {
      throw new ForbiddenException('Missing CSRF token');
    }

    const a = Buffer.from(cookieCsrf, 'utf8');
    const b = Buffer.from(headerValue, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new ForbiddenException('Invalid CSRF token');
    }

    return true;
  }
}
