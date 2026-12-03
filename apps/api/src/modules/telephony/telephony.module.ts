import { Module } from '@nestjs/common';
import { SipPoolService } from './sip-pool.service';
import { TelephonyService } from './telephony.service';

@Module({
  providers: [SipPoolService, TelephonyService],
  exports: [SipPoolService, TelephonyService]
})
export class TelephonyModule {}
