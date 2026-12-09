import { Module } from '@nestjs/common';
import { AgentToolsController } from './agent-tools.controller';
import { AgentToolsService } from './agent-tools.service';

@Module({
  controllers: [AgentToolsController],
  providers: [AgentToolsService],
  exports: [AgentToolsService]
})
export class AgentToolsModule {}

