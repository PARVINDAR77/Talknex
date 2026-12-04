import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';
import { WalletService } from '../../wallet/wallet.service';
import {
  LedgerEntryType,
  TransactionModel,
  TransactionStatus,
  paiseToInrNumber
} from '@talknex/shared';

@Injectable()
export class AdminBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly walletService: WalletService
  ) {}

  private mapTransaction(tx: any): TransactionModel {
    const amountPaise = BigInt(tx.amountPaise ?? 0);
    return {
      id: tx.id,
      organizationId: tx.organizationId,
      organizationName: tx.organization?.name ?? undefined,
      referenceId: tx.referenceId,
      amountPaise: amountPaise.toString(),
      amountInr: paiseToInrNumber(amountPaise),
      type: tx.type,
      status: tx.status,
      paymentMethod: tx.paymentMethod,
      description: tx.description ?? null,
      invoiceUrl: tx.invoiceUrl ?? null,
      createdAt: tx.createdAt
    };
  }

  async listTransactions(query: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const search = query.search?.trim();

    const where: any = {};
    if (search) {
      where.OR = [
        { referenceId: { contains: search, mode: 'insensitive' } },
        { paymentMethod: { contains: search, mode: 'insensitive' } },
        { organization: { name: { contains: search, mode: 'insensitive' } } }
      ];
    }
    if (query.status && query.status !== 'ALL') {
      where.status = query.status;
    }

    const [total, items] = await Promise.all([
      this.prisma.transaction.count({ where }),
      this.prisma.transaction.findMany({
        where,
        include: { organization: { select: { name: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' }
      })
    ]);

    return {
      items: items.map((t) => this.mapTransaction(t)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  }

  async getRevenueMetrics() {
    const [successAgg, pendingAgg, activeOrgs] = await Promise.all([
      this.prisma.transaction.aggregate({
        _sum: { amountPaise: true },
        where: { status: TransactionStatus.SUCCESS as any }
      }),
      this.prisma.transaction.aggregate({
        _sum: { amountPaise: true },
        where: { status: TransactionStatus.PENDING as any }
      }),
      this.prisma.organization.count({ where: { status: 'ACTIVE' } })
    ]);

    const totalRevenuePaise = BigInt(successAgg._sum?.amountPaise ?? 0);
    const outstandingPaise = BigInt(pendingAgg._sum?.amountPaise ?? 0);
    const totalRevenueInr = paiseToInrNumber(totalRevenuePaise);
    const outstandingPaymentsInr = paiseToInrNumber(outstandingPaise);

    return {
      totalRevenuePaise: totalRevenuePaise.toString(),
      totalRevenueInr,
      monthlyRecurringRevenueInr: totalRevenueInr,
      annualRecurringRevenueInr: totalRevenueInr * 12,
      outstandingPaymentsInr,
      averageRevenuePerAccountInr:
        activeOrgs > 0 ? Math.round(totalRevenueInr / activeOrgs) : 0
    };
  }

  async processRefund(
    id: string,
    reason?: string
  ): Promise<{ success: boolean; message: string; transaction: TransactionModel }> {
    const tx = await this.prisma.transaction.findFirst({
      where: { OR: [{ id }, { referenceId: id }] },
      include: { organization: { select: { name: true } } }
    });
    if (!tx) {
      throw new NotFoundException(`Transaction '${id}' not found`);
    }

    const updated = await this.prisma.transaction.update({
      where: { id: tx.id },
      data: { status: TransactionStatus.REFUNDED as any },
      include: { organization: { select: { name: true } } }
    });

    const mapped = this.mapTransaction(updated);

    await this.prisma.auditLog.create({
      data: {
        action: 'BILLING_REFUND_ISSUED',
        entityType: 'Transaction',
        entityId: tx.id,
        payload: {
          amountPaise: mapped.amountPaise,
          amountInr: mapped.amountInr,
          reason
        }
      }
    });

    await this.cache.invalidatePattern('admin:overview:*');
    return {
      success: true,
      message: `Refund of ₹${mapped.amountInr.toLocaleString('en-IN')} approved and initiated to ${mapped.paymentMethod}`,
      transaction: mapped
    };
  }

  async adjustOrganizationWallet(params: {
    organizationId: string;
    deltaPaise: string;
    entryType: LedgerEntryType;
    idempotencyKey: string;
    description: string;
    actorId?: string;
    actorEmail?: string;
  }) {
    const res = await this.walletService.adminAdjustBalance({
      organizationId: params.organizationId,
      deltaPaise: BigInt(params.deltaPaise),
      entryType: params.entryType,
      idempotencyKey: params.idempotencyKey,
      description: params.description,
      actorId: params.actorId,
      actorEmail: params.actorEmail
    });
    await this.cache.invalidatePattern('admin:overview:*');
    return res;
  }
}
