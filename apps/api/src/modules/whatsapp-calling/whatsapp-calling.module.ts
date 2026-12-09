import { Module } from '@nestjs/common';
import { ConvozaBridgeModule } from '../convoza-bridge/convoza-bridge.module';
import { WhatsAppCallingController } from './whatsapp-calling.controller';
import { WhatsAppCallingService } from './whatsapp-calling.service';

@Module({
  imports: [ConvozaBridgeModule],
  controllers: [WhatsAppCallingController],
  providers: [WhatsAppCallingService],
  exports: [WhatsAppCallingService]
})
export class WhatsAppCallingModule {}
