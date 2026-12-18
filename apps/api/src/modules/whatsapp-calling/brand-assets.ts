import { BrandAssetType, BrandMediaAttachment } from '@talknex/shared';

export type BrandAssetKey =
  | 'plan_brochure'
  | 'plan_brochure_pdf'
  | 'feature_voice_calls'
  | 'feature_ai_chat'
  | 'feature_script_api'
  | 'setup_script_embed'
  | 'setup_call_now'
  | 'all_features'
  | 'all_setup_guides';

export interface BrandAssetDefinition {
  assetKey: Exclude<BrandAssetKey, 'all_features' | 'all_setup_guides'>;
  mediaType: 'image' | 'document';
  relativePath: string;
  filename: string;
  defaultCaption: string;
}

const SINGLE_ASSET_MAP: Record<
  Exclude<BrandAssetKey, 'all_features' | 'all_setup_guides'>,
  BrandAssetDefinition
> = {
  plan_brochure: {
    assetKey: 'plan_brochure',
    mediaType: 'image',
    relativePath: '/brand/emperornexus-plan-brochure.png',
    filename: 'emperornexus-plan-brochure.png',
    defaultCaption:
      'EmperorNexus Plans & Pricing Brochure (Starter ₹2,999/mo to Enterprise) — AI Voice Calls, AI Chat & 1-Line Website Script.'
  },
  plan_brochure_pdf: {
    assetKey: 'plan_brochure_pdf',
    mediaType: 'document',
    relativePath: '/brand/emperornexus-plan-brochure.pdf',
    filename: 'EmperorNexus-Plans-Brochure.pdf',
    defaultCaption:
      'EmperorNexus Official Plans & Unified Platform Brochure (PDF) — https://emperornexus.com'
  },
  feature_voice_calls: {
    assetKey: 'feature_voice_calls',
    mediaType: 'image',
    relativePath: '/brand/feature-ai-voice-calls.png',
    filename: 'emperornexus-ai-voice-calls.png',
    defaultCaption:
      'EmperorNexus AI Voice Calls — Inbound & outbound Phone + WhatsApp Calling in Hindi, Gujarati, Hinglish & English.'
  },
  feature_ai_chat: {
    assetKey: 'feature_ai_chat',
    mediaType: 'image',
    relativePath: '/brand/feature-ai-chat.png',
    filename: 'emperornexus-ai-chat.png',
    defaultCaption:
      'EmperorNexus AI Website & WhatsApp Chat — Shared business knowledge brain with live CRM & order lookups.'
  },
  feature_script_api: {
    assetKey: 'feature_script_api',
    mediaType: 'image',
    relativePath: '/brand/feature-script-api.png',
    filename: 'emperornexus-script-and-api.png',
    defaultCaption:
      'EmperorNexus Copy-Paste <script> & REST API — Go live on any website in 60 seconds with Voice, Chat & Call Now.'
  },
  setup_script_embed: {
    assetKey: 'setup_script_embed',
    mediaType: 'image',
    relativePath: '/brand/setup-guide-script-embed.png',
    filename: 'emperornexus-setup-guide-script-embed.png',
    defaultCaption:
      'EmperorNexus 3-Step Website Embed Guide: 1) Copy script in /app/integrations, 2) Allowlist domain, 3) Paste before </body>.'
  },
  setup_call_now: {
    assetKey: 'setup_call_now',
    mediaType: 'image',
    relativePath: '/brand/setup-guide-call-now.png',
    filename: 'emperornexus-setup-guide-call-now.png',
    defaultCaption:
      'EmperorNexus Call Now Guide: Visitor submits details -> WhatsApp "Hi" permission sent -> Visitor replies YES -> AI Voice Call starts.'
  }
};

export const BRAND_ASSET_KEYS: readonly BrandAssetKey[] = [
  'plan_brochure',
  'plan_brochure_pdf',
  'feature_voice_calls',
  'feature_ai_chat',
  'feature_script_api',
  'setup_script_embed',
  'setup_call_now',
  'all_features',
  'all_setup_guides'
] as const;

export function normalizeBrandAssetType(raw?: string | null): BrandAssetKey {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (cleaned === BrandAssetType.PLAN_BROCHURE_PDF || cleaned === 'brochure_pdf' || cleaned === 'pdf') {
    return 'plan_brochure_pdf';
  }
  if (cleaned === BrandAssetType.FEATURE_VOICE_CALLS || cleaned === 'voice_calls' || cleaned === 'voice') {
    return 'feature_voice_calls';
  }
  if (cleaned === BrandAssetType.FEATURE_AI_CHAT || cleaned === 'ai_chat' || cleaned === 'chat') {
    return 'feature_ai_chat';
  }
  if (cleaned === BrandAssetType.FEATURE_SCRIPT_API || cleaned === 'script_api' || cleaned === 'api') {
    return 'feature_script_api';
  }
  if (cleaned === BrandAssetType.SETUP_SCRIPT_EMBED || cleaned === 'script_setup' || cleaned === 'embed_guide') {
    return 'setup_script_embed';
  }
  if (cleaned === BrandAssetType.SETUP_CALL_NOW || cleaned === 'call_now_guide') {
    return 'setup_call_now';
  }
  if (cleaned === BrandAssetType.ALL_FEATURES || cleaned === 'features') {
    return 'all_features';
  }
  if (cleaned === BrandAssetType.ALL_SETUP_GUIDES || cleaned === 'setup_guides' || cleaned === 'setup') {
    return 'all_setup_guides';
  }
  return 'plan_brochure';
}

export function resolveBrandAssets(
  assetType?: string | null,
  customCaption?: string | null,
  siteBaseUrl?: string | null
): BrandMediaAttachment[] {
  const normalizedKey = normalizeBrandAssetType(assetType);
  const baseUrl = (
    siteBaseUrl ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'https://emperornexus.com'
  )
    .trim()
    .replace(/\/+$/, '');

  const keys: Array<Exclude<BrandAssetKey, 'all_features' | 'all_setup_guides'>> =
    normalizedKey === 'all_features'
      ? ['feature_voice_calls', 'feature_ai_chat', 'feature_script_api']
      : normalizedKey === 'all_setup_guides'
        ? ['setup_script_embed', 'setup_call_now']
        : [normalizedKey];

  const cleanCaption = customCaption?.trim();

  return keys.map((key, index) => {
    const def = SINGLE_ASSET_MAP[key];
    return {
      assetKey: def.assetKey,
      mediaType: def.mediaType,
      mediaUrl: `${baseUrl}${def.relativePath}`,
      caption: cleanCaption && index === 0 ? cleanCaption : def.defaultCaption,
      filename: def.filename
    };
  });
}
