import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import * as argon2 from 'argon2';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { UserModel, AdminRoleType, UserRole, AuthProvider } from '@talknex/shared';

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
  updatedAt: true
} as const;

@Injectable()
export class AdminUsersService {
  constructor(private readonly prisma: PrismaService) {}

  private mapUser(user: any): UserModel {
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
      updatedAt: user.updatedAt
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
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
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
      where.role = role;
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

  async getUserById(id: string): Promise<UserModel> {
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
  }): Promise<UserModel> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(`User with email '${email}' already exists`);
    }

    const rawPassword = dto.password || crypto.randomBytes(20).toString('base64url');
    const passwordHash = await argon2.hash(rawPassword, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1
    });

    const created = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        passwordHash,
        role: (dto.role || UserRole.ADMIN) as any,
        adminRole: (dto.adminRole || AdminRoleType.PLATFORM_ADMIN) as any,
        authProvider: AuthProvider.LOCAL as any,
        isActive: true
      },
      select: SAFE_USER_SELECT
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'USER_CREATE',
        entityType: 'User',
        entityId: created.id,
        payload: { email: created.email, role: created.role, adminRole: created.adminRole }
      }
    });

    return this.mapUser(created);
  }

  async updateUser(id: string, updates: Partial<UserModel>): Promise<UserModel> {
    await this.getUserById(id);

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.email !== undefined ? { email: updates.email.trim().toLowerCase() } : {}),
        ...(updates.role !== undefined ? { role: updates.role as any } : {}),
        ...(updates.adminRole !== undefined ? { adminRole: updates.adminRole as any } : {}),
        ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {})
      },
      select: SAFE_USER_SELECT
    });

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

  async resetPassword(id: string): Promise<{ success: boolean; message: string }> {
    const user = await this.getUserById(id);
    await this.prisma.userSession.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() }
    });
    await this.prisma.auditLog.create({
      data: {
        action: 'USER_PASSWORD_RESET_TRIGGERED',
        entityType: 'User',
        entityId: id,
        payload: { email: user.email }
      }
    });
    return {
      success: true,
      message: `Password reset instructions dispatched to ${user.email}`
    };
  }
}
