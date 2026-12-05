import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { UserRole } from '@talknex/shared';
import { AuthService } from './auth.service';
import { LoginRequestDto } from './dto/auth.dto';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  SkipCsrf
} from '../../common/decorators/auth.decorators';
import { getTrustedClientIp } from '../../common/guards/throttler.guard';
import {
  ADMIN_ACCESS_COOKIE_NAME,
  ADMIN_CSRF_COOKIE_NAME,
  ADMIN_REFRESH_COOKIE_NAME
} from './auth.controller';

function isPlatformAdmin(role?: string | null, adminRole?: string | null): boolean {
  return (role === UserRole.SUPER_ADMIN || role === UserRole.ADMIN) && Boolean(adminRole);
}

@ApiTags('Super Admin Authentication')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly authService: AuthService) {}

  private setAdminCookies(
    res: Response,
    tokens: { accessToken: string; refreshToken: string; csrfToken: string }
  ) {
    const isProd = process.env.NODE_ENV === 'production';

    res.cookie(ADMIN_ACCESS_COOKIE_NAME, tokens.accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 15 * 60 * 1000
    });

    res.cookie(ADMIN_REFRESH_COOKIE_NAME, tokens.refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'strict',
      path: '/api/v1/admin/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.cookie(ADMIN_CSRF_COOKIE_NAME, tokens.csrfToken, {
      httpOnly: false,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
  }

  private clearAdminCookies(res: Response) {
    const isProd = process.env.NODE_ENV === 'production';
    res.clearCookie(ADMIN_ACCESS_COOKIE_NAME, {
      path: '/',
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax'
    });
    res.clearCookie(ADMIN_REFRESH_COOKIE_NAME, {
      path: '/api/v1/admin/auth',
      httpOnly: true,
      secure: isProd,
      sameSite: 'strict'
    });
    res.clearCookie(ADMIN_CSRF_COOKIE_NAME, {
      path: '/',
      httpOnly: false,
      secure: isProd,
      sameSite: 'lax'
    });
  }

  @Post('login')
  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Authenticate Platform Administrator and issue isolated admin cookies' })
  async login(
    @Body() dto: LoginRequestDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const ip = getTrustedClientIp(req);
    const ua = req.headers['user-agent'];
    const result = await this.authService.login(dto, ip, ua);

    if (!isPlatformAdmin(result.session.user.role, result.session.user.adminRole)) {
      await this.authService.logout(result.refreshToken);
      throw new ForbiddenException(
        'Access Denied: This account does not have platform administrator permissions. Please sign in at /login.'
      );
    }

    this.setAdminCookies(res, {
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
  @ApiOperation({ summary: 'Rotate isolated admin refresh token family' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh = req.cookies?.[ADMIN_REFRESH_COOKIE_NAME];
    const ip = getTrustedClientIp(req);
    const ua = req.headers['user-agent'];
    try {
      const result = await this.authService.refresh(rawRefresh, ip, ua);
      if (!isPlatformAdmin(result.session.user.role, result.session.user.adminRole)) {
        await this.authService.logout(result.refreshToken);
        this.clearAdminCookies(res);
        throw new ForbiddenException('Administrative role required');
      }
      this.setAdminCookies(res, {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        csrfToken: result.session.csrfToken
      });
      return result.session;
    } catch (err) {
      this.clearAdminCookies(res);
      throw err;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke active admin session and clear ONLY admin cookies' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const rawRefresh = req.cookies?.[ADMIN_REFRESH_COOKIE_NAME];
    await this.authService.logout(rawRefresh, user?.sessionId);
    this.clearAdminCookies(res);
    return { loggedOut: true };
  }

  @Get('me')
  @ApiOperation({ summary: 'Get active isolated platform administrator session' })
  async me(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    if (!isPlatformAdmin(user.role, user.adminRole)) {
      throw new ForbiddenException('Administrative role required');
    }
    const existingCsrf = req.cookies?.[ADMIN_CSRF_COOKIE_NAME];
    const session = await this.authService.getMe(user, existingCsrf);
    if (!existingCsrf) {
      const isProd = process.env.NODE_ENV === 'production';
      res.cookie(ADMIN_CSRF_COOKIE_NAME, session.csrfToken, {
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
