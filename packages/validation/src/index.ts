import { z } from 'zod';
import { VoiceChannel } from '@talknex/shared';

export const ContactEnquirySchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().email('Please enter a valid work email address'),
  phone: z.string().min(10, 'Please enter a valid 10-digit phone number').max(15),
  company: z.string().min(2, 'Company name is required').max(150),
  industry: z.string().min(2, 'Please select your industry').max(100),
  message: z.string().min(10, 'Message must be at least 10 characters').max(2000),
  sourcePage: z.string().optional(),
  utmParams: z.record(z.string()).optional(),
  consent: z.boolean().refine((val) => val === true, {
    message: 'You must agree to receive communications from TalkNex'
  }),
  honeypot: z.string().max(0, 'Spam detected').optional()
});

export const DemoBookingSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().email('Please enter a valid business email address'),
  phone: z.string().min(10, 'Please enter a valid phone number').max(15),
  company: z.string().min(2, 'Company name is required').max(150),
  industry: z.string().min(2, 'Please select your industry').max(100),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  preferredTime: z.string().min(3, 'Please select a preferred time slot'),
  timeZone: z.string().default('Asia/Kolkata'),
  requirements: z.string().max(1000).optional(),
  consent: z.boolean().refine((val) => val === true, {
    message: 'You must agree to receive demo communications'
  }),
  honeypot: z.string().max(0, 'Spam detected').optional()
});

export const NewsletterSubscriptionSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  sourcePage: z.string().optional()
});

const phoneE164OrIndianSchema = z
  .string()
  .trim()
  .regex(/^(\+?[1-9]\d{9,14}|[6-9]\d{9})$/, 'Enter a valid phone number with country code');

const publicHttpsOrHttpUrlSchema = z
  .string()
  .trim()
  .url('Enter a valid URL')
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'URL must use http or https protocol');

export const LoginSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address').max(255),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128)
  })
  .strict();

export const RegisterSchema = z
  .object({
    name: z.string().trim().min(2, 'Name is required').max(100),
    email: z.string().trim().email('Enter a valid work email').max(255),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Za-z]/, 'Password must contain at least one letter')
      .regex(/\d/, 'Password must contain at least one number'),
    organizationName: z.string().trim().min(2, 'Company name is required').max(150),
    industry: z.string().trim().min(2, 'Industry is required').max(100),
    phone: phoneE164OrIndianSchema.optional()
  })
  .strict();

export const TopupWalletSchema = z
  .object({
    amountInr: z.number().min(100, 'Minimum top-up is ₹100').max(500000, 'Maximum single top-up is ₹5,00,000'),
    paymentMethod: z.enum(['RAZORPAY', 'SANDBOX']).optional(),
    idempotencyKey: z.string().trim().min(8).max(128),
    razorpayOrderId: z.string().trim().max(128).optional(),
    razorpayPaymentId: z.string().trim().max(128).optional(),
    razorpaySignature: z.string().trim().max(256).optional(),
    description: z.string().trim().max(240).optional()
  })
  .strict();

export const CreateVoiceAgentSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    industry: z.string().trim().min(2).max(100),
    languagePrimary: z.string().trim().min(2).max(20).default('hi-IN'),
    supportedLanguages: z.array(z.string().trim().min(2).max(20)).min(1).max(12),
    systemPrompt: z.string().trim().min(20).max(8000),
    greetingMessage: z.string().trim().min(5).max(500),
    sttProvider: z.enum(['sarvam', 'deepgram', 'groq_whisper', 'sandbox']),
    llmProvider: z.enum(['groq', 'gemini_flash', 'openai_gpt4o_mini', 'gemini_live', 'openai_realtime', 'sandbox']),
    ttsProvider: z.enum(['azure_neural', 'sarvam_bulbul', 'cartesia', 'elevenlabs', 'sandbox']),
    voiceId: z.string().trim().min(1).max(120),
    allowWhatsAppTransfer: z.boolean().optional().default(true),
    transferPhoneNumber: phoneE164OrIndianSchema.optional()
  })
  .strict();

export const UpdateVoiceAgentSchema = CreateVoiceAgentSchema.partial().extend({
  isActive: z.boolean().optional()
});

export const CreateKnowledgeTextSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    agentId: z.string().uuid().optional(),
    sourceType: z.enum(['TEXT', 'FAQ']).optional().default('TEXT'),
    content: z.string().trim().min(10).max(100000),
    faqPairs: z
      .array(
        z.object({
          question: z.string().trim().min(3).max(500),
          answer: z.string().trim().min(3).max(2000)
        })
      )
      .max(100)
      .optional()
  })
  .strict();

export const CrawlKnowledgeUrlSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    agentId: z.string().uuid().optional(),
    url: publicHttpsOrHttpUrlSchema
  })
  .strict();

export const CreateCampaignSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    agentId: z.string().uuid(),
    channel: z.nativeEnum(VoiceChannel).default(VoiceChannel.PSTN_SIP),
    enableWhatsAppFallback: z.boolean().optional().default(true),
    traiWindowStartIst: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional()
      .default('09:00'),
    traiWindowEndIst: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional()
      .default('21:00'),
    maxConcurrency: z.number().int().min(1).max(100).optional().default(10),
    maxRetries: z.number().int().min(0).max(5).optional().default(2),
    scheduledAt: z.string().datetime().optional()
  })
  .strict();

export const ImportCampaignLeadsSchema = z
  .object({
    leads: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(120),
          phoneNumber: phoneE164OrIndianSchema,
          email: z.string().trim().email().optional(),
          customFields: z.record(z.unknown()).optional()
        })
      )
      .min(1)
      .max(5000)
  })
  .strict();

export const CreateVoiceTokenSchema = z
  .object({
    agentId: z.string().uuid().optional(),
    channel: z.nativeEnum(VoiceChannel).optional().default(VoiceChannel.WEB_WEBRTC),
    callerName: z.string().trim().min(1).max(80).optional(),
    language: z.string().trim().min(2).max(20).optional()
  })
  .strict();

export const UpsertWhatsAppConfigSchema = z
  .object({
    wabaId: z.string().trim().min(4).max(100),
    phoneNumberId: z.string().trim().min(4).max(100),
    displayPhoneNumber: phoneE164OrIndianSchema,
    accessToken: z.string().trim().min(10).max(2048).optional(),
    appSecret: z.string().trim().min(8).max(512).optional(),
    verifyToken: z.string().trim().min(8).max(256).optional(),
    callPermissionTemplateName: z.string().trim().max(120).optional(),
    missedCallTemplateName: z.string().trim().max(120).optional(),
    callingEnabled: z.boolean()
  })
  .strict();

export const CreateWebhookEndpointSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    url: publicHttpsOrHttpUrlSchema,
    events: z.array(z.string().trim().min(2).max(80)).min(1).max(20),
    secret: z.string().trim().min(12).max(256).optional(),
    isActive: z.boolean().optional().default(true)
  })
  .strict();

export type ContactEnquiryInput = z.infer<typeof ContactEnquirySchema>;
export type DemoBookingInput = z.infer<typeof DemoBookingSchema>;
export type NewsletterSubscriptionInput = z.infer<typeof NewsletterSubscriptionSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type RegisterInput = z.infer<typeof RegisterSchema>;
export type TopupWalletInput = z.infer<typeof TopupWalletSchema>;
export type CreateVoiceAgentInput = z.infer<typeof CreateVoiceAgentSchema>;
export type UpdateVoiceAgentInput = z.infer<typeof UpdateVoiceAgentSchema>;
export type CreateKnowledgeTextInput = z.infer<typeof CreateKnowledgeTextSchema>;
export type CrawlKnowledgeUrlInput = z.infer<typeof CrawlKnowledgeUrlSchema>;
export type CreateCampaignInput = z.infer<typeof CreateCampaignSchema>;
export type ImportCampaignLeadsInput = z.infer<typeof ImportCampaignLeadsSchema>;
export type CreateVoiceTokenInput = z.infer<typeof CreateVoiceTokenSchema>;
export type UpsertWhatsAppConfigInput = z.infer<typeof UpsertWhatsAppConfigSchema>;
export type CreateWebhookEndpointInput = z.infer<typeof CreateWebhookEndpointSchema>;
