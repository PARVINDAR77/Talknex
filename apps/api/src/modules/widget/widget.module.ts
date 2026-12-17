import { Module } from '@nestjs/common';
import { CallNowModule } from '../call-now/call-now.module';
import { ConvozaBridgeModule } from '../convoza-bridge/convoza-bridge.module';
import { VoiceModule } from '../voice/voice.module';
import { WidgetAuthGuard } from './guards/widget-auth.guard';
import { WidgetPortalController, WidgetPublicController } from './widget.controller';
import { WidgetService } from './widget.service';

@Module({
  imports: [CallNowModule, ConvozaBridgeModule, VoiceModule],
  controllers: [WidgetPublicController, WidgetPortalController],
  providers: [WidgetService, WidgetAuthGuard],
  exports: [WidgetService]
})
export class WidgetModule {}
