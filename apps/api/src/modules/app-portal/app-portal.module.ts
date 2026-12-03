import { Module } from '@nestjs/common';
import { WalletModule } from '../wallet/wallet.module';
import { TelephonyModule } from '../telephony/telephony.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { CampaignsModule } from '../campaigns/campaigns.module';
import { LeadsQualificationModule } from '../leads-qualification/leads-qualification.module';
import { WhatsAppCallingModule } from '../whatsapp-calling/whatsapp-calling.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { VoiceModule } from '../voice/voice.module';
import { AppPortalController } from './app-portal.controller';
import { AppPortalService } from './app-portal.service';

@Module({
  imports: [
    WalletModule,
    TelephonyModule,
    KnowledgeModule,
    CampaignsModule,
    LeadsQualificationModule,
    WhatsAppCallingModule,
    WebhooksModule,
    VoiceModule
  ],
  controllers: [AppPortalController],
  providers: [AppPortalService]
})
export class AppPortalModule {}
