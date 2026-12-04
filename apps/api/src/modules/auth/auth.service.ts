import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
  Logger
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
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

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService
  ) {
    const envSecret = this.configService.get<string>('JWT_ACCESS_SECRET')?.trim();
    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');

    if (envSecret && envSecret.length >= 16) {
      this.accessSecret = envSecret;
    } else if (nodeEnv === 'production') {
      throw new Error('JWT_ACCESS_SECRET (min 16 chars) is required in production');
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
      throw new UnauthorizedException('Invalid email or password');
    }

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

    return {
      user: this.toSafeUser(user),
      organization: this.toSafeOrganization(membership?.organization ?? null),
      membershipRole: (membership?.role as OrgMemberRole) ?? null,
      csrfToken: existingCsrf || this.generateCsrfToken()
    };
  }
}
