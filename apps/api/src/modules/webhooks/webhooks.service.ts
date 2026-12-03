import {
  Injectable,
  Logger,
  NotFoundException,
  Optional
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { EncryptionService } from '../../infrastructure/crypto/encryption.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import {
  WebhookDeliveryModel,
  WebhookDeliveryStatus,
  WebhookEndpointModel
} from '@talknex/shared';
import { CreateWebhookEndpointDto } from '@talknex/contracts';
import { assertSafePublicUrl, safeOutboundFetch } from './ssrf.util';

export const WEBHOOKS_QUEUE = 'webhooks-delivery';
const MAX_DELIVERY_ATTEMPTS = 5;

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryptionService: EncryptionService,
    private readonly cacheService: CacheService,
    @Optional() @InjectQueue(WEBHOOKS_QUEUE) private readonly webhooksQueue?: Queue
  ) {}

  private mapEndpoint(row: any): WebhookEndpointModel {
    return {
      id: row.id,
      organizationId: row.organizationId,
      name: row.name,
      url: row.url,
      events: Array.isArray(row.events) ? (row.events as string[]) : [],
      isActive: Boolean(row.isActive),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  private mapDelivery(row: any): WebhookDeliveryModel {
    return {
      id: row.id,
      organizationId: row.organizationId,
      endpointId: row.endpointId,
      eventType: row.eventType,
      payload: (row.payload as Record<string, unknown>) || {},
      status: row.status as WebhookDeliveryStatus,
      attempts: row.attempts ?? 0,
      lastHttpStatus: row.lastHttpStatus ?? null,
      lastError: row.lastError ?? null,
      nextRetryAt: row.nextRetryAt ?? null,
      deliveredAt: row.deliveredAt ?? null,
      createdAt: row.createdAt
    };
  }

  async listEndpoints(organizationId: string): Promise<WebhookEndpointModel[]> {
    const rows = await this.prisma.webhookEndpoint.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' }
    });
    return rows.map((r) => this.mapEndpoint(r));
  }

  async createEndpoint(
    organizationId: string,
    dto: CreateWebhookEndpointDto
  ): Promise<WebhookEndpointModel & { signingSecret?: string }> {
    await assertSafePublicUrl(dto.url);

    const rawSecret = dto.secret?.trim() || crypto.randomBytes(24).toString('hex');
    const secretEncrypted = this.encryptionService.encrypt(rawSecret);

    const created = await this.prisma.webhookEndpoint.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        url: dto.url.trim(),
        secretEncrypted,
        events: dto.events,
        isActive: dto.isActive ?? true
      }
    });

    return {
      ...this.mapEndpoint(created),
      ...(dto.secret ? {} : { signingSecret: rawSecret })
    };
  }

  async deleteEndpoint(organizationId: string, endpointId: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.webhookEndpoint.findFirst({
      where: { id: endpointId, organizationId }
    });
    if (!existing) {
      throw new NotFoundException(`Webhook endpoint '${endpointId}' not found`);
    }
    await this.prisma.webhookEndpoint.delete({ where: { id: endpointId } });
    return { deleted: true };
  }

  async listDeliveries(
    organizationId: string,
    status?: WebhookDeliveryStatus,
    page = 1,
    limit = 20
  ) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const where: Record<string, unknown> = { organizationId };
    if (status) {
      where.status = status;
    }

    const [total, rows] = await Promise.all([
      this.prisma.webhookDelivery.count({ where }),
      this.prisma.webhookDelivery.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit
      })
    ]);

    return {
      items: rows.map((r) => this.mapDelivery(r)),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit))
    };
  }

  async enqueueEvent(
    organizationId: string,
    eventType: string,
    payload: Record<string, unknown>
  ): Promise<WebhookDeliveryModel[]> {
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: { organizationId, isActive: true }
    });

    const matching = endpoints.filter((ep) => {
      const events = Array.isArray(ep.events) ? (ep.events as string[]) : [];
      return events.includes('*') || events.includes(eventType);
    });

    const deliveries: WebhookDeliveryModel[] = [];

    for (const endpoint of matching) {
      const delivery = await this.prisma.webhookDelivery.create({
        data: {
          organizationId,
          endpointId: endpoint.id,
          eventType,
          payload: payload as any,
          status: WebhookDeliveryStatus.PENDING as any,
          attempts: 0
        }
      });
      deliveries.push(this.mapDelivery(delivery));

      if (this.webhooksQueue && this.cacheService.isRedisActive()) {
        try {
          await this.webhooksQueue.add(
            'deliver',
            { deliveryId: delivery.id },
            {
              attempts: MAX_DELIVERY_ATTEMPTS,
              backoff: { type: 'exponential', delay: 5000 },
              removeOnComplete: true,
              removeOnFail: false
            }
          );
          continue;
        } catch (err) {
          this.logger.warn(
            `BullMQ webhook enqueue failed, executing inline: ${err instanceof Error ? err.message : err}`
          );
        }
      }

      // Deterministic inline dispatch when Redis/BullMQ is unavailable (e.g. unit tests)
      if (process.env.NODE_ENV !== 'test') {
        void this.deliverWebhook(delivery.id);
      }
    }

    return deliveries;
  }

  async deliverWebhook(deliveryId: string): Promise<WebhookDeliveryModel> {
    const delivery = await this.prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { endpoint: true }
    });

    if (!delivery || !delivery.endpoint) {
      throw new NotFoundException(`Webhook delivery '${deliveryId}' not found`);
    }

    const endpoint = delivery.endpoint;
    const nextAttempt = (delivery.attempts ?? 0) + 1;
    const secret = this.encryptionService.decrypt(endpoint.secretEncrypted);
    const body = JSON.stringify({
      id: delivery.id,
      eventType: delivery.eventType,
      organizationId: delivery.organizationId,
      timestamp: new Date().toISOString(),
      data: delivery.payload
    });

    const signature = crypto
      .createHmac('sha256', secret)
      .update(body)
      .digest('hex');

    try {
      const res = await safeOutboundFetch(endpoint.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TalkNex-Signature': `sha256=${signature}`,
          'X-TalkNex-Event': delivery.eventType,
          'X-TalkNex-Delivery': delivery.id
        },
        body
      });

      if (res.ok) {
        const updated = await this.prisma.webhookDelivery.update({
          where: { id: delivery.id },
          data: {
            status: WebhookDeliveryStatus.DELIVERED as any,
            attempts: nextAttempt,
            lastHttpStatus: res.status,
            lastError: null,
            deliveredAt: new Date(),
            nextRetryAt: null
          }
        });
        return this.mapDelivery(updated);
      }

      const isDlq = nextAttempt >= MAX_DELIVERY_ATTEMPTS;
      const backoffMs = Math.min(3_600_000, 5000 * Math.pow(2, nextAttempt - 1));
      const updated = await this.prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: (isDlq ? WebhookDeliveryStatus.DLQ : WebhookDeliveryStatus.RETRYING) as any,
          attempts: nextAttempt,
          lastHttpStatus: res.status,
          lastError: `HTTP ${res.status}`,
          nextRetryAt: isDlq ? null : new Date(Date.now() + backoffMs)
        }
      });
      return this.mapDelivery(updated);
    } catch (err) {
      const isDlq = nextAttempt >= MAX_DELIVERY_ATTEMPTS;
      const backoffMs = Math.min(3_600_000, 5000 * Math.pow(2, nextAttempt - 1));
      const updated = await this.prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: (isDlq ? WebhookDeliveryStatus.DLQ : WebhookDeliveryStatus.RETRYING) as any,
          attempts: nextAttempt,
          lastError: err instanceof Error ? err.message : 'Delivery error',
          nextRetryAt: isDlq ? null : new Date(Date.now() + backoffMs)
        }
      });
      return this.mapDelivery(updated);
    }
  }

  async retryDelivery(organizationId: string, deliveryId: string): Promise<WebhookDeliveryModel> {
    const existing = await this.prisma.webhookDelivery.findFirst({
      where: { id: deliveryId, organizationId }
    });
    if (!existing) {
      throw new NotFoundException(`Webhook delivery '${deliveryId}' not found`);
    }

    await this.prisma.webhookDelivery.update({
      where: { id: deliveryId },
      data: { status: WebhookDeliveryStatus.PENDING as any, nextRetryAt: null }
    });

    return this.deliverWebhook(deliveryId);
  }
}
