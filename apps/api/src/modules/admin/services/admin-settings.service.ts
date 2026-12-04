import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';
import { WebsiteSettingModel } from '@talknex/shared';

@Injectable()
export class AdminSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async getSettings(): Promise<
    WebsiteSettingModel & {
      platformOwner: string;
      environment: string;
      sandboxMode: boolean;
      apiVersion: string;
    }
  > {
    const settings = await this.prisma.websiteSetting.findFirst();
    if (!settings) {
      throw new NotFoundException('Website settings not initialized');
    }

    return {
      ...(settings as unknown as WebsiteSettingModel),
      platformOwner: 'Emperor Smart Solutions',
      environment: process.env.NODE_ENV || 'development',
      sandboxMode: process.env.VOICE_SANDBOX_MODE === 'true',
      apiVersion: 'v1.0.0'
    };
  }

  async getDataSummary() {
    const [
      organizations,
      demoOrganizations,
      users,
      voiceAgents,
      campaigns,
      callRecords,
      leadQualifications,
      transactions,
      demoBookings,
      contactEnquiries,
      auditLogs
    ] = await Promise.all([
      this.prisma.organization.count(),
      this.prisma.organization.count({
        where: {
          slug: {
            in: ['emperor-demo-realty', 'swiftcart-d2c-demo', 'careplus-clinics-demo']
          }
        }
      }),
      this.prisma.user.count(),
      this.prisma.voiceAgent.count(),
      this.prisma.campaign.count(),
      this.prisma.callRecord.count(),
      this.prisma.leadQualification.count(),
      this.prisma.transaction.count(),
      this.prisma.demoBooking.count(),
      this.prisma.contactEnquiry.count(),
      this.prisma.auditLog.count()
    ]);

    return {
      demoDataLoaded: demoOrganizations > 0,
      sandboxMode: process.env.VOICE_SANDBOX_MODE === 'true',
      counts: {
        organizations,
        demoOrganizations,
        users,
        voiceAgents,
        campaigns,
        callRecords,
        leadQualifications,
        transactions,
        demoBookings,
        contactEnquiries,
        auditLogs
      }
    };
  }

  async updateSettings(updates: Partial<WebsiteSettingModel>): Promise<WebsiteSettingModel> {
    const existing = await this.prisma.websiteSetting.findFirst();
    if (!existing) {
      throw new NotFoundException('Website settings not initialized');
    }

    const updated = await this.prisma.websiteSetting.update({
      where: { id: existing.id },
      data: {
        ...(updates.brandName !== undefined ? { brandName: updates.brandName } : {}),
        ...(updates.companyName !== undefined ? { companyName: updates.companyName } : {}),
        ...(updates.tagline !== undefined ? { tagline: updates.tagline } : {}),
        ...(updates.supportEmail !== undefined ? { supportEmail: updates.supportEmail } : {}),
        ...(updates.salesEmail !== undefined ? { salesEmail: updates.salesEmail } : {}),
        ...(updates.contactPhone !== undefined ? { contactPhone: updates.contactPhone } : {}),
        ...(updates.address !== undefined ? { address: updates.address } : {}),
        ...(updates.socialLinks !== undefined
          ? { socialLinks: updates.socialLinks as any }
          : {})
      }
    });

    await this.cache.del('settings:default');
    await this.prisma.auditLog.create({
      data: {
        action: 'SETTINGS_UPDATE',
        entityType: 'WebsiteSetting',
        entityId: existing.id,
        payload: updates as any
      }
    });

    return updated as unknown as WebsiteSettingModel;
  }
}
