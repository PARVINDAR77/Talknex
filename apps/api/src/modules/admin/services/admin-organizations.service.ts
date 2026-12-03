import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { WalletService } from '../../wallet/wallet.service';
import {
  LedgerEntryType,
  OrganizationModel,
  OrganizationStatus,
  paiseToInrNumber
} from '@talknex/shared';

@Injectable()
export class AdminOrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly walletService: WalletService
  ) {}

  private mapOrganization(org: any): OrganizationModel {
    const balancePaise = BigInt(org.walletBalancePaise ?? 0);
    const reservedPaise = BigInt(org.reservedPaise ?? 0);
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      businessEmail: org.businessEmail,
      phone: org.phone ?? null,
      industry: org.industry,
      status: org.status as OrganizationStatus,
      planId: org.planId ?? null,
      walletBalancePaise: balancePaise.toString(),
      reservedPaise: reservedPaise.toString(),
      walletBalanceInr: paiseToInrNumber(balancePaise),
      usersCount: org._count?.members ?? org.members?.length ?? undefined,
      calls30d: org._count?.callRecords ?? undefined,
      createdAt: org.createdAt,
      updatedAt: org.updatedAt
    };
  }

  async listOrganizations(query: {
    search?: string;
    status?: string;
    industry?: string;
    plan?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const search = query.search?.trim() || '';
    const status = query.status?.toUpperCase();

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { businessEmail: { contains: search, mode: 'insensitive' } },
        { industry: { contains: search, mode: 'insensitive' } }
      ];
    }
    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (query.industry && query.industry !== 'ALL') {
      where.industry = query.industry;
    }

    const [total, items] = await Promise.all([
      this.prisma.organization.count({ where }),
      this.prisma.organization.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: { select: { members: true, callRecords: true } }
        }
      })
    ]);

    return {
      items: items.map((o) => this.mapOrganization(o)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  }

  async getOrganizationById(id: string): Promise<OrganizationModel> {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                name: true,
                role: true,
                adminRole: true,
                isActive: true,
                createdAt: true,
                updatedAt: true
              }
            }
          }
        },
        subscriptions: true
      }
    });

    if (!org) {
      throw new NotFoundException(`Organization with ID '${id}' not found`);
    }

    return this.mapOrganization(org);
  }

  async createOrganization(dto: {
    name: string;
    businessEmail: string;
    phone?: string;
    industry: string;
    planId?: string;
    walletBalanceInr?: number;
  }): Promise<OrganizationModel> {
    if (!dto.name || !dto.businessEmail || !dto.industry) {
      throw new BadRequestException('name, businessEmail, and industry are required');
    }
    if (dto.walletBalanceInr !== undefined && dto.walletBalanceInr < 0) {
      throw new BadRequestException('walletBalanceInr cannot be negative');
    }

    const baseSlug = dto.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = `${baseSlug || 'org'}-${Date.now().toString(36)}`;

    const created = await this.prisma.organization.create({
      data: {
        name: dto.name,
        slug,
        businessEmail: dto.businessEmail.trim().toLowerCase(),
        phone: dto.phone || null,
        industry: dto.industry,
        status: OrganizationStatus.ACTIVE,
        planId: dto.planId || null,
        walletBalancePaise: 0n,
        reservedPaise: 0n
      }
    });

    const initialPaise = BigInt(Math.round((dto.walletBalanceInr || 0) * 100));
    if (initialPaise > 0n) {
      await this.walletService.adminAdjustBalance({
        organizationId: created.id,
        deltaPaise: initialPaise,
        entryType: LedgerEntryType.MANUAL_ADJUSTMENT,
        idempotencyKey: `org-init-${created.id}`,
        description: 'Initial organization wallet credit'
      });
    }

    await this.prisma.auditLog.create({
      data: {
        action: 'ORGANIZATION_CREATE',
        entityType: 'Organization',
        entityId: created.id,
        payload: {
          name: created.name,
          planId: created.planId,
          initialWalletPaise: initialPaise.toString()
        }
      }
    });

    return this.getOrganizationById(created.id);
  }

  async updateOrganization(
    id: string,
    updates: Partial<OrganizationModel>
  ): Promise<OrganizationModel> {
    await this.getOrganizationById(id);

    const updated = await this.prisma.organization.update({
      where: { id },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.businessEmail !== undefined
          ? { businessEmail: updates.businessEmail.trim().toLowerCase() }
          : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
        ...(updates.industry !== undefined ? { industry: updates.industry } : {}),
        ...(updates.status !== undefined ? { status: updates.status } : {}),
        ...(updates.planId !== undefined ? { planId: updates.planId } : {})
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ORGANIZATION_UPDATE',
        entityType: 'Organization',
        entityId: id,
        payload: updates as any
      }
    });

    return this.mapOrganization(updated);
  }

  async updateStatus(
    id: string,
    status: OrganizationStatus
  ): Promise<OrganizationModel> {
    const existing = await this.getOrganizationById(id);

    const updated = await this.prisma.organization.update({
      where: { id },
      data: { status }
    });

    await this.prisma.auditLog.create({
      data: {
        action: `ORGANIZATION_${status}`,
        entityType: 'Organization',
        entityId: id,
        payload: { previousStatus: existing.status, newStatus: status }
      }
    });

    return this.mapOrganization(updated);
  }

  async deleteOrganization(id: string): Promise<{ success: boolean; message: string }> {
    await this.getOrganizationById(id);
    await this.prisma.organization.delete({ where: { id } });
    await this.prisma.auditLog.create({
      data: {
        action: 'ORGANIZATION_DELETE',
        entityType: 'Organization',
        entityId: id
      }
    });
    return { success: true, message: `Organization ${id} deleted successfully` };
  }
}
