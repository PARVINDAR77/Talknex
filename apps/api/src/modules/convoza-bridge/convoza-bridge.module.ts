import { Module } from '@nestjs/common';
import { TelephonyModule } from '../telephony/telephony.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { AgentToolsModule } from '../agent-tools/agent-tools.module';
import { AdminModule } from '../admin/admin.module';
import {
  ConvozaBridgeController,
  ConvozaBridgePortalController
} from './convoza-bridge.controller';
import { ConvozaBridgeService } from './convoza-bridge.service';
import { ConvozaChatBrainService } from './convoza-chat-brain.service';

@Module({
  imports: [TelephonyModule, KnowledgeModule, AgentToolsModule, AdminModule],
  controllers: [ConvozaBridgePortalController, ConvozaBridgeController],
  providers: [ConvozaBridgeService, ConvozaChatBrainService],
  exports: [ConvozaBridgeService, ConvozaChatBrainService]
})
export class ConvozaBridgeModule {}
