import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { WEBHOOKS_QUEUE, WebhooksService } from './webhooks.service';
import { WebhooksProcessor } from './webhooks.processor';

export function isBullMqEnabled(): boolean {
  return (
    process.env.NODE_ENV !== 'test' ||
    Boolean(process.env.REDIS_URL) ||
    Boolean(process.env.RUN_LIVE_REDIS_TESTS)
  );
}

const bullImports = isBullMqEnabled()
  ? [BullModule.registerQueue({ name: WEBHOOKS_QUEUE })]
  : [];

const bullProviders = isBullMqEnabled() ? [WebhooksProcessor] : [];

@Module({
  imports: [...bullImports],
  providers: [WebhooksService, ...bullProviders],
  exports: [WebhooksService]
})
export class WebhooksModule {}
