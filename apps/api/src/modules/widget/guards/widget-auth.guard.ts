import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

export function normalizeOriginUrl(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

@Injectable()
export class WidgetAuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService
  ) {}

  private extractHeader(req: Request, name: string): string | undefined {
    const val = req.headers[name.toLowerCase()];
    if (Array.isArray(val)) return val[0]?.trim();
    return typeof val === 'string' ? val.trim() : undefined;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const method = (request.method || 'GET').toUpperCase();

    const headerKey = this.extractHeader(request, 'x-widget-key');
    const queryKey =
      method === 'GET' && typeof request.query?.key === 'string'
        ? request.query.key.trim()
        : undefined;

    const publicKey = headerKey || queryKey;
    if (!publicKey) {
      throw new UnauthorizedException('Invalid or missing widget key');
    }

    const config = await this.prisma.websiteWidgetConfig.findUnique({
      where: { publicKey }
    });

    if (!config) {
      throw new UnauthorizedException('Invalid or missing widget key');
    }

    if (!config.enabled) {
      throw new ForbiddenException('Website widget is disabled for this workspace');
    }

    const rawOrigin = this.extractHeader(request, 'origin');
    const rawReferer = this.extractHeader(request, 'referer');

    const parsedOrigin = rawOrigin ? normalizeOriginUrl(rawOrigin) : null;
    if (rawOrigin && !parsedOrigin) {
      throw new ForbiddenException('Origin is not allowlisted for this widget');
    }

    const parsedReferer = rawReferer ? normalizeOriginUrl(rawReferer) : null;
    if (rawReferer && !parsedReferer) {
      throw new ForbiddenException('Origin is not allowlisted for this widget');
    }

    const originsToCheck = [parsedOrigin, parsedReferer].filter(
      (origin): origin is string => Boolean(origin)
    );
    const normalizedOrigin = parsedOrigin || parsedReferer || null;

    if (originsToCheck.length > 0) {
      // Case A: Browser call with Origin and/or Referer present (validate ALL present headers)
      if (!config.allowAnyOrigin) {
        const allowlisted = Array.isArray(config.allowedOrigins)
          ? config.allowedOrigins
              .map((o) => normalizeOriginUrl(o))
              .filter((o): o is string => Boolean(o))
          : [];

        const siteUrl = normalizeOriginUrl(
          this.configService.get<string>('NEXT_PUBLIC_SITE_URL')
        );

        const allAllowed = originsToCheck.every(
          (origin) =>
            allowlisted.includes(origin) || (siteUrl !== null && origin === siteUrl)
        );

        if (!allAllowed) {
          throw new ForbiddenException('Origin is not allowlisted for this widget');
        }
      }
    } else {
      // Case B: Server-to-Server / Headless REST call without Origin or Referer
      if (!(config.allowAnyOrigin && Boolean(headerKey))) {
        throw new ForbiddenException(
          'Origin header or allowAnyOrigin is required for widget access'
        );
      }
    }

    (request as any).widgetConfig = config;
    (request as any).widgetOrigin = normalizedOrigin;
    return true;
  }
}
