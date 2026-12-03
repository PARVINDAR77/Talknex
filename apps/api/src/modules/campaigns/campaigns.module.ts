import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { WalletModule } from '../wallet/wallet.module';
import { TelephonyModule } from '../telephony/telephony.module';
import { WhatsAppCallingModule } from '../whatsapp-calling/whatsapp-calling.module';
import { isBullMqEnabled } from '../webhooks/webhooks.module';
import { CAMPAIGNS_DIALER_QUEUE, CampaignsService } from './campaigns.service';
import { CampaignsProcessor } from './campaigns.processor';

const bullImports = isBullMqEnabled()
  ? [BullModule.registerQueue({ name: CAMPAIGNS_DIALER_QUEUE })]
  : [];

const bullProviders = isBullMqEnabled() ? [CampaignsProcessor] : [];

@Module({
  imports: [WalletModule, TelephonyModule, WhatsAppCallingModule, ...bullImports],
  providers: [CampaignsService, ...bullProviders],
  exports: [CampaignsService]
})
export class CampaignsModule {}
