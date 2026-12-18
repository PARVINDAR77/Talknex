import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from './infrastructure/database/prisma.module';
import { CacheModule } from './infrastructure/cache/cache.module';
import { CacheService } from './infrastructure/cache/cache.service';
import { CryptoModule } from './infrastructure/crypto/crypto.module';
import { EmailModule } from './infrastructure/email/email.module';
import { AuthModule } from './modules/auth/auth.module';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';
import { CsrfGuard } from './modules/auth/guards/csrf.guard';
import {
  DistributedThrottlerGuard,
  RedisThrottlerStorage
} from './common/guards/throttler.guard';
import { WalletModule } from './modules/wallet/wallet.module';
import { HealthModule } from './modules/health/health.module';
import { PagesModule } from './modules/pages/pages.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { BlogModule } from './modules/blog/blog.module';
import { UseCasesModule } from './modules/use-cases/use-cases.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { FaqModule } from './modules/faq/faq.module';
import { LeadsModule } from './modules/leads/leads.module';
import { SearchModule } from './modules/search/search.module';
import { AdminModule } from './modules/admin/admin.module';
import { TelephonyModule } from './modules/telephony/telephony.module';
import { KnowledgeModule } from './modules/knowledge/knowledge.module';
import { WebhooksModule, isBullMqEnabled } from './modules/webhooks/webhooks.module';
import { WhatsAppCallingModule } from './modules/whatsapp-calling/whatsapp-calling.module';
import { LeadsQualificationModule } from './modules/leads-qualification/leads-qualification.module';
import { CampaignsModule } from './modules/campaigns/campaigns.module';
import { VoiceModule } from './modules/voice/voice.module';
import { AppPortalModule } from './modules/app-portal/app-portal.module';
import { ConvozaBridgeModule } from './modules/convoza-bridge/convoza-bridge.module';
import { AgentToolsModule } from './modules/agent-tools/agent-tools.module';
import { CallNowModule } from './modules/call-now/call-now.module';
import { WidgetModule } from './modules/widget/widget.module';

const bullRootImports = isBullMqEnabled()
  ? [
      BullModule.forRootAsync({
        imports: [ConfigModule],
        inject: [ConfigService],
        useFactory: (config: ConfigService) => {
          const redisUrl = config.get<string>('REDIS_URL');
          if (redisUrl) {
            const parsed = new URL(redisUrl);
            return {
              connection: {
                host: parsed.hostname,
                port: Number(parsed.port || 6379),
                password: parsed.password || undefined,
                maxRetriesPerRequest: null,
                enableOfflineQueue: false,
                lazyConnect: true
              }
            };
          }
          return {
            connection: {
              host: config.get<string>('REDIS_HOST', 'localhost'),
              port: Number(config.get<number>('REDIS_PORT', 6379)),
              password: config.get<string>('REDIS_PASSWORD') || undefined,
              maxRetriesPerRequest: null,
              enableOfflineQueue: false,
              lazyConnect: true
            }
          };
        }
      })
    ]
  : [];

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env']
    }),
    ...bullRootImports,
    ThrottlerModule.forRootAsync({
      imports: [CacheModule, ConfigModule],
      inject: [CacheService, ConfigService],
      useFactory: (cache: CacheService, config: ConfigService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: Number(config.get('RATE_LIMIT_TTL', 60)) * 1000,
            limit: Number(config.get('RATE_LIMIT_MAX', 120))
          }
        ],
        storage: new RedisThrottlerStorage(cache)
      })
    }),
    PrismaModule,
    CacheModule,
    CryptoModule,
    EmailModule,
    AuthModule,
    WalletModule,
    HealthModule,
    PagesModule,
    PricingModule,
    BlogModule,
    UseCasesModule,
    IntegrationsModule,
    FaqModule,
    LeadsModule,
    SearchModule,
    AdminModule,
    TelephonyModule,
    KnowledgeModule,
    WebhooksModule,
    WhatsAppCallingModule,
    LeadsQualificationModule,
    CampaignsModule,
    VoiceModule,
    AppPortalModule,
    ConvozaBridgeModule,
    AgentToolsModule,
    CallNowModule,
    WidgetModule
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: DistributedThrottlerGuard
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard
    },
    {
      provide: APP_GUARD,
      useClass: CsrfGuard
    }
  ]
})
export class AppModule {}
