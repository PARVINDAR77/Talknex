import { Module } from '@nestjs/common';
import { TelephonyModule } from '../telephony/telephony.module';
import {
  ConvozaBridgeController,
  ConvozaBridgePortalController
} from './convoza-bridge.controller';
import { ConvozaBridgeService } from './convoza-bridge.service';

@Module({
  imports: [TelephonyModule],
  controllers: [ConvozaBridgePortalController, ConvozaBridgeController],
  providers: [ConvozaBridgeService],
  exports: [ConvozaBridgeService]
})
export class ConvozaBridgeModule {}
