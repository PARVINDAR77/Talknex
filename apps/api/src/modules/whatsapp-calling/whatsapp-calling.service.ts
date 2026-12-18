import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  Optional
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { EncryptionService } from '../../infrastructure/crypto/encryption.service';
import { ConvozaBridgeService } from '../convoza-bridge/convoza-bridge.service';
import {
  CallStatus,
  VoiceChannel,
  WhatsAppChannelConfigModel,
  normalizeIndianPhoneE164
} from '@talknex/shared';
import { UpsertWhatsAppConfigDto } from '@talknex/contracts';
import { resolveBrandAssets } from './brand-assets';

export interface InboundWhatsAppReplyPayload {
  organizationId: string;
  contactPhone: string;
  messageText?: string;
  interactiveReplyId?: string;
  interactiveReplyTitle?: string;
  whatsappMessageId?: string;
}

export type InboundWhatsAppMessageHandler = (
  payload: InboundWhatsAppReplyPayload
) => Promise<unknown>;

@Injectable()
export class WhatsAppCallingService {
  private readonly logger = new Logger(WhatsAppCallingService.name);
  private readonly inboundMessageHandlers: InboundWhatsAppMessageHandler[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryptionService: EncryptionService,
    private readonly configService: ConfigService,
    @Optional() private readonly convozaBridge?: ConvozaBridgeService
  ) {}

  registerInboundMessageHandler(handler: InboundWhatsAppMessageHandler): void {
    this.inboundMessageHandlers.push(handler);
  }

  private mapConfig(row: any): WhatsAppChannelConfigModel {
    return {
      id: row.id,
      organizationId: row.organizationId,
      wabaId: row.wabaId,
      phoneNumberId: row.phoneNumberId,
      displayPhoneNumber: row.displayPhoneNumber,
      callPermissionTemplateName: row.callPermissionTemplateName ?? null,
      missedCallTemplateName: row.missedCallTemplateName ?? null,
      callingEnabled: Boolean(row.callingEnabled),
      livekitSipTrunkId: row.livekitSipTrunkId ?? null,
      isActive: Boolean(row.isActive),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  private hashVerifyToken(token: string): string {
    return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
  }

  private timingSafeEquals(aStr: string, bStr: string): boolean {
    const a = Buffer.from(aStr, 'utf8');
    const b = Buffer.from(bStr, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  async getConfig(organizationId: string): Promise<WhatsAppChannelConfigModel | null> {
    const row = await this.prisma.whatsAppChannelConfig.findUnique({
      where: { organizationId }
    });
    return row ? this.mapConfig(row) : null;
  }

  async upsertConfig(
    organizationId: string,
    dto: UpsertWhatsAppConfigDto
  ): Promise<WhatsAppChannelConfigModel> {
    const existing = await this.prisma.whatsAppChannelConfig.findUnique({
      where: { organizationId }
    });

    const isSandbox = this.configService.get<string>('VOICE_SANDBOX_MODE', 'true') === 'true';
    const envAccessToken = this.configService.get<string>('META_WHATSAPP_ACCESS_TOKEN')?.trim();
    const envAppSecret = this.configService.get<string>('META_APP_SECRET')?.trim();
    const envVerifyToken = this.configService.get<string>('META_WHATSAPP_VERIFY_TOKEN')?.trim();

    if (!isSandbox) {
      if (!dto.accessToken?.trim() && !existing?.accessTokenEncrypted && !envAccessToken) {
        throw new BadRequestException('WhatsApp accessToken is required when sandbox mode is disabled');
      }
      if (!dto.appSecret?.trim() && !existing?.appSecretEncrypted && !envAppSecret) {
        throw new BadRequestException('WhatsApp appSecret is required when sandbox mode is disabled');
      }
      if (!dto.verifyToken?.trim() && !existing?.verifyTokenHash && !envVerifyToken) {
        throw new BadRequestException('WhatsApp verifyToken is required when sandbox mode is disabled');
      }
    }

    const accessTokenEncrypted = dto.accessToken?.trim()
      ? this.encryptionService.encrypt(dto.accessToken.trim())
      : existing?.accessTokenEncrypted ??
        this.encryptionService.encrypt(envAccessToken || 'sandbox-wa-token');

    const appSecretEncrypted = dto.appSecret?.trim()
      ? this.encryptionService.encrypt(dto.appSecret.trim())
      : existing?.appSecretEncrypted ??
        this.encryptionService.encrypt(envAppSecret || 'sandbox-wa-app-secret');

    const verifyTokenHash = dto.verifyToken?.trim()
      ? this.hashVerifyToken(dto.verifyToken.trim())
      : existing?.verifyTokenHash ??
        this.hashVerifyToken(envVerifyToken || 'emperornexus-wa-verify');

    const saved = await this.prisma.whatsAppChannelConfig.upsert({
      where: { organizationId },
      update: {
        wabaId: dto.wabaId.trim(),
        phoneNumberId: dto.phoneNumberId.trim(),
        displayPhoneNumber: normalizeIndianPhoneE164(dto.displayPhoneNumber),
        accessTokenEncrypted,
        appSecretEncrypted,
        verifyTokenHash,
        callPermissionTemplateName: dto.callPermissionTemplateName?.trim() || null,
        missedCallTemplateName: dto.missedCallTemplateName?.trim() || null,
        callingEnabled: Boolean(dto.callingEnabled),
        isActive: true
      },
      create: {
        organizationId,
        wabaId: dto.wabaId.trim(),
        phoneNumberId: dto.phoneNumberId.trim(),
        displayPhoneNumber: normalizeIndianPhoneE164(dto.displayPhoneNumber),
        accessTokenEncrypted,
        appSecretEncrypted,
        verifyTokenHash,
        callPermissionTemplateName: dto.callPermissionTemplateName?.trim() || null,
        missedCallTemplateName: dto.missedCallTemplateName?.trim() || null,
        callingEnabled: Boolean(dto.callingEnabled),
        isActive: true
      }
    });

    return this.mapConfig(saved);
  }

  async verifyWebhookChallenge(
    mode?: string,
    verifyToken?: string,
    challenge?: string
  ): Promise<string> {
    if (mode !== 'subscribe' || !verifyToken || !challenge) {
      throw new ForbiddenException('Invalid Meta WhatsApp webhook verification parameters');
    }

    const envToken = this.configService.get<string>('META_WHATSAPP_VERIFY_TOKEN')?.trim();
    if (envToken && this.timingSafeEquals(verifyToken, envToken)) {
      return challenge;
    }

    const tokenHash = this.hashVerifyToken(verifyToken);
    const matchedConfig = await this.prisma.whatsAppChannelConfig.findFirst({
      where: { verifyTokenHash: tokenHash, isActive: true }
    });

    if (matchedConfig) {
      return challenge;
    }

    throw new ForbiddenException('Invalid WhatsApp webhook verify_token');
  }

  async verifyAndProcessWebhook(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
    payload: Record<string, any>
  ) {
    if (!rawBody || rawBody.length === 0) {
      throw new ForbiddenException('Missing raw webhook payload');
    }
    if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
      throw new ForbiddenException('Missing or malformed X-Hub-Signature-256 header');
    }

    const entry = Array.isArray(payload?.entry) ? payload.entry[0] : undefined;
    const changeValue = entry?.changes?.[0]?.value;
    const phoneNumberId = changeValue?.metadata?.phone_number_id as string | undefined;
    const wabaId = entry?.id as string | undefined;

    let matchedConfig: any = null;
    if (phoneNumberId || wabaId) {
      matchedConfig = await this.prisma.whatsAppChannelConfig.findFirst({
        where: {
          isActive: true,
          OR: [
            ...(phoneNumberId ? [{ phoneNumberId }] : []),
            ...(wabaId ? [{ wabaId }] : [])
          ]
        }
      });
    }

    let appSecret = this.configService.get<string>('META_APP_SECRET')?.trim() || '';
    if (matchedConfig?.appSecretEncrypted) {
      try {
        appSecret = this.encryptionService.decrypt(matchedConfig.appSecretEncrypted);
      } catch {
        // Keep env fallback if decryption fails
      }
    }

    if (!appSecret) {
      throw new ForbiddenException('WhatsApp App Secret is not configured');
    }

    const expectedSig =
      'sha256=' +
      crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');

    if (!this.timingSafeEquals(expectedSig, signatureHeader.trim())) {
      throw new ForbiddenException('Invalid X-Hub-Signature-256 webhook signature');
    }

    const calls = Array.isArray(changeValue?.calls) ? changeValue.calls : [];
    const processedEvents: Array<{ callId: string; event: string; roomName?: string }> = [];

    for (const callEvt of calls) {
      const waCallId = String(callEvt.id || crypto.randomUUID());
      const eventType = String(callEvt.event || 'connect').toLowerCase();
      const fromNumber = String(callEvt.from || callEvt.caller_number || 'whatsapp-user');
      const roomName = `wa-${waCallId.slice(0, 16)}`;

      if (matchedConfig) {
        if (eventType === 'connect') {
          const agent = await this.prisma.voiceAgent.findFirst({
            where: { organizationId: matchedConfig.organizationId, isActive: true },
            orderBy: { createdAt: 'asc' }
          });

          await this.prisma.callRecord.create({
            data: {
              organizationId: matchedConfig.organizationId,
              agentId: agent?.id ?? null,
              livekitRoomName: roomName,
              callerNumber: fromNumber,
              agentName: agent?.name ?? 'EmperorNexus WhatsApp Agent',
              direction: 'inbound',
              channel: VoiceChannel.WHATSAPP as any,
              status: CallStatus.IN_PROGRESS as any,
              startedAt: new Date()
            }
          });
        } else if (eventType === 'terminate') {
          const existingCall = await this.prisma.callRecord.findFirst({
            where: {
              organizationId: matchedConfig.organizationId,
              livekitRoomName: roomName
            }
          });
          if (existingCall) {
            await this.prisma.callRecord.update({
              where: { id: existingCall.id },
              data: {
                status: CallStatus.COMPLETED as any,
                endedReason: String(callEvt.status || 'TERMINATED'),
                endedAt: new Date()
              }
            });
          }
        }
      }

      processedEvents.push({ callId: waCallId, event: eventType, roomName });
    }

    const messages = Array.isArray(changeValue?.messages) ? changeValue.messages : [];
    let processedMessagesCount = 0;
    if (matchedConfig && messages.length > 0 && this.inboundMessageHandlers.length > 0) {
      for (const msg of messages) {
        const from = typeof msg?.from === 'string' ? msg.from.trim() : '';
        if (!from) continue;

        const interactiveReplyId =
          msg?.interactive?.button_reply?.id ||
          msg?.interactive?.list_reply?.id ||
          msg?.button?.payload ||
          undefined;
        const interactiveReplyTitle =
          msg?.interactive?.button_reply?.title ||
          msg?.interactive?.list_reply?.title ||
          msg?.button?.text ||
          undefined;
        const messageText =
          msg?.text?.body ||
          interactiveReplyTitle ||
          (typeof msg?.body === 'string' ? msg.body : undefined);

        for (const handler of this.inboundMessageHandlers) {
          await handler({
            organizationId: matchedConfig.organizationId,
            contactPhone: from,
            messageText,
            interactiveReplyId,
            interactiveReplyTitle,
            whatsappMessageId: typeof msg?.id === 'string' ? msg.id : undefined
          }).catch((err) => {
            this.logger.warn(
              `Inbound WhatsApp message handler failed: ${err instanceof Error ? err.message : err}`
            );
          });
        }
        processedMessagesCount += 1;
      }
    }

    return {
      received: true,
      processedCount: processedEvents.length,
      processedMessagesCount,
      events: processedEvents
    };
  }

  private async dispatchGraphMessage(
    organizationId: string,
    payload: Record<string, unknown>
  ): Promise<{ sent: boolean; sandbox: boolean; messageId: string }> {
    const config = await this.prisma.whatsAppChannelConfig.findUnique({
      where: { organizationId }
    });

    const isSandbox = this.configService.get<string>('VOICE_SANDBOX_MODE', 'true') === 'true';
    const envToken = this.configService.get<string>('META_WHATSAPP_ACCESS_TOKEN')?.trim();
    const envPhoneId = this.configService.get<string>('META_WHATSAPP_PHONE_NUMBER_ID')?.trim();

    let accessToken = envToken || '';
    let phoneNumberId = envPhoneId || '';

    if (config) {
      phoneNumberId = config.phoneNumberId;
      try {
        accessToken = this.encryptionService.decrypt(config.accessTokenEncrypted);
      } catch {
        // keep env fallback
      }
    }

    if (isSandbox || !accessToken || accessToken === 'sandbox-wa-token' || !phoneNumberId) {
      return {
        sent: true,
        sandbox: true,
        messageId: `wamid.sandbox.${crypto.randomUUID().slice(0, 12)}`
      };
    }

    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(8000)
        }
      );

      if (!res.ok) {
        const errText = await res.text();
        this.logger.warn(`Meta WhatsApp API error (${res.status}): ${errText}`);
        throw new BadRequestException(`WhatsApp Graph API returned HTTP ${res.status}`);
      }

      const data = (await res.json()) as any;
      return {
        sent: true,
        sandbox: false,
        messageId: data?.messages?.[0]?.id || `wamid.${crypto.randomUUID().slice(0, 12)}`
      };
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      this.logger.warn(
        `WhatsApp message dispatch failed: ${err instanceof Error ? err.message : err}`
      );
      return {
        sent: false,
        sandbox: false,
        messageId: ''
      };
    }
  }

  async sendCallPermissionRequest(organizationId: string, toNumber: string) {
    const config = await this.prisma.whatsAppChannelConfig.findUnique({
      where: { organizationId }
    });
    const templateName =
      config?.callPermissionTemplateName || 'call_now_permission_request';

    return this.dispatchGraphMessage(organizationId, {
      messaging_product: 'whatsapp',
      to: normalizeIndianPhoneE164(toNumber).replace(/^\+/, ''),
      type: 'template',
      template: {
        name: templateName,
        language: { code: 'en' }
      }
    });
  }

  async sendCallNowPermissionGreeting(params: {
    organizationId: string;
    toNumber: string;
    visitorName: string;
    brandName?: string;
    callNowRequestId?: string;
  }) {
    const config = await this.prisma.whatsAppChannelConfig?.findUnique({
      where: { organizationId: params.organizationId }
    });
    const templateName =
      config?.callPermissionTemplateName || 'call_now_permission_request';
    const normalizedPhone = normalizeIndianPhoneE164(params.toNumber);
    const cleanName = (params.visitorName || 'there').trim().slice(0, 80);
    const cleanBrand = (params.brandName || 'EmperorNexus').trim().slice(0, 80);
    const greetingText = `Hi ${cleanName}! Thanks for reaching out to ${cleanBrand}. Would you like our AI voice assistant to call you now? Reply YES to start your call, or NO to cancel.`;

    if (this.convozaBridge) {
      const bridgeResult = await this.convozaBridge.sendTemplateViaConvoza(params.organizationId, {
        contactPhone: normalizedPhone,
        contactName: cleanName,
        templateName,
        bodyParams: [cleanName, cleanBrand],
        bodyText: greetingText,
        buttons: [
          { id: 'call_now_yes', title: 'YES, Call Me' },
          { id: 'call_now_no', title: 'NO, Cancel' }
        ],
        callRecordId: params.callNowRequestId
      });
      if (bridgeResult.routedViaConvoza && bridgeResult.sent === true) {
        return {
          sent: true,
          sandbox: false,
          messageId: bridgeResult.wamid || '',
          routedViaConvoza: true,
          templateName,
          greetingText
        };
      }
    }

    const graphResult = await this.dispatchGraphMessage(params.organizationId, {
      messaging_product: 'whatsapp',
      to: normalizedPhone.replace(/^\+/, ''),
      type: 'template',
      template: {
        name: templateName,
        language: { code: 'en' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: cleanName },
              { type: 'text', text: cleanBrand }
            ]
          }
        ]
      }
    });

    return {
      ...graphResult,
      routedViaConvoza: false,
      templateName,
      greetingText
    };
  }

  async sendMissedCallCallbackTemplate(
    organizationId: string,
    toNumber: string,
    leadName?: string,
    callRecordId?: string
  ) {
    const config = await this.prisma.whatsAppChannelConfig?.findUnique({
      where: { organizationId }
    });
    const templateName = config?.missedCallTemplateName || 'emperornexus_missed_call_callback';
    const normalizedPhone = normalizeIndianPhoneE164(toNumber);

    if (this.convozaBridge) {
      const bridgeResult = await this.convozaBridge.sendTemplateViaConvoza(organizationId, {
        contactPhone: normalizedPhone,
        contactName: leadName,
        templateName,
        bodyParams: leadName ? [leadName] : undefined,
        callRecordId
      });
      if (bridgeResult.routedViaConvoza && bridgeResult.sent === true) {
        return {
          sent: true,
          sandbox: false,
          messageId: bridgeResult.wamid || '',
          routedViaConvoza: true
        };
      }
    }

    return this.dispatchGraphMessage(organizationId, {
      messaging_product: 'whatsapp',
      to: normalizedPhone.replace(/^\+/, ''),
      type: 'template',
      template: {
        name: templateName,
        language: { code: 'en' },
        components: leadName
          ? [
              {
                type: 'body',
                parameters: [{ type: 'text', text: leadName }]
              }
            ]
          : undefined
      }
    });
  }

  async sendPostCallBrochure(
    organizationId: string,
    toNumber: string,
    templateName = 'brochure_followup',
    callRecordId?: string
  ) {
    const normalizedPhone = normalizeIndianPhoneE164(toNumber);

    if (this.convozaBridge) {
      const bridgeResult = await this.convozaBridge.sendTemplateViaConvoza(organizationId, {
        contactPhone: normalizedPhone,
        templateName,
        callRecordId
      });
      if (bridgeResult.routedViaConvoza && bridgeResult.sent === true) {
        return {
          sent: true,
          sandbox: false,
          messageId: bridgeResult.wamid || '',
          routedViaConvoza: true
        };
      }
    }

    return this.dispatchGraphMessage(organizationId, {
      messaging_product: 'whatsapp',
      to: normalizedPhone.replace(/^\+/, ''),
      type: 'template',
      template: {
        name: templateName,
        language: { code: 'en' }
      }
    });
  }

  async sendBrandAssets(params: {
    organizationId: string;
    toNumber: string;
    assetType?: string;
    caption?: string;
    callRecordId?: string;
    contactName?: string;
  }) {
    const normalizedPhone = normalizeIndianPhoneE164(params.toNumber);
    const siteBaseUrl = this.configService.get<string>(
      'NEXT_PUBLIC_SITE_URL',
      'https://emperornexus.com'
    );
    const assets = resolveBrandAssets(params.assetType, params.caption, siteBaseUrl);

    const dispatched: Array<{
      assetKey: string;
      mediaType: 'image' | 'document';
      mediaUrl: string;
      sent: boolean;
      sandbox: boolean;
      messageId: string;
      routedViaConvoza: boolean;
    }> = [];

    for (const asset of assets) {
      let sentViaConvoza = false;
      if (this.convozaBridge) {
        const bridgeRes = await this.convozaBridge.sendMediaViaConvoza(params.organizationId, {
          contactPhone: normalizedPhone,
          contactName: params.contactName,
          mediaType: asset.mediaType,
          mediaUrl: asset.mediaUrl,
          caption: asset.caption,
          filename: asset.filename,
          assetKey: asset.assetKey,
          callRecordId: params.callRecordId
        });
        if (bridgeRes.routedViaConvoza && bridgeRes.sent === true) {
          sentViaConvoza = true;
          dispatched.push({
            assetKey: asset.assetKey,
            mediaType: asset.mediaType,
            mediaUrl: asset.mediaUrl,
            sent: true,
            sandbox: false,
            messageId: bridgeRes.wamid || '',
            routedViaConvoza: true
          });
        }
      }

      if (!sentViaConvoza) {
        const graphPayload: Record<string, unknown> =
          asset.mediaType === 'document'
            ? {
                messaging_product: 'whatsapp',
                to: normalizedPhone.replace(/^\+/, ''),
                type: 'document',
                document: {
                  link: asset.mediaUrl,
                  caption: asset.caption,
                  filename: asset.filename || 'EmperorNexus-Brochure.pdf'
                }
              }
            : {
                messaging_product: 'whatsapp',
                to: normalizedPhone.replace(/^\+/, ''),
                type: 'image',
                image: {
                  link: asset.mediaUrl,
                  caption: asset.caption
                }
              };
        const graphRes = await this.dispatchGraphMessage(params.organizationId, graphPayload);
        dispatched.push({
          assetKey: asset.assetKey,
          mediaType: asset.mediaType,
          mediaUrl: asset.mediaUrl,
          sent: graphRes.sent,
          sandbox: graphRes.sandbox,
          messageId: graphRes.messageId,
          routedViaConvoza: false
        });
      }
    }

    return {
      sent: dispatched.some((d) => d.sent),
      sandbox: dispatched.every((d) => d.sandbox),
      messageId: dispatched[0]?.messageId || '',
      routedViaConvoza: dispatched.some((d) => d.routedViaConvoza),
      assetsDispatched: dispatched
    };
  }
}
