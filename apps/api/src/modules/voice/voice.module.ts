import { Module } from '@nestjs/common';
import { TelephonyModule } from '../telephony/telephony.module';
import { WhatsAppCallingModule } from '../whatsapp-calling/whatsapp-calling.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { LeadsQualificationModule } from '../leads-qualification/leads-qualification.module';
import { AdminModule } from '../admin/admin.module';
import { VoiceController } from './voice.controller';
import { VoiceInternalController } from './voice-internal.controller';
import { VoiceService } from './voice.service';

@Module({
  imports: [
    TelephonyModule,
    WhatsAppCallingModule,
    WebhooksModule,
    LeadsQualificationModule,
    AdminModule
  ],
  controllers: [VoiceController, VoiceInternalController],
  providers: [VoiceService],
  exports: [VoiceService]
})
export class VoiceModule {}
