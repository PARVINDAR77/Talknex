import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import {
  CAMPAIGNS_DIALER_QUEUE,
  CampaignsService,
  DialLeadJobData
} from './campaigns.service';

@Processor(CAMPAIGNS_DIALER_QUEUE)
export class CampaignsProcessor extends WorkerHost {
  constructor(private readonly campaignsService: CampaignsService) {
    super();
  }

  async process(job: Job<DialLeadJobData>): Promise<unknown> {
    return this.campaignsService.processDialJob(job.data);
  }
}
