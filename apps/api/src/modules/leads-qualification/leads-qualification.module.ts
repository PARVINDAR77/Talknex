import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { WalletModule } from '../wallet/wallet.module';
import { TelephonyModule } from '../telephony/telephony.module';
import { WhatsAppCallingModule } from '../whatsapp-calling/whatsapp-calling.module';
import { WebhooksModule, isBullMqEnabled } from '../webhooks/webhooks.module';
import { ConvozaBridgeModule } from '../convoza-bridge/convoza-bridge.module';
import {
  LeadsQualificationService,
  POST_CALL_QUEUE
} from './leads-qualification.service';
import { LeadsQualificationProcessor } from './leads-qualification.processor';

const bullImports = isBullMqEnabled()
  ? [BullModule.registerQueue({ name: POST_CALL_QUEUE })]
  : [];

const bullProviders = isBullMqEnabled() ? [LeadsQualificationProcessor] : [];

@Module({
  imports: [
    WalletModule,
    TelephonyModule,
    WhatsAppCallingModule,
    WebhooksModule,
    ConvozaBridgeModule,
    ...bullImports
  ],
  providers: [LeadsQualificationService, ...bullProviders],
  exports: [LeadsQualificationService]
})
export class LeadsQualificationModule {}
