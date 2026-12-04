import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Logger
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import {
  LedgerEntryType,
  TransactionStatus,
  TransactionType,
  WalletLedgerEntryModel,
  paiseToInrNumber
} from '@talknex/shared';
import { WalletSummaryResponse } from '@talknex/contracts';

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(private readonly prisma: PrismaService) {}

  private mapLedgerEntry(entry: any): WalletLedgerEntryModel {
    const delta = BigInt(entry.deltaPaise);
    const balanceAfter = BigInt(entry.balanceAfterPaise);
    return {
      id: entry.id,
      organizationId: entry.organizationId,
      journalGroupId: entry.journalGroupId,
      accountCode: entry.accountCode,
      idempotencyKey: entry.idempotencyKey,
      entryType: entry.entryType as LedgerEntryType,
      deltaPaise: delta.toString(),
      balanceAfterPaise: balanceAfter.toString(),
      deltaInr: paiseToInrNumber(delta),
      balanceAfterInr: paiseToInrNumber(balanceAfter),
      callRecordId: entry.callRecordId ?? null,
      transactionId: entry.transactionId ?? null,
      multiplierBps: entry.multiplierBps ?? 100,
      description: entry.description,
      createdAt: entry.createdAt
    };
  }

  async getWalletSummary(organizationId: string): Promise<
    WalletSummaryResponse & {
      subscription?: {
        id: string;
        planName: string;
        planSlug: string;
        monthlyPriceInr: number;
        callMinutesIncluded: number;
        minutesUsedThisPeriod: number;
        voiceAgentsLimit: number;
        activeAgentsCount: number;
        billingCycle: string;
        status: string;
        currentPeriodEnd: Date;
      } | null;
    }
  > {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      include: {
        subscriptions: {
          orderBy: { updatedAt: 'desc' },
          take: 1,
          include: { plan: true }
        },
        _count: { select: { voiceAgents: true } }
      }
    });
    if (!org) {
      throw new NotFoundException(`Organization '${organizationId}' not found`);
    }

    const walletAccount = `ORG_WALLET:${organizationId}`;
    const activeSub = org.subscriptions?.[0] ?? null;

    const [entries, periodCallsAgg] = await Promise.all([
      this.prisma.walletLedgerEntry.findMany({
        where: {
          organizationId,
          accountCode: walletAccount
        },
        orderBy: { createdAt: 'desc' },
        take: 25
      }),
      this.prisma.callRecord.aggregate({
        where: {
          organizationId,
          createdAt: {
            gte: activeSub?.currentPeriodStart ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
          }
        },
        _sum: { durationSeconds: true }
      })
    ]);

    const walletBalancePaise = BigInt(org.walletBalancePaise ?? 0);
    const reservedPaise = BigInt(org.reservedPaise ?? 0);
    const availablePaise =
      walletBalancePaise > reservedPaise ? walletBalancePaise - reservedPaise : 0n;

    return {
      organizationId,
      walletBalancePaise: walletBalancePaise.toString(),
      reservedPaise: reservedPaise.toString(),
      availablePaise: availablePaise.toString(),
      walletBalanceInr: paiseToInrNumber(walletBalancePaise),
      reservedInr: paiseToInrNumber(reservedPaise),
      availableInr: paiseToInrNumber(availablePaise),
      recentEntries: entries.map((e) => this.mapLedgerEntry(e)),
      subscription: activeSub
        ? {
            id: activeSub.id,
            planName: activeSub.plan.name,
            planSlug: activeSub.plan.slug,
            monthlyPriceInr: activeSub.plan.monthlyPriceInr,
            callMinutesIncluded: activeSub.plan.callMinutesIncluded,
            minutesUsedThisPeriod: Math.ceil(Number(periodCallsAgg._sum.durationSeconds ?? 0) / 60),
            voiceAgentsLimit: activeSub.plan.voiceAgentsLimit,
            activeAgentsCount: org._count.voiceAgents,
            billingCycle: activeSub.billingCycle,
            status: activeSub.status,
            currentPeriodEnd: activeSub.currentPeriodEnd
          }
        : null
    };
  }

  async listLedger(organizationId: string, page = 1, limit = 20) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (safePage - 1) * safeLimit;

    const where = {
      organizationId,
      accountCode: { startsWith: 'ORG_' }
    };

    const [total, items] = await Promise.all([
      this.prisma.walletLedgerEntry.count({ where }),
      this.prisma.walletLedgerEntry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit
      })
    ]);

    return {
      items: items.map((e) => this.mapLedgerEntry(e)),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit))
    };
  }

  async createTopupOrder(params: {
    organizationId: string;
    amountPaise: bigint;
    paymentMethod?: string;
    description?: string;
  }) {
    if (params.amountPaise <= 0n) {
      throw new BadRequestException('Order amount must be positive');
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: params.organizationId }
    });
    if (!org) {
      throw new NotFoundException(`Organization '${params.organizationId}' not found`);
    }

    const orderId = `order_${crypto.randomBytes(12).toString('hex')}`;
    const tx = await this.prisma.transaction.create({
      data: {
        organizationId: params.organizationId,
        referenceId: orderId,
        amountPaise: params.amountPaise,
        type: TransactionType.WALLET_TOPUP as any,
        status: TransactionStatus.PENDING as any,
        paymentMethod: params.paymentMethod || 'RAZORPAY',
        description:
          params.description ||
          `Top-up order for ₹${paiseToInrNumber(params.amountPaise).toLocaleString('en-IN')}`
      }
    });

    return {
      orderId: tx.referenceId,
      transactionId: tx.id,
      amountPaise: BigInt(tx.amountPaise).toString(),
      amountInr: paiseToInrNumber(tx.amountPaise),
      currency: 'INR'
    };
  }

  async completeVerifiedTopup(params: {
    organizationId: string;
    expectedAmountPaise: bigint;
    idempotencyKey: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    description?: string;
  }) {
    if (params.expectedAmountPaise <= 0n) {
      throw new BadRequestException('Top-up amount must be positive');
    }

    const walletAccount = `ORG_WALLET:${params.organizationId}`;
    const paymentUri = `razorpay://payment/${params.razorpayPaymentId}`;

    return this.prisma.$transaction(async (tx) => {
      const existingLedger = await tx.walletLedgerEntry.findUnique({
        where: {
          idempotencyKey_accountCode: {
            idempotencyKey: params.idempotencyKey,
            accountCode: walletAccount
          }
        }
      });

      if (existingLedger) {
        const linkedTx = existingLedger.transactionId
          ? await tx.transaction.findUnique({ where: { id: existingLedger.transactionId } })
          : null;
        if (
          linkedTx &&
          linkedTx.referenceId === params.razorpayOrderId &&
          linkedTx.invoiceUrl === paymentUri
        ) {
          const org = await tx.organization.findUnique({
            where: { id: params.organizationId }
          });
          return {
            deduplicated: true,
            walletBalancePaise: (
              org?.walletBalancePaise ?? existingLedger.balanceAfterPaise
            ).toString(),
            walletBalanceInr: paiseToInrNumber(
              org?.walletBalancePaise ?? existingLedger.balanceAfterPaise
            ),
            entry: this.mapLedgerEntry(existingLedger)
          };
        }
        throw new ConflictException('Idempotency key already used for another payment');
      }

      const replayedPayment = await tx.transaction.findFirst({
        where: {
          OR: [
            { invoiceUrl: paymentUri },
            { referenceId: params.razorpayPaymentId }
          ]
        }
      });
      if (replayedPayment) {
        throw new ConflictException('Razorpay payment ID has already been processed');
      }

      const orderTx = await tx.transaction.findUnique({
        where: { referenceId: params.razorpayOrderId }
      });
      if (!orderTx) {
        throw new BadRequestException('Unknown or expired Razorpay top-up order');
      }
      if (orderTx.organizationId !== params.organizationId) {
        throw new ForbiddenException('Razorpay order does not belong to this workspace');
      }
      if (orderTx.status === TransactionStatus.SUCCESS) {
        throw new ConflictException('Razorpay order has already been settled');
      }
      if (orderTx.status !== TransactionStatus.PENDING) {
        throw new ConflictException('Razorpay order is not in pending state');
      }

      const authoritativePaise = BigInt(orderTx.amountPaise);
      if (authoritativePaise !== params.expectedAmountPaise) {
        throw new BadRequestException(
          'Submitted top-up amount does not match authoritative server order amount'
        );
      }

      await tx.$queryRaw`
        SELECT wallet_balance_paise, reserved_paise
        FROM organizations
        WHERE id = ${params.organizationId}
        FOR UPDATE
      `;

      const org = await tx.organization.findUnique({
        where: { id: params.organizationId }
      });
      if (!org) {
        throw new NotFoundException(`Organization '${params.organizationId}' not found`);
      }

      const currentBalance = BigInt(org.walletBalancePaise ?? 0);
      const newBalance = currentBalance + authoritativePaise;

      await tx.organization.update({
        where: { id: params.organizationId },
        data: { walletBalancePaise: newBalance }
      });

      await tx.transaction.update({
        where: { id: orderTx.id },
        data: {
          status: TransactionStatus.SUCCESS as any,
          invoiceUrl: paymentUri,
          description: params.description || orderTx.description
        }
      });

      const journalGroupId = crypto.randomUUID();
      const desc =
        params.description ||
        `Razorpay wallet top-up of ₹${paiseToInrNumber(authoritativePaise).toLocaleString('en-IN')}`;

      const walletEntry = await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId,
          accountCode: walletAccount,
          idempotencyKey: params.idempotencyKey,
          entryType: LedgerEntryType.TOPUP_CREDIT as any,
          deltaPaise: authoritativePaise,
          balanceAfterPaise: newBalance,
          transactionId: orderTx.id,
          multiplierBps: 100,
          description: desc
        }
      });

      await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId,
          accountCode: 'GATEWAY_CLEARING',
          idempotencyKey: params.idempotencyKey,
          entryType: LedgerEntryType.TOPUP_CREDIT as any,
          deltaPaise: -authoritativePaise,
          balanceAfterPaise: 0n,
          transactionId: orderTx.id,
          multiplierBps: 100,
          description: desc
        }
      });

      return {
        deduplicated: false,
        walletBalancePaise: newBalance.toString(),
        walletBalanceInr: paiseToInrNumber(newBalance),
        entry: this.mapLedgerEntry(walletEntry)
      };
    });
  }

  async creditWallet(params: {
    organizationId: string;
    amountPaise: bigint;
    entryType?: LedgerEntryType;
    idempotencyKey: string;
    paymentMethod?: string;
    referenceId?: string;
    description: string;
    recordTransaction?: boolean;
  }) {
    if (params.amountPaise <= 0n) {
      throw new BadRequestException('Credit amount must be positive');
    }

    const entryType = params.entryType ?? LedgerEntryType.TOPUP_CREDIT;
    const walletAccount = `ORG_WALLET:${params.organizationId}`;
    const contraAccount =
      entryType === LedgerEntryType.TOPUP_CREDIT
        ? 'GATEWAY_CLEARING'
        : 'PLATFORM_ADJUSTMENT';

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.walletLedgerEntry.findUnique({
        where: {
          idempotencyKey_accountCode: {
            idempotencyKey: params.idempotencyKey,
            accountCode: walletAccount
          }
        }
      });

      if (existing) {
        const org = await tx.organization.findUnique({
          where: { id: params.organizationId }
        });
        return {
          deduplicated: true,
          walletBalancePaise: (org?.walletBalancePaise ?? existing.balanceAfterPaise).toString(),
          walletBalanceInr: paiseToInrNumber(
            org?.walletBalancePaise ?? existing.balanceAfterPaise
          ),
          entry: this.mapLedgerEntry(existing)
        };
      }

      await tx.$queryRaw`
        SELECT wallet_balance_paise, reserved_paise
        FROM organizations
        WHERE id = ${params.organizationId}
        FOR UPDATE
      `;

      const org = await tx.organization.findUnique({
        where: { id: params.organizationId }
      });
      if (!org) {
        throw new NotFoundException(`Organization '${params.organizationId}' not found`);
      }

      const currentBalance = BigInt(org.walletBalancePaise ?? 0);
      const newBalance = currentBalance + params.amountPaise;

      await tx.organization.update({
        where: { id: params.organizationId },
        data: { walletBalancePaise: newBalance }
      });

      let transactionId: string | null = null;
      if (params.recordTransaction !== false) {
        const createdTx = await tx.transaction.create({
          data: {
            organizationId: params.organizationId,
            referenceId:
              params.referenceId || `tx_${params.idempotencyKey}_${Date.now()}`,
            amountPaise: params.amountPaise,
            type: TransactionType.WALLET_TOPUP as any,
            status: TransactionStatus.SUCCESS as any,
            paymentMethod: params.paymentMethod || 'SANDBOX',
            description: params.description
          }
        });
        transactionId = createdTx.id;
      }

      const journalGroupId = crypto.randomUUID();
      const walletEntry = await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId,
          accountCode: walletAccount,
          idempotencyKey: params.idempotencyKey,
          entryType: entryType as any,
          deltaPaise: params.amountPaise,
          balanceAfterPaise: newBalance,
          transactionId,
          multiplierBps: 100,
          description: params.description
        }
      });

      await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId,
          accountCode: contraAccount,
          idempotencyKey: params.idempotencyKey,
          entryType: entryType as any,
          deltaPaise: -params.amountPaise,
          balanceAfterPaise: 0n,
          transactionId,
          multiplierBps: 100,
          description: params.description
        }
      });

      return {
        deduplicated: false,
        walletBalancePaise: newBalance.toString(),
        walletBalanceInr: paiseToInrNumber(newBalance),
        entry: this.mapLedgerEntry(walletEntry)
      };
    });
  }

  async debitCallUsage(params: {
    organizationId: string;
    amountPaise: bigint;
    idempotencyKey: string;
    callRecordId?: string;
    multiplierBps?: number;
    description: string;
  }) {
    if (params.amountPaise <= 0n) {
      throw new BadRequestException('Debit amount must be positive');
    }

    const walletAccount = `ORG_WALLET:${params.organizationId}`;
    const multiplierBps = params.multiplierBps ?? 100;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.walletLedgerEntry.findUnique({
        where: {
          idempotencyKey_accountCode: {
            idempotencyKey: params.idempotencyKey,
            accountCode: walletAccount
          }
        }
      });

      if (existing) {
        return {
          deduplicated: true,
          debitedPaise: (-BigInt(existing.deltaPaise)).toString(),
          balanceAfterPaise: BigInt(existing.balanceAfterPaise).toString(),
          entry: this.mapLedgerEntry(existing)
        };
      }

      await tx.$queryRaw`
        SELECT wallet_balance_paise, reserved_paise
        FROM organizations
        WHERE id = ${params.organizationId}
        FOR UPDATE
      `;

      const org = await tx.organization.findUnique({
        where: { id: params.organizationId }
      });
      if (!org) {
        throw new NotFoundException(`Organization '${params.organizationId}' not found`);
      }

      const currentBalance = BigInt(org.walletBalancePaise ?? 0);
      const currentReserved = BigInt(org.reservedPaise ?? 0);
      const available = currentBalance - currentReserved;

      if (available < params.amountPaise) {
        throw new ConflictException('Insufficient available wallet balance');
      }

      const newBalance = currentBalance - params.amountPaise;

      await tx.organization.update({
        where: { id: params.organizationId },
        data: { walletBalancePaise: newBalance }
      });

      const journalGroupId = crypto.randomUUID();
      const walletEntry = await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId,
          accountCode: walletAccount,
          idempotencyKey: params.idempotencyKey,
          entryType: LedgerEntryType.CALL_DEBIT as any,
          deltaPaise: -params.amountPaise,
          balanceAfterPaise: newBalance,
          callRecordId: params.callRecordId ?? null,
          multiplierBps,
          description: params.description
        }
      });

      await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId,
          accountCode: 'PLATFORM_REVENUE',
          idempotencyKey: params.idempotencyKey,
          entryType: LedgerEntryType.CALL_DEBIT as any,
          deltaPaise: params.amountPaise,
          balanceAfterPaise: 0n,
          callRecordId: params.callRecordId ?? null,
          multiplierBps,
          description: params.description
        }
      });

      return {
        deduplicated: false,
        debitedPaise: params.amountPaise.toString(),
        balanceAfterPaise: newBalance.toString(),
        entry: this.mapLedgerEntry(walletEntry)
      };
    });
  }

  async reserveCallFunds(params: {
    organizationId: string;
    amountPaise: bigint;
    idempotencyKey: string;
    callRecordId?: string;
    multiplierBps?: number;
    description: string;
  }) {
    if (params.amountPaise <= 0n) {
      throw new BadRequestException('Reserve amount must be positive');
    }

    const reserveAccount = `ORG_RESERVE:${params.organizationId}`;
    const reserveContra = `ORG_RESERVE_CONTRA:${params.organizationId}`;
    const multiplierBps = params.multiplierBps ?? 100;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.walletLedgerEntry.findUnique({
        where: {
          idempotencyKey_accountCode: {
            idempotencyKey: params.idempotencyKey,
            accountCode: reserveAccount
          }
        }
      });

      if (existing) {
        return {
          deduplicated: true,
          reservedPaise: BigInt(existing.deltaPaise).toString(),
          entry: this.mapLedgerEntry(existing)
        };
      }

      await tx.$queryRaw`
        SELECT wallet_balance_paise, reserved_paise
        FROM organizations
        WHERE id = ${params.organizationId}
        FOR UPDATE
      `;

      const org = await tx.organization.findUnique({
        where: { id: params.organizationId }
      });
      if (!org) {
        throw new NotFoundException(`Organization '${params.organizationId}' not found`);
      }

      const balance = BigInt(org.walletBalancePaise ?? 0);
      const reserved = BigInt(org.reservedPaise ?? 0);
      if (balance - reserved < params.amountPaise) {
        throw new ConflictException('Insufficient wallet balance to reserve call funds');
      }

      const nextReserved = reserved + params.amountPaise;
      await tx.organization.update({
        where: { id: params.organizationId },
        data: { reservedPaise: nextReserved }
      });

      const journalGroupId = crypto.randomUUID();
      const reserveEntry = await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId,
          accountCode: reserveAccount,
          idempotencyKey: params.idempotencyKey,
          entryType: LedgerEntryType.CALL_RESERVE_HOLD as any,
          deltaPaise: params.amountPaise,
          balanceAfterPaise: nextReserved,
          callRecordId: params.callRecordId ?? null,
          multiplierBps,
          description: params.description
        }
      });

      await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId,
          accountCode: reserveContra,
          idempotencyKey: params.idempotencyKey,
          entryType: LedgerEntryType.CALL_RESERVE_HOLD as any,
          deltaPaise: -params.amountPaise,
          balanceAfterPaise: 0n,
          callRecordId: params.callRecordId ?? null,
          multiplierBps,
          description: params.description
        }
      });

      return {
        deduplicated: false,
        reservedPaise: nextReserved.toString(),
        entry: this.mapLedgerEntry(reserveEntry)
      };
    });
  }

  async settleCallReservation(params: {
    organizationId: string;
    reservedAmountPaise: bigint;
    actualBilledPaise: bigint;
    idempotencyKey: string;
    callRecordId?: string;
    multiplierBps?: number;
    description: string;
  }) {
    const walletAccount = `ORG_WALLET:${params.organizationId}`;
    const reserveAccount = `ORG_RESERVE:${params.organizationId}`;
    const reserveContra = `ORG_RESERVE_CONTRA:${params.organizationId}`;
    const multiplierBps = params.multiplierBps ?? 100;
    const settleKey = `${params.idempotencyKey}:settle`;
    const releaseKey = `${params.idempotencyKey}:release`;

    return this.prisma.$transaction(async (tx) => {
      const existingSettle = await tx.walletLedgerEntry.findUnique({
        where: {
          idempotencyKey_accountCode: {
            idempotencyKey: settleKey,
            accountCode: walletAccount
          }
        }
      });

      if (existingSettle) {
        const org = await tx.organization.findUnique({
          where: { id: params.organizationId }
        });
        const delta = BigInt(existingSettle.deltaPaise);
        return {
          deduplicated: true,
          debitedPaise: (delta < 0n ? -delta : 0n).toString(),
          balanceAfterPaise: BigInt(existingSettle.balanceAfterPaise).toString(),
          reservedAfterPaise: BigInt(org?.reservedPaise ?? 0).toString()
        };
      }

      if (params.callRecordId) {
        const existingForCall = await tx.walletLedgerEntry.findFirst({
          where: {
            organizationId: params.organizationId,
            callRecordId: params.callRecordId,
            entryType: LedgerEntryType.CALL_DEBIT as any,
            accountCode: walletAccount
          }
        });
        if (existingForCall) {
          const org = await tx.organization.findUnique({
            where: { id: params.organizationId }
          });
          const delta = BigInt(existingForCall.deltaPaise);
          return {
            deduplicated: true,
            debitedPaise: (delta < 0n ? -delta : 0n).toString(),
            balanceAfterPaise: BigInt(existingForCall.balanceAfterPaise).toString(),
            reservedAfterPaise: BigInt(org?.reservedPaise ?? 0).toString()
          };
        }
      }

      await tx.$queryRaw`
        SELECT wallet_balance_paise, reserved_paise
        FROM organizations
        WHERE id = ${params.organizationId}
        FOR UPDATE
      `;

      const org = await tx.organization.findUnique({
        where: { id: params.organizationId }
      });
      if (!org) {
        throw new NotFoundException(`Organization '${params.organizationId}' not found`);
      }

      const currentBalance = BigInt(org.walletBalancePaise ?? 0);
      const currentReserved = BigInt(org.reservedPaise ?? 0);

      const releaseAmount =
        params.reservedAmountPaise <= currentReserved
          ? params.reservedAmountPaise
          : currentReserved;
      const remainingReserved = currentReserved - releaseAmount;
      const availableBalanceAfterRelease =
        currentBalance > remainingReserved ? currentBalance - remainingReserved : 0n;
      const actualDebit =
        params.actualBilledPaise <= availableBalanceAfterRelease
          ? params.actualBilledPaise
          : availableBalanceAfterRelease;

      const nextReserved = remainingReserved;
      const nextBalance = currentBalance - actualDebit;

      await tx.organization.update({
        where: { id: params.organizationId },
        data: {
          reservedPaise: nextReserved,
          walletBalancePaise: nextBalance
        }
      });

      if (releaseAmount > 0n) {
        const releaseGroup = crypto.randomUUID();
        await tx.walletLedgerEntry.create({
          data: {
            organizationId: params.organizationId,
            journalGroupId: releaseGroup,
            accountCode: reserveAccount,
            idempotencyKey: releaseKey,
            entryType: LedgerEntryType.CALL_RESERVE_RELEASE as any,
            deltaPaise: -releaseAmount,
            balanceAfterPaise: nextReserved,
            callRecordId: params.callRecordId ?? null,
            multiplierBps,
            description: `${params.description} (reserve release)`
          }
        });
        await tx.walletLedgerEntry.create({
          data: {
            organizationId: params.organizationId,
            journalGroupId: releaseGroup,
            accountCode: reserveContra,
            idempotencyKey: releaseKey,
            entryType: LedgerEntryType.CALL_RESERVE_RELEASE as any,
            deltaPaise: releaseAmount,
            balanceAfterPaise: 0n,
            callRecordId: params.callRecordId ?? null,
            multiplierBps,
            description: `${params.description} (reserve release)`
          }
        });
      }

      // Always write a CALL_DEBIT settlement marker (even when actualDebit === 0n)
      // so zero-billed settlements are strictly idempotent and never double-release holds.
      const debitGroup = crypto.randomUUID();
      await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId: debitGroup,
          accountCode: walletAccount,
          idempotencyKey: settleKey,
          entryType: LedgerEntryType.CALL_DEBIT as any,
          deltaPaise: -actualDebit,
          balanceAfterPaise: nextBalance,
          callRecordId: params.callRecordId ?? null,
          multiplierBps,
          description: params.description
        }
      });
      await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId: debitGroup,
          accountCode: 'PLATFORM_REVENUE',
          idempotencyKey: settleKey,
          entryType: LedgerEntryType.CALL_DEBIT as any,
          deltaPaise: actualDebit,
          balanceAfterPaise: 0n,
          callRecordId: params.callRecordId ?? null,
          multiplierBps,
          description: params.description
        }
      });

      if (params.actualBilledPaise > actualDebit) {
        const overrunPaise = params.actualBilledPaise - actualDebit;
        await tx.auditLog.create({
          data: {
            action: 'WALLET_OVERRUN_RECORDED',
            entityType: 'Organization',
            entityId: params.organizationId,
            payload: {
              callRecordId: params.callRecordId ?? null,
              billedPaise: params.actualBilledPaise.toString(),
              debitedPaise: actualDebit.toString(),
              overrunUnbilledPaise: overrunPaise.toString()
            }
          }
        });
      }

      if (nextBalance <= nextReserved) {
        await tx.campaign.updateMany({
          where: { organizationId: params.organizationId, status: 'RUNNING' },
          data: { status: 'PAUSED' }
        });
      }

      return {
        deduplicated: false,
        debitedPaise: actualDebit.toString(),
        balanceAfterPaise: nextBalance.toString(),
        reservedAfterPaise: nextReserved.toString()
      };
    });
  }

  async adminAdjustBalance(params: {
    organizationId: string;
    deltaPaise: bigint;
    entryType: LedgerEntryType;
    idempotencyKey: string;
    description: string;
    actorId?: string;
    actorEmail?: string;
  }) {
    if (params.deltaPaise === 0n) {
      throw new BadRequestException('Adjustment deltaPaise cannot be zero');
    }

    const walletAccount = `ORG_WALLET:${params.organizationId}`;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.walletLedgerEntry.findUnique({
        where: {
          idempotencyKey_accountCode: {
            idempotencyKey: params.idempotencyKey,
            accountCode: walletAccount
          }
        }
      });
      if (existing) {
        return {
          deduplicated: true,
          balanceAfterPaise: BigInt(existing.balanceAfterPaise).toString(),
          entry: this.mapLedgerEntry(existing)
        };
      }

      await tx.$queryRaw`
        SELECT wallet_balance_paise, reserved_paise
        FROM organizations
        WHERE id = ${params.organizationId}
        FOR UPDATE
      `;

      const org = await tx.organization.findUnique({
        where: { id: params.organizationId }
      });
      if (!org) {
        throw new NotFoundException(`Organization '${params.organizationId}' not found`);
      }

      const currentBalance = BigInt(org.walletBalancePaise ?? 0);
      const currentReserved = BigInt(org.reservedPaise ?? 0);
      const nextBalance = currentBalance + params.deltaPaise;

      if (nextBalance < 0n || nextBalance < currentReserved) {
        throw new ConflictException(
          'Adjustment would push wallet balance below zero or reserved hold'
        );
      }

      await tx.organization.update({
        where: { id: params.organizationId },
        data: { walletBalancePaise: nextBalance }
      });

      const journalGroupId = crypto.randomUUID();
      const entry = await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId,
          accountCode: walletAccount,
          idempotencyKey: params.idempotencyKey,
          entryType: params.entryType as any,
          deltaPaise: params.deltaPaise,
          balanceAfterPaise: nextBalance,
          multiplierBps: 100,
          description: params.description
        }
      });

      await tx.walletLedgerEntry.create({
        data: {
          organizationId: params.organizationId,
          journalGroupId,
          accountCode: 'PLATFORM_ADJUSTMENT',
          idempotencyKey: params.idempotencyKey,
          entryType: params.entryType as any,
          deltaPaise: -params.deltaPaise,
          balanceAfterPaise: 0n,
          multiplierBps: 100,
          description: params.description
        }
      });

      await tx.auditLog.create({
        data: {
          action: 'ADMIN_WALLET_ADJUSTMENT',
          entityType: 'Organization',
          entityId: params.organizationId,
          actorId: params.actorId ?? null,
          actorEmail: params.actorEmail ?? null,
          payload: {
            deltaPaise: params.deltaPaise.toString(),
            balanceAfterPaise: nextBalance.toString(),
            entryType: params.entryType,
            description: params.description
          }
        }
      });

      return {
        deduplicated: false,
        balanceAfterPaise: nextBalance.toString(),
        walletBalanceInr: paiseToInrNumber(nextBalance),
        entry: this.mapLedgerEntry(entry)
      };
    });
  }
}
