import { Module } from '@nestjs/common';
import { WhatsAppCallingModule } from '../whatsapp-calling/whatsapp-calling.module';
import { ConvozaBridgeModule } from '../convoza-bridge/convoza-bridge.module';
import { TelephonyModule } from '../telephony/telephony.module';
import { CallNowController, CallNowConvozaController } from './call-now.controller';
import { CallNowService } from './call-now.service';

@Module({
  imports: [WhatsAppCallingModule, ConvozaBridgeModule, TelephonyModule],
  controllers: [CallNowController, CallNowConvozaController],
  providers: [CallNowService],
  exports: [CallNowService]
})
export class CallNowModule {}
