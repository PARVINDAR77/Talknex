import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { VoiceEngineCallCompletedDto } from '@talknex/contracts';
import { LeadsQualificationService, POST_CALL_QUEUE } from './leads-qualification.service';

@Processor(POST_CALL_QUEUE)
export class LeadsQualificationProcessor extends WorkerHost {
  constructor(private readonly leadsQualificationService: LeadsQualificationService) {
    super();
  }

  async process(job: Job<VoiceEngineCallCompletedDto>): Promise<void> {
    await this.leadsQualificationService.processPostCall(job.data);
  }
}
