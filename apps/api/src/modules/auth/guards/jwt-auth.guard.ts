import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import {
  AuthenticatedUser,
  IS_PUBLIC_KEY
} from '../../../common/decorators/auth.decorators';
import { AuthService } from '../auth.service';
import {
  ACCESS_COOKIE_NAME,
  ADMIN_ACCESS_COOKIE_NAME,
  isAdminRequestPath
} from '../auth.controller';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly authService: AuthService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass()
    ]);

    const request = context.switchToHttp().getRequest<Request>();
    const isAdminRoute = isAdminRequestPath(request);
    // Strict Dual-Session Cookie Resolution:
    // - Admin routes (/api/v1/admin/*) prioritize talknex_admin_access (fallback lets AdminAuthGuard return 403 for CUSTOMER)
    // - Customer/public routes (/api/v1/app/*, /api/v1/auth/*) ONLY read talknex_access (never admin cookie)
    const cookieToken = isAdminRoute
      ? request.cookies?.[ADMIN_ACCESS_COOKIE_NAME] || request.cookies?.[ACCESS_COOKIE_NAME]
      : request.cookies?.[ACCESS_COOKIE_NAME];
    const authHeader = request.headers['authorization'];
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;

    const token = cookieToken || bearerToken;

    if (isPublic) {
      if (token) {
        try {
          const payload = await this.verifyToken(token);
          (request as any).user = this.mapPayload(payload, cookieToken ? 'cookie' : 'bearer');
        } catch {
          // Public route ignores invalid optional tokens
        }
      }
      return true;
    }

    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    try {
      const payload = await this.verifyToken(token);
      const mapped = this.mapPayload(payload, cookieToken ? 'cookie' : 'bearer');
      await this.authService.assertLiveSessionActive(mapped);
      (request as any).user = mapped;
      return true;
    } catch (err: any) {
      if (err?.status === 403) {
        throw err;
      }
      throw new UnauthorizedException('Invalid or expired authentication token');
    }
  }

  private async verifyToken(token: string): Promise<Record<string, any>> {
    return this.jwtService.verifyAsync(token, {
      secret: this.authService.getAccessSecret()
    });
  }

  private mapPayload(
    payload: Record<string, any>,
    authMode: 'cookie' | 'bearer'
  ): AuthenticatedUser {
    return {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      adminRole: payload.adminRole ?? null,
      organizationId: payload.orgId ?? null,
      membershipRole: payload.mRole ?? null,
      sessionId: payload.sid,
      tokenVersion: payload.tv ?? 1,
      authMode
    };
  }
}
