import { Module } from '@nestjs/common';
import { WhatsAppCallingController } from './whatsapp-calling.controller';
import { WhatsAppCallingService } from './whatsapp-calling.service';

@Module({
  controllers: [WhatsAppCallingController],
  providers: [WhatsAppCallingService],
  exports: [WhatsAppCallingService]
})
export class WhatsAppCallingModule {}
