import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import * as crypto from 'node:crypto';

@Injectable()
export class InternalServiceGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.configService.get<string>('INTERNAL_SERVICE_SECRET')?.trim();
    if (!expected) {
      throw new ForbiddenException('Internal service authentication is not configured');
    }

    const request = context.switchToHttp().getRequest<Request>();
    const rawHeader = request.headers['x-talknex-internal-secret'];
    const provided = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

    if (!provided) {
      throw new UnauthorizedException('Missing internal service secret');
    }

    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new ForbiddenException('Invalid internal service secret');
    }

    return true;
  }
}
