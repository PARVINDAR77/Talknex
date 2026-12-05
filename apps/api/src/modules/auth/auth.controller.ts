import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  ForbiddenException
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { UserRole } from '@talknex/shared';
import { AuthService } from './auth.service';
import { LoginRequestDto, RegisterRequestDto } from './dto/auth.dto';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  SkipCsrf
} from '../../common/decorators/auth.decorators';
import { getTrustedClientIp } from '../../common/guards/throttler.guard';

export const ACCESS_COOKIE_NAME = 'talknex_access';
export const REFRESH_COOKIE_NAME = 'talknex_refresh';
export const CSRF_COOKIE_NAME = 'talknex_csrf';

export const ADMIN_ACCESS_COOKIE_NAME = 'talknex_admin_access';
export const ADMIN_REFRESH_COOKIE_NAME = 'talknex_admin_refresh';
export const ADMIN_CSRF_COOKIE_NAME = 'talknex_admin_csrf';

export function isAdminRequestPath(req: Request): boolean {
  const raw = (req.originalUrl || req.url || req.path || '').split('?')[0];
  return (
    raw === '/admin' ||
    raw.startsWith('/admin/') ||
    raw === '/api/v1/admin' ||
    raw.startsWith('/api/v1/admin/')
  );
}

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private setAuthCookies(
    res: Response,
    tokens: { accessToken: string; refreshToken: string; csrfToken: string }
  ) {
    const isProd = process.env.NODE_ENV === 'production';

    res.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 15 * 60 * 1000
    });

    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.cookie(CSRF_COOKIE_NAME, tokens.csrfToken, {
      httpOnly: false,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
  }

  private clearAuthCookies(res: Response) {
    const isProd = process.env.NODE_ENV === 'production';
    res.clearCookie(ACCESS_COOKIE_NAME, { path: '/', httpOnly: true, secure: isProd, sameSite: 'lax' });
    res.clearCookie(REFRESH_COOKIE_NAME, {
      path: '/api/v1/auth',
      httpOnly: true,
      secure: isProd,
      sameSite: 'strict'
    });
    res.clearCookie(CSRF_COOKIE_NAME, { path: '/', httpOnly: false, secure: isProd, sameSite: 'lax' });
  }

  @Post('register')
  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Register a new workspace owner account' })
  async register(
    @Body() dto: RegisterRequestDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const ip = getTrustedClientIp(req);
    const ua = req.headers['user-agent'];
    const result = await this.authService.register(dto, ip, ua);
    this.setAuthCookies(res, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      csrfToken: result.session.csrfToken
    });
    return result.session;
  }

  @Post('login')
  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Authenticate user and issue session cookies' })
  async login(
    @Body() dto: LoginRequestDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const ip = getTrustedClientIp(req);
    const ua = req.headers['user-agent'];
    const result = await this.authService.login(dto, ip, ua);

    // Strictly separate Super Admin Console (/admin/login) from Customer Workspace login (/login)
    if (
      dto.portal === 'customer' &&
      (result.session.user.role === UserRole.SUPER_ADMIN ||
        result.session.user.role === UserRole.ADMIN)
    ) {
      await this.authService.logout(result.refreshToken);
      throw new ForbiddenException(
        'This is a Platform Administrator account. Please sign in through the Super Admin Console (/admin/login).'
      );
    }

    this.setAuthCookies(res, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      csrfToken: result.session.csrfToken
    });
    return result.session;
  }

  @Post('refresh')
  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Rotate refresh token family and issue new access session' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    const ip = getTrustedClientIp(req);
    const ua = req.headers['user-agent'];
    try {
      const result = await this.authService.refresh(rawRefresh, ip, ua);
      this.setAuthCookies(res, {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        csrfToken: result.session.csrfToken
      });
      return result.session;
    } catch (err) {
      this.clearAuthCookies(res);
      throw err;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke active session and clear authentication cookies' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    await this.authService.logout(rawRefresh, user?.sessionId);
    this.clearAuthCookies(res);
    return { loggedOut: true };
  }

  @Get('me')
  @ApiOperation({ summary: 'Get active authenticated user, organization, and CSRF token' })
  async me(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const existingCsrf = req.cookies?.[CSRF_COOKIE_NAME];
    const session = await this.authService.getMe(user, existingCsrf);
    if (!existingCsrf) {
      const isProd = process.env.NODE_ENV === 'production';
      res.cookie(CSRF_COOKIE_NAME, session.csrfToken, {
        httpOnly: false,
        secure: isProd,
        sameSite: 'lax',
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000
      });
    }
    return session;
  }
}
