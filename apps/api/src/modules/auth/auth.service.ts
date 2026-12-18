import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
  HttpException,
  HttpStatus,
  Logger
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import {
  AuthProvider,
  OrgMemberRole,
  OrganizationModel,
  OrganizationStatus,
  UserModel,
  UserRole,
  paiseToInrNumber
} from '@talknex/shared';
import { AuthSessionResponse } from '@talknex/contracts';
import { LoginRequestDto, RegisterRequestDto } from './dto/auth.dto';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ACCESS_TTL_SECONDS = 15 * 60;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly accessSecret: string;
  private dummyHashPromise: Promise<string> | null = null;
  private readonly localLockout = new Map<string, { fails: number; blockedUntil: number; expiresAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly cache: CacheService
  ) {
    const envSecret = this.configService.get<string>('JWT_ACCESS_SECRET')?.trim();
    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
    const isPlaceholder =
      !envSecret ||
      /^change[_-]?me/i.test(envSecret) ||
      /^0+$/.test(envSecret);

    if (envSecret && envSecret.length >= 32 && !(nodeEnv === 'production' && isPlaceholder)) {
      this.accessSecret = envSecret;
    } else if (nodeEnv === 'production') {
      throw new Error(
        'JWT_ACCESS_SECRET (min 32 chars, non-placeholder) is required in production'
      );
    } else if (envSecret && envSecret.length >= 16) {
      this.accessSecret = envSecret;
    } else {
      this.logger.warn(
        'JWT_ACCESS_SECRET not configured; using ephemeral signing secret for non-production runtime.'
      );
      this.accessSecret = crypto.randomBytes(32).toString('hex');
    }
  }

  getAccessSecret(): string {
    return this.accessSecret;
  }

  private getDummyHash(): Promise<string> {
    if (!this.dummyHashPromise) {
      this.dummyHashPromise = argon2.hash('TalkNexDummyPassword#2026', {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1
      });
    }
    return this.dummyHashPromise;
  }

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1
    });
  }

  private sha256(input: string): string {
    return crypto.createHash('sha256').update(input).digest('hex');
  }

  generateCsrfToken(): string {
    return crypto.randomBytes(24).toString('hex');
  }

  private slugify(input: string): string {
    const base = input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const suffix = crypto.randomBytes(3).toString('hex');
    return `${base || 'workspace'}-${suffix}`;
  }

  private toSafeUser(user: any): UserModel {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      adminRole: user.adminRole ?? null,
      authProvider: user.authProvider ?? AuthProvider.LOCAL,
      isActive: user.isActive ?? true,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLoginAt: user.lastLoginAt ?? null
    };
  }

  private toSafeOrganization(org: any): OrganizationModel | null {
    if (!org) return null;
    const balancePaise = BigInt(org.walletBalancePaise ?? 0);
    const reservedPaise = BigInt(org.reservedPaise ?? 0);
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      businessEmail: org.businessEmail,
      phone: org.phone ?? null,
      industry: org.industry,
      status: org.status,
      planId: org.planId ?? null,
      walletBalancePaise: balancePaise.toString(),
      reservedPaise: reservedPaise.toString(),
      walletBalanceInr: paiseToInrNumber(balancePaise),
      createdAt: org.createdAt,
      updatedAt: org.updatedAt
    };
  }

  private signAccessToken(payload: {
    sub: string;
    email: string;
    name: string;
    role: string;
    adminRole: string | null;
    orgId: string | null;
    mRole: string | null;
    sid: string;
    tv: number;
  }): string {
    return this.jwtService.sign(payload, {
      secret: this.accessSecret,
      expiresIn: ACCESS_TTL_SECONDS
    });
  }

  async register(
    dto: RegisterRequestDto,
    ipAddress?: string,
    userAgent?: string
  ): Promise<{
    session: AuthSessionResponse;
    accessToken: string;
    refreshToken: string;
  }> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await this.hashPassword(dto.password);
    const refreshToken = crypto.randomBytes(48).toString('base64url');
    const refreshTokenHash = this.sha256(refreshToken);
    const familyId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          name: dto.name.trim(),
          passwordHash,
          role: UserRole.CUSTOMER,
          authProvider: AuthProvider.LOCAL,
          isActive: true,
          tokenVersion: 1,
          lastLoginAt: new Date()
        }
      });

      const defaultPlan = await tx.pricingPlan.findFirst({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' }
      });

      const organization = await tx.organization.create({
        data: {
          name: dto.organizationName.trim(),
          slug: this.slugify(dto.organizationName),
          businessEmail: email,
          phone: dto.phone?.trim() || null,
          industry: dto.industry.trim(),
          status: OrganizationStatus.ACTIVE,
          planId: defaultPlan?.id ?? null,
          walletBalancePaise: 0n,
          reservedPaise: 0n
        }
      });

      if (defaultPlan) {
        const now = new Date();
        const trialEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
        await tx.subscription.create({
          data: {
            organizationId: organization.id,
            planId: defaultPlan.id,
            status: 'TRIAL' as any,
            billingCycle: 'MONTHLY' as any,
            currentPeriodStart: now,
            currentPeriodEnd: trialEnd,
            autoRenew: true
          }
        });
      }

      const membership = await tx.organizationMember.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          role: OrgMemberRole.OWNER
        }
      });

      const userSession = await tx.userSession.create({
        data: {
          userId: user.id,
          organizationId: organization.id,
          familyId,
          refreshTokenHash,
          replacedById: null,
          revokedAt: null,
          expiresAt,
          ipAddress: ipAddress || null,
          userAgent: userAgent || null
        }
      });

      await tx.auditLog.create({
        data: {
          action: 'AUTH_REGISTER',
          entityType: 'User',
          entityId: user.id,
          actorId: user.id,
          actorName: user.name,
          actorEmail: user.email,
          payload: { organizationId: organization.id }
        }
      });

      return { user, organization, membership, userSession };
    });

    const csrfToken = this.generateCsrfToken();
    const accessToken = this.signAccessToken({
      sub: created.user.id,
      email: created.user.email,
      name: created.user.name,
      role: created.user.role,
      adminRole: created.user.adminRole ?? null,
      orgId: created.organization.id,
      mRole: created.membership.role,
      sid: created.userSession.id,
      tv: created.user.tokenVersion
    });

    return {
      session: {
        user: this.toSafeUser(created.user),
        organization: this.toSafeOrganization(created.organization),
        membershipRole: created.membership.role as OrgMemberRole,
        csrfToken
      },
      accessToken,
      refreshToken
    };
  }

  async login(
    dto: LoginRequestDto,
    ipAddress?: string,
    userAgent?: string
  ): Promise<{
    session: AuthSessionResponse;
    accessToken: string;
    refreshToken: string;
  }> {
    const email = dto.email.trim().toLowerCase();
    const clientIp = (ipAddress || 'unknown').replace(/^::ffff:/, '');
    await this.assertNotLockedOut(clientIp, email);

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        organizationMemberships: {
          include: { organization: true },
          orderBy: { createdAt: 'asc' }
        }
      }
    });

    const hashToVerify = user?.passwordHash || (await this.getDummyHash());
    let passwordMatches = false;
    try {
      passwordMatches = await argon2.verify(hashToVerify, dto.password);
    } catch {
      passwordMatches = false;
    }

    if (!user || !passwordMatches) {
      await this.recordLoginFailure(clientIp, email);
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.clearLoginFailures(clientIp, email);

    if (!user.isActive) {
      throw new UnauthorizedException('Account is inactive or suspended');
    }

    const membership = user.organizationMemberships?.[0] ?? null;
    const organization = membership?.organization ?? null;

    if (
      user.role === UserRole.CUSTOMER &&
      organization &&
      organization.status === OrganizationStatus.SUSPENDED
    ) {
      throw new ForbiddenException(
        'Your organization workspace is currently suspended. Please contact TalkNex support.'
      );
    }

    const refreshToken = crypto.randomBytes(48).toString('base64url');
    const refreshTokenHash = this.sha256(refreshToken);
    const familyId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

    const userSession = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() }
      });

      return tx.userSession.create({
        data: {
          userId: user.id,
          organizationId: organization?.id ?? null,
          familyId,
          refreshTokenHash,
          replacedById: null,
          revokedAt: null,
          expiresAt,
          ipAddress: ipAddress || null,
          userAgent: userAgent || null
        }
      });
    });

    const csrfToken = this.generateCsrfToken();
    const accessToken = this.signAccessToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      adminRole: user.adminRole ?? null,
      orgId: organization?.id ?? null,
      mRole: membership?.role ?? null,
      sid: userSession.id,
      tv: user.tokenVersion
    });

    return {
      session: {
        user: this.toSafeUser(user),
        organization: this.toSafeOrganization(organization),
        membershipRole: (membership?.role as OrgMemberRole) ?? null,
        csrfToken
      },
      accessToken,
      refreshToken
    };
  }

  async refresh(
    rawRefreshToken: string | undefined,
    ipAddress?: string,
    userAgent?: string
  ): Promise<{
    session: AuthSessionResponse;
    accessToken: string;
    refreshToken: string;
  }> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }

    const tokenHash = this.sha256(rawRefreshToken);

    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.userSession.findUnique({
        where: { refreshTokenHash: tokenHash },
        include: {
          user: {
            include: {
              organizationMemberships: {
                include: { organization: true },
                orderBy: { createdAt: 'asc' }
              }
            }
          }
        }
      });

      if (!existing) {
        return { status: 'INVALID' as const };
      }

      if (existing.replacedById) {
        // Refresh token reuse detected — revoke entire token family and commit before throwing
        await tx.userSession.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: new Date() }
        });
        await tx.auditLog.create({
          data: {
            action: 'AUTH_REFRESH_TOKEN_REUSE_DETECTED',
            entityType: 'UserSession',
            entityId: existing.id,
            actorId: existing.userId,
            payload: { familyId: existing.familyId, ipAddress }
          }
        });
        return { status: 'REUSE_DETECTED' as const };
      }

      if (existing.revokedAt) {
        return { status: 'REVOKED' as const };
      }

      if (existing.expiresAt <= new Date()) {
        return { status: 'EXPIRED' as const };
      }

      if (!existing.user || !existing.user.isActive) {
        return { status: 'INACTIVE' as const };
      }

      const membership = existing.user.organizationMemberships?.[0] ?? null;
      const organization = membership?.organization ?? null;

      if (
        existing.user.role === UserRole.CUSTOMER &&
        organization &&
        organization.status === OrganizationStatus.SUSPENDED
      ) {
        return { status: 'ORG_SUSPENDED' as const };
      }

      const nextRefreshToken = crypto.randomBytes(48).toString('base64url');
      const nextRefreshHash = this.sha256(nextRefreshToken);
      const nextExpiresAt = new Date(Date.now() + REFRESH_TTL_MS);

      const nextSession = await tx.userSession.create({
        data: {
          userId: existing.userId,
          organizationId: existing.organizationId ?? organization?.id ?? null,
          familyId: existing.familyId,
          refreshTokenHash: nextRefreshHash,
          replacedById: null,
          revokedAt: null,
          expiresAt: nextExpiresAt,
          ipAddress: ipAddress || null,
          userAgent: userAgent || null
        }
      });

      await tx.userSession.update({
        where: { id: existing.id },
        data: {
          replacedById: nextSession.id,
          revokedAt: new Date()
        }
      });

      return {
        status: 'OK' as const,
        user: existing.user,
        membership,
        organization,
        nextSession,
        nextRefreshToken
      };
    });

    if (result.status === 'REUSE_DETECTED') {
      throw new UnauthorizedException('Session revoked due to refresh token reuse');
    }
    if (result.status === 'REVOKED') {
      throw new UnauthorizedException('Session has been revoked');
    }
    if (result.status === 'EXPIRED') {
      throw new UnauthorizedException('Refresh token expired');
    }
    if (result.status === 'INACTIVE') {
      throw new UnauthorizedException('Account is inactive or suspended');
    }
    if (result.status === 'ORG_SUSPENDED') {
      throw new ForbiddenException(
        'Your organization workspace is currently suspended. Please contact TalkNex support.'
      );
    }
    if (result.status !== 'OK') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const csrfToken = this.generateCsrfToken();
    const accessToken = this.signAccessToken({
      sub: result.user.id,
      email: result.user.email,
      name: result.user.name,
      role: result.user.role,
      adminRole: result.user.adminRole ?? null,
      orgId: result.organization?.id ?? null,
      mRole: result.membership?.role ?? null,
      sid: result.nextSession.id,
      tv: result.user.tokenVersion
    });

    return {
      session: {
        user: this.toSafeUser(result.user),
        organization: this.toSafeOrganization(result.organization),
        membershipRole: (result.membership?.role as OrgMemberRole) ?? null,
        csrfToken
      },
      accessToken,
      refreshToken: result.nextRefreshToken
    };
  }

  async logout(rawRefreshToken?: string, sessionId?: string): Promise<void> {
    if (rawRefreshToken) {
      const tokenHash = this.sha256(rawRefreshToken);
      await this.prisma.userSession.updateMany({
        where: { refreshTokenHash: tokenHash, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }
    if (sessionId) {
      await this.prisma.userSession.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }
  }

  async getMe(authUser: AuthenticatedUser, existingCsrf?: string): Promise<AuthSessionResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: authUser.id },
      include: {
        organizationMemberships: {
          include: { organization: true },
          orderBy: { createdAt: 'asc' }
        }
      }
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User session is no longer active');
    }

    const membership =
      user.organizationMemberships?.find(
        (m) => m.organizationId === authUser.organizationId
      ) ??
      user.organizationMemberships?.[0] ??
      null;

    if (
      user.role === UserRole.CUSTOMER &&
      membership?.organization &&
      membership.organization.status === OrganizationStatus.SUSPENDED
    ) {
      throw new ForbiddenException(
        'Your organization workspace is currently suspended. Please contact TalkNex support.'
      );
    }

    return {
      user: this.toSafeUser(user),
      organization: this.toSafeOrganization(membership?.organization ?? null),
      membershipRole: (membership?.role as OrgMemberRole) ?? null,
      csrfToken: existingCsrf || this.generateCsrfToken()
    };
  }

  async assertLiveSessionActive(authUser: AuthenticatedUser): Promise<void> {
    const userCacheKey = `auth:user-state:${authUser.id}`;
    let userState = await this.cache.get<{ isActive: boolean; tokenVersion: number }>(userCacheKey);
    if (!userState) {
      const dbUser = await this.prisma.user.findUnique({
        where: { id: authUser.id },
        select: { isActive: true, tokenVersion: true }
      });
      if (!dbUser) {
        throw new UnauthorizedException('User session is no longer valid');
      }
      userState = { isActive: dbUser.isActive, tokenVersion: dbUser.tokenVersion };
      await this.cache.set(userCacheKey, userState, 20);
    }

    if (!userState.isActive || userState.tokenVersion !== authUser.tokenVersion) {
      throw new UnauthorizedException('Session has been revoked');
    }

    if (authUser.role === UserRole.CUSTOMER && authUser.organizationId) {
      const orgCacheKey = `auth:org-status:${authUser.organizationId}`;
      let orgState = await this.cache.get<{ status: string }>(orgCacheKey);
      if (!orgState) {
        const dbOrg = await this.prisma.organization.findUnique({
          where: { id: authUser.organizationId },
          select: { status: true }
        });
        orgState = { status: dbOrg?.status ?? 'ACTIVE' };
        await this.cache.set(orgCacheKey, orgState, 20);
      }
      if (orgState.status === OrganizationStatus.SUSPENDED) {
        throw new ForbiddenException(
          'Your organization workspace is currently suspended. Please contact TalkNex support.'
        );
      }
    }
  }

  private async assertNotLockedOut(ip: string, email: string): Promise<void> {
    const keys = [
      `auth:lock:ip_email:${ip}:${email}`,
      `auth:lock:email:${email}`
    ];
    const redis = this.cache.getClient();
    if (redis) {
      for (const key of keys) {
        try {
          const ttl = await redis.ttl(key);
          if (ttl > 0) {
            throw new HttpException(
              `Too many failed login attempts. Try again in ${Math.max(1, Math.ceil(ttl / 60))} minute(s).`,
              HttpStatus.TOO_MANY_REQUESTS
            );
          }
        } catch (err) {
          if (err instanceof HttpException) throw err;
        }
      }
      return;
    }

    const now = Date.now();
    for (const key of keys) {
      const entry = this.localLockout.get(key);
      if (entry && entry.blockedUntil > now) {
        const retryMins = Math.max(1, Math.ceil((entry.blockedUntil - now) / 60000));
        throw new HttpException(
          `Too many failed login attempts. Try again in ${retryMins} minute(s).`,
          HttpStatus.TOO_MANY_REQUESTS
        );
      }
    }
  }

  private async recordLoginFailure(ip: string, email: string): Promise<void> {
    const ipEmailKey = `auth:fail:ip_email:${ip}:${email}`;
    const ipEmailLock = `auth:lock:ip_email:${ip}:${email}`;
    const emailGlobalKey = `auth:fail:email:${email}`;
    const emailGlobalLock = `auth:lock:email:${email}`;
    const redis = this.cache.getClient();

    if (redis) {
      try {
        const ipFails = await redis.incr(ipEmailKey);
        if (ipFails === 1) await redis.expire(ipEmailKey, 15 * 60);
        if (ipFails >= 15) {
          await redis.set(ipEmailLock, '1', 'EX', 24 * 60 * 60);
        } else if (ipFails >= 10) {
          await redis.set(ipEmailLock, '1', 'EX', 60 * 60);
        } else if (ipFails >= 5) {
          await redis.set(ipEmailLock, '1', 'EX', 15 * 60);
        }

        const globalFails = await redis.incr(emailGlobalKey);
        if (globalFails === 1) await redis.expire(emailGlobalKey, 60 * 60);
        if (globalFails >= 20) {
          await redis.set(emailGlobalLock, '1', 'EX', 30 * 60);
        }
        return;
      } catch {
        // Fall through to fail-closed local insurance tracker
      }
    }

    const now = Date.now();
    const bumpLocal = (lockKey: string, windowMs: number, thresholds: Array<[number, number]>) => {
      if (this.localLockout.size > 4000) {
        const oldest = this.localLockout.keys().next().value;
        if (oldest) this.localLockout.delete(oldest);
      }
      const existing = this.localLockout.get(lockKey);
      const entry =
        existing && existing.expiresAt > now
          ? existing
          : { fails: 0, blockedUntil: 0, expiresAt: now + windowMs };
      entry.fails += 1;
      for (const [count, blockMs] of thresholds) {
        if (entry.fails >= count) {
          entry.blockedUntil = Math.max(entry.blockedUntil, now + blockMs);
        }
      }
      this.localLockout.set(lockKey, entry);
    };

    bumpLocal(ipEmailLock, 15 * 60 * 1000, [
      [5, 15 * 60 * 1000],
      [10, 60 * 60 * 1000],
      [15, 24 * 60 * 60 * 1000]
    ]);
    bumpLocal(emailGlobalLock, 60 * 60 * 1000, [[20, 30 * 60 * 1000]]);
  }

  private async clearLoginFailures(ip: string, email: string): Promise<void> {
    const keys = [
      `auth:fail:ip_email:${ip}:${email}`,
      `auth:lock:ip_email:${ip}:${email}`
    ];
    const redis = this.cache.getClient();
    if (redis) {
      await Promise.all(keys.map((k) => redis.del(k).catch(() => 0)));
    }
    for (const k of keys) {
      this.localLockout.delete(k);
    }
  }
}
