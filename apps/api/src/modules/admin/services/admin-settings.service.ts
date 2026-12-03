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
    WebsiteSettingModel & { platformOwner: string; environment: string; apiVersion: string }
  > {
    const settings = await this.prisma.websiteSetting.findFirst();
    if (!settings) {
      throw new NotFoundException('Website settings not initialized');
    }

    return {
      ...(settings as unknown as WebsiteSettingModel),
      platformOwner: 'Emperor Smart Solutions',
      environment: process.env.NODE_ENV || 'development',
      apiVersion: 'v1.0.0'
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
