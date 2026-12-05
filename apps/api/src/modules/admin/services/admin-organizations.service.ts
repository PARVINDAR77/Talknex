import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';
import { WalletService } from '../../wallet/wallet.service';
import {
  AuthProvider,
  BillingCycle,
  LedgerEntryType,
  OrgMemberRole,
  OrganizationModel,
  OrganizationStatus,
  SubscriptionStatus,
  UserRole,
  paiseToInrNumber
} from '@talknex/shared';

@Injectable()
export class AdminOrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly walletService: WalletService
  ) {}

  private mapOrganization(org: any): OrganizationModel & {
    planName?: string | null;
    agentsCount?: number;
    campaignsCount?: number;
    leadsCount?: number;
    ownerEmail?: string | null;
    ownerName?: string | null;
    primaryAgentName?: string | null;
  } {
    const balancePaise = BigInt(org.walletBalancePaise ?? 0);
    const reservedPaise = BigInt(org.reservedPaise ?? 0);
    const activeSub = Array.isArray(org.subscriptions) ? org.subscriptions[0] : null;
    const primaryMember = Array.isArray(org.members) ? org.members[0] : null;
    const primaryAgent = Array.isArray(org.voiceAgents) ? org.voiceAgents[0] : null;
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      businessEmail: org.businessEmail,
      phone: org.phone ?? null,
      industry: org.industry,
      status: org.status as OrganizationStatus,
      planId: org.planId ?? null,
      planName: activeSub?.plan?.name ?? null,
      walletBalancePaise: balancePaise.toString(),
      reservedPaise: reservedPaise.toString(),
      walletBalanceInr: paiseToInrNumber(balancePaise),
      usersCount: org._count?.members ?? org.members?.length ?? 0,
      calls30d: org._count?.callRecords ?? 0,
      agentsCount: org._count?.voiceAgents ?? org.voiceAgents?.length ?? 0,
      campaignsCount: org._count?.campaigns ?? org.campaigns?.length ?? 0,
      leadsCount: org._count?.leadQualifications ?? 0,
      ownerEmail: primaryMember?.user?.email ?? org.businessEmail ?? null,
      ownerName: primaryMember?.user?.name ?? null,
      primaryAgentName: primaryAgent?.name ?? null,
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
          _count: {
            select: {
              members: true,
              callRecords: true,
              voiceAgents: true,
              campaigns: true,
              leadQualifications: true
            }
          },
          subscriptions: {
            take: 1,
            orderBy: { updatedAt: 'desc' },
            include: { plan: { select: { id: true, name: true, slug: true } } }
          },
          members: {
            take: 1,
            orderBy: { createdAt: 'asc' },
            include: { user: { select: { name: true, email: true } } }
          },
          voiceAgents: {
            take: 1,
            orderBy: { createdAt: 'asc' },
            select: { name: true }
          }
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

  async getOrganizationById(id: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            members: true,
            callRecords: true,
            voiceAgents: true,
            campaigns: true,
            leadQualifications: true,
            knowledgeDocuments: true
          }
        },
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
                lastLoginAt: true,
                createdAt: true
              }
            }
          }
        },
        subscriptions: {
          orderBy: { updatedAt: 'desc' },
          include: { plan: true }
        },
        voiceAgents: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            name: true,
            industry: true,
            languagePrimary: true,
            sttProvider: true,
            llmProvider: true,
            ttsProvider: true,
            isActive: true
          }
        },
        campaigns: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            name: true,
            channel: true,
            status: true,
            totalLeads: true,
            completedLeads: true
          }
        },
        sipTrunkPools: {
          select: { id: true, name: true, maxChannels: true, isActive: true }
        },
        whatsAppConfig: {
          select: { id: true, displayPhoneNumber: true, callingEnabled: true, isActive: true }
        }
      }
    });

    if (!org) {
      throw new NotFoundException(`Organization with ID '${id}' not found`);
    }

    const recentLedger = await this.prisma.walletLedgerEntry.findMany({
      where: { organizationId: id, accountCode: `ORG_WALLET:${id}` },
      orderBy: { createdAt: 'desc' },
      take: 10
    });

    return {
      ...this.mapOrganization(org),
      knowledgeDocsCount: org._count?.knowledgeDocuments ?? 0,
      members: (org.members ?? []).map((m) => ({
        id: m.id,
        role: m.role,
        user: m.user
      })),
      subscriptions: org.subscriptions ?? [],
      voiceAgents: org.voiceAgents ?? [],
      campaigns: org.campaigns ?? [],
      sipTrunkPools: org.sipTrunkPools ?? [],
      whatsAppConfig: org.whatsAppConfig ?? null,
      recentLedger: (recentLedger ?? []).map((e) => ({
        id: e.id,
        entryType: e.entryType,
        deltaInr: paiseToInrNumber(BigInt(e.deltaPaise)),
        balanceAfterInr: paiseToInrNumber(BigInt(e.balanceAfterPaise)),
        description: e.description,
        createdAt: e.createdAt
      }))
    };
  }

  async createOrganization(dto: {
    name: string;
    businessEmail: string;
    phone?: string;
    industry: string;
    planId?: string;
    walletBalanceInr?: number;
    ownerName?: string;
    ownerEmail?: string;
    ownerPassword?: string;
  }) {
    if (!dto.name || !dto.businessEmail || !dto.industry) {
      throw new BadRequestException('name, businessEmail, and industry are required');
    }
    if (dto.walletBalanceInr !== undefined && dto.walletBalanceInr < 0) {
      throw new BadRequestException('walletBalanceInr cannot be negative');
    }

    const ownerEmail = dto.ownerEmail?.trim().toLowerCase();
    if (ownerEmail) {
      const existingUser = await this.prisma.user.findUnique({ where: { email: ownerEmail } });
      if (existingUser) {
        throw new ConflictException(`Owner email '${ownerEmail}' already exists`);
      }
    }

    const plan = dto.planId
      ? await this.prisma.pricingPlan.findFirst({
          where: { OR: [{ id: dto.planId }, { slug: dto.planId }] }
        })
      : await this.prisma.pricingPlan.findFirst({ where: { slug: 'growth' } });

    const baseSlug = dto.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = `${baseSlug || 'org'}-${Date.now().toString(36)}`;

    const passwordHash =
      ownerEmail && dto.ownerPassword
        ? await argon2.hash(dto.ownerPassword, {
            type: argon2.argon2id,
            memoryCost: 19456,
            timeCost: 2,
            parallelism: 1
          })
        : null;

    const created = await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: dto.name.trim(),
          slug,
          businessEmail: dto.businessEmail.trim().toLowerCase(),
          phone: dto.phone?.trim() || null,
          industry: dto.industry.trim(),
          status: OrganizationStatus.ACTIVE,
          planId: plan?.id ?? null,
          walletBalancePaise: 0n,
          reservedPaise: 0n
        }
      });

      if (plan) {
        const now = new Date();
        await tx.subscription.create({
          data: {
            organizationId: org.id,
            planId: plan.id,
            status: SubscriptionStatus.ACTIVE as any,
            billingCycle: BillingCycle.MONTHLY as any,
            currentPeriodStart: now,
            currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
            autoRenew: true
          }
        });
      }

      let createdOwnerId: string | null = null;
      if (ownerEmail && passwordHash) {
        const ownerUser = await tx.user.create({
          data: {
            email: ownerEmail,
            name: (dto.ownerName || dto.name).trim(),
            passwordHash,
            role: UserRole.CUSTOMER as any,
            authProvider: AuthProvider.LOCAL as any,
            isActive: true
          }
        });
        createdOwnerId = ownerUser.id;
        await tx.organizationMember.create({
          data: {
            organizationId: org.id,
            userId: ownerUser.id,
            role: OrgMemberRole.OWNER as any
          }
        });
      }

      await tx.auditLog.create({
        data: {
          action: 'ORGANIZATION_CREATE',
          entityType: 'Organization',
          entityId: org.id,
          payload: {
            name: org.name,
            planSlug: plan?.slug ?? null,
            ownerEmail: ownerEmail ?? null,
            ownerId: createdOwnerId
          }
        }
      });

      return org;
    });

    const initialPaise = BigInt(Math.round((dto.walletBalanceInr || 0) * 100));
    if (initialPaise > 0n) {
      await this.walletService.adminAdjustBalance({
        organizationId: created.id,
        deltaPaise: initialPaise,
        entryType: LedgerEntryType.MANUAL_ADJUSTMENT,
        idempotencyKey: `org-init-${created.id}`,
        description: 'Initial organization wallet credit by Super Admin'
      });
    }

    await this.cache.invalidatePattern('admin:overview:*');
    return this.getOrganizationById(created.id);
  }

  async updateOrganization(id: string, updates: Partial<OrganizationModel>) {
    await this.getOrganizationById(id);

    let resolvedPlanId: string | null | undefined = undefined;
    if (updates.planId !== undefined) {
      if (!updates.planId) {
        resolvedPlanId = null;
      } else {
        const plan = await this.prisma.pricingPlan.findFirst({
          where: { OR: [{ id: updates.planId }, { slug: updates.planId }] }
        });
        resolvedPlanId = plan?.id ?? updates.planId;
      }
    }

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
        ...(resolvedPlanId !== undefined ? { planId: resolvedPlanId } : {})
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

    await this.cache.invalidatePattern('admin:overview:*');
    return this.mapOrganization(updated);
  }

  async updateStatus(id: string, status: OrganizationStatus) {
    const existing = await this.getOrganizationById(id);

    const updated = await this.prisma.organization.update({
      where: { id },
      data: { status }
    });

    if (status === OrganizationStatus.SUSPENDED) {
      await this.prisma.userSession.updateMany({
        where: { organizationId: id, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }

    await this.cache.set(`auth:org-status:${id}`, { status }, 60);

    await this.prisma.auditLog.create({
      data: {
        action: `ORGANIZATION_${status}`,
        entityType: 'Organization',
        entityId: id,
        payload: { previousStatus: existing.status, newStatus: status }
      }
    });

    await this.cache.invalidatePattern('admin:overview:*');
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
    await this.cache.invalidatePattern('admin:overview:*');
    return { success: true, message: `Organization ${id} deleted successfully` };
  }
}
