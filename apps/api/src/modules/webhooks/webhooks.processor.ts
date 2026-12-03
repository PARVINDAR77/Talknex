import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { WEBHOOKS_QUEUE, WebhooksService } from './webhooks.service';
import { WebhookDeliveryStatus } from '@talknex/shared';

@Processor(WEBHOOKS_QUEUE)
export class WebhooksProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhooksProcessor.name);

  constructor(private readonly webhooksService: WebhooksService) {
    super();
  }

  async process(job: Job<{ deliveryId: string }>): Promise<void> {
    const result = await this.webhooksService.deliverWebhook(job.data.deliveryId);
    if (result.status === WebhookDeliveryStatus.RETRYING) {
      throw new Error(result.lastError || `Webhook retry scheduled (${result.lastHttpStatus})`);
    }
    if (result.status === WebhookDeliveryStatus.DLQ) {
      this.logger.warn(`Webhook delivery ${result.id} moved to DLQ after ${result.attempts} attempts`);
    }
  }
}
