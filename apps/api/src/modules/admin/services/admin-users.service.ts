import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import * as argon2 from 'argon2';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';
import { UserModel, AdminRoleType, UserRole, AuthProvider, OrgMemberRole } from '@talknex/shared';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  adminRole: true,
  authProvider: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  organizationMemberships: {
    include: {
      organization: { select: { id: true, name: true, slug: true, status: true } }
    }
  }
} as const;

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  private mapUser(user: any): UserModel & {
    organizations: Array<{ id: string; name: string; slug: string; memberRole: string; status: string }>;
  } {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      adminRole: user.adminRole ?? null,
      authProvider: user.authProvider,
      isActive: user.isActive,
      status: user.isActive ? 'ACTIVE' : 'INACTIVE',
      lastLoginAt: user.lastLoginAt ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      organizations: (user.organizationMemberships || []).map((m: any) => ({
        id: m.organization.id,
        name: m.organization.name,
        slug: m.organization.slug,
        memberRole: m.role,
        status: m.organization.status
      }))
    };
  }

  async listUsers(query: {
    search?: string;
    role?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const search = query.search?.trim() || '';
    const role = query.role;

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } }
      ];
    }
    if (role && role !== 'ALL') {
      if (role === 'ADMINS') {
        where.role = { in: ['SUPER_ADMIN', 'ADMIN'] };
      } else {
        where.role = role;
      }
    }

    const [total, items] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: SAFE_USER_SELECT,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' }
      })
    ]);

    return {
      items: items.map((u) => this.mapUser(u)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  }

  async getUserById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: SAFE_USER_SELECT
    });
    if (!user) {
      throw new NotFoundException(`User with ID '${id}' not found`);
    }
    return this.mapUser(user);
  }

  async createUser(dto: {
    name: string;
    email: string;
    password?: string;
    role?: UserRole;
    adminRole?: AdminRoleType;
    organizationId?: string;
  }) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(`User with email '${email}' already exists`);
    }

    const rawPassword = dto.password || crypto.randomBytes(16).toString('base64url');
    const passwordHash = await argon2.hash(rawPassword, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1
    });

    const role = dto.role || UserRole.ADMIN;
    const isCustomer = role === UserRole.CUSTOMER;

    const created = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        passwordHash,
        role: role as any,
        adminRole: isCustomer ? null : ((dto.adminRole || AdminRoleType.PLATFORM_ADMIN) as any),
        authProvider: AuthProvider.LOCAL as any,
        isActive: true
      },
      select: SAFE_USER_SELECT
    });

    if (dto.organizationId) {
      const org = await this.prisma.organization.findUnique({ where: { id: dto.organizationId } });
      if (org) {
        await this.prisma.organizationMember.upsert({
          where: { organizationId_userId: { organizationId: org.id, userId: created.id } },
          update: { role: OrgMemberRole.ADMIN as any },
          create: {
            organizationId: org.id,
            userId: created.id,
            role: OrgMemberRole.ADMIN as any
          }
        });
      }
    }

    await this.cache.invalidatePattern('admin:overview:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'USER_CREATE',
        entityType: 'User',
        entityId: created.id,
        payload: { email: created.email, role: created.role, adminRole: created.adminRole }
      }
    });

    return this.getUserById(created.id);
  }

  async updateUser(id: string, updates: Partial<UserModel>) {
    await this.getUserById(id);

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.email !== undefined ? { email: updates.email.trim().toLowerCase() } : {}),
        ...(updates.role !== undefined ? { role: updates.role as any } : {}),
        ...(updates.adminRole !== undefined ? { adminRole: updates.adminRole as any } : {}),
        ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}),
        ...(updates.isActive === false ? { tokenVersion: { increment: 1 } } : {})
      },
      select: SAFE_USER_SELECT
    });

    if (updates.isActive === false) {
      await this.prisma.userSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }

    await this.cache.del(`auth:user-state:${id}`);

    await this.prisma.auditLog.create({
      data: {
        action: 'USER_UPDATE',
        entityType: 'User',
        entityId: id,
        payload: updates as any
      }
    });

    return this.mapUser(updated);
  }

  async resetPassword(id: string, newPassword?: string): Promise<{ success: boolean; message: string }> {
    const user = await this.getUserById(id);

    if (newPassword) {
      if (newPassword.length < 8) {
        throw new BadRequestException('New password must be at least 8 characters');
      }
      const passwordHash = await argon2.hash(newPassword, {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1
      });
      await this.prisma.user.update({
        where: { id },
        data: { passwordHash, tokenVersion: { increment: 1 } }
      });
    }

    await this.prisma.userSession.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() }
    });
    await this.cache.del(`auth:user-state:${id}`);

    await this.prisma.auditLog.create({
      data: {
        action: newPassword ? 'USER_PASSWORD_UPDATED_BY_ADMIN' : 'USER_SESSIONS_REVOKED',
        entityType: 'User',
        entityId: id,
        payload: { email: user.email }
      }
    });

    return {
      success: true,
      message: newPassword
        ? `Password updated and active sessions revoked for ${user.email}`
        : `Active sessions revoked and password reset flagged for ${user.email}`
    };
  }

  async deleteUser(id: string, actorId?: string) {
    if (actorId && actorId === id) {
      throw new BadRequestException('You cannot delete your own active administrator account');
    }
    const user = await this.getUserById(id);
    await this.prisma.user.delete({ where: { id } });
    await this.cache.invalidatePattern('admin:overview:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'USER_DELETE',
        entityType: 'User',
        entityId: id,
        payload: { email: user.email }
      }
    });
    return { success: true };
  }
}
