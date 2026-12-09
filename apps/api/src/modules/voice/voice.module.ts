import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TelephonyModule } from '../telephony/telephony.module';
import { WhatsAppCallingModule } from '../whatsapp-calling/whatsapp-calling.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { LeadsQualificationModule } from '../leads-qualification/leads-qualification.module';
import { AdminModule } from '../admin/admin.module';
import { ConvozaBridgeModule } from '../convoza-bridge/convoza-bridge.module';
import { AgentToolsModule } from '../agent-tools/agent-tools.module';
import { CAMPAIGNS_DIALER_QUEUE } from '../campaigns/campaigns.service';
import { VoiceController } from './voice.controller';
import { VoiceInternalController } from './voice-internal.controller';
import { VoiceService } from './voice.service';

@Module({
  imports: [
    BullModule.registerQueue({ name: CAMPAIGNS_DIALER_QUEUE }),
    TelephonyModule,
    WhatsAppCallingModule,
    WebhooksModule,
    LeadsQualificationModule,
    AdminModule,
    ConvozaBridgeModule,
    AgentToolsModule
  ],
  controllers: [VoiceController, VoiceInternalController],
  providers: [VoiceService],
  exports: [VoiceService]
})
export class VoiceModule {}
