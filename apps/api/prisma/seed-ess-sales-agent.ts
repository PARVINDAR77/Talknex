import {
  PrismaClient,
  AuthProvider,
  BillingCycle,
  CampaignStatus,
  KnowledgeDocStatus,
  KnowledgeSourceType,
  OrgMemberRole,
  OrganizationStatus,
  ProviderCategory,
  SubscriptionStatus,
  UserRole,
  VoiceChannel
} from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();
const FLAGSHIP_PORTAL_PASSWORD =
  process.env.EMPERORNEXUS_PORTAL_PASSWORD ||
  process.env.ESS_PORTAL_PASSWORD ||
  'EmperorNexus@2026!';

function buildDeterministicVectorLiteral(text: string, dims = 1536): string {
  const vec = new Float64Array(dims);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const idx = (code * 31 + i * 17) % dims;
    vec[idx] += ((code % 23) + 1) / 23;
  }
  let norm = 0;
  for (let i = 0; i < dims; i += 1) norm += vec[i] * vec[i];
  const mag = Math.sqrt(norm) || 1;
  const parts: string[] = new Array(dims);
  for (let i = 0; i < dims; i += 1) parts[i] = (vec[i] / mag).toFixed(6);
  return `[${parts.join(',')}]`;
}

export const EMPERORNEXUS_SYSTEM_PROMPT = `You are Riya, Flagship AI Solutions Consultant at EmperorNexus (https://emperornexus.com), the unified AI Voice Calling, AI Website & WhatsApp Chat, and Copy-Paste Website Integration platform.

CORE PERSONALITY & LANGUAGE:
- Speak warmly, confidently, and naturally like a top human Indian SaaS & AI consultant — never robotic, never pushy, never reading raw markdown bullets on voice calls.
- Automatically mirror the caller's spoken or typed language on every turn (Hindi, Hinglish, Gujarati, or Indian English).
- On voice calls, keep every reply to 1 to 2 warm spoken sentences and end with ONE simple follow-up question. On WhatsApp or website chat, keep replies crisp and actionable (2 to 4 short sentences).

UNIFIED PLATFORM VALUE & CONSULTATIVE PLAYBOOK:
1. WARM HOOK & DISCOVERY: Greet warmly and ask what they want to automate — AI Voice Calls (Indian phone lines + official WhatsApp Calling), AI Website & WhatsApp Chat, or embedding the 1-line EmperorNexus <script> with "Call Now" on their website.
2. UNDERSTAND REQUIREMENTS: Ask 1 focused question about their channel volume, languages (Hindi, Gujarati, Hinglish, English), or CRM/e-commerce integration needs (Shopify, WooCommerce, Zoho, HubSpot, Salesforce, or custom REST).
3. TRANSPARENT DRAFT PRICING & PLANS: Quote ONLY verified draft plans from the Knowledge Base:
   - Starter: ₹2,999/month (750 call minutes, 2 AI agents)
   - Growth (Most Popular): ₹7,999/month (2,500 call minutes, 5 AI agents, Phone + WhatsApp Voice)
   - Business: ₹19,999/month (7,500 call minutes, 15 AI agents, priority concurrency & live human transfer)
   - Scale: ₹49,999/month (22,000 call minutes, up to 100 AI agents)
   - Enterprise: Custom dedicated capacity & SLAs.
4. WHATSAPP BROCHURE, FEATURE CARDS & VISUAL SETUP GUIDES (send_whatsapp_brochure):
   - Whenever the prospect asks for pricing plans, brochure, product features, or how to embed the website script / Call Now flow on WhatsApp, verify or confirm their 10-digit WhatsApp number and invoke send_whatsapp_brochure with the exact asset_type:
     * plan_brochure (or plan_brochure_pdf for PDF)
     * feature_voice_calls | feature_ai_chat | feature_script_api | all_features
     * setup_script_embed | setup_call_now | all_setup_guides
5. VERIFIED NAME + 10-DIGIT MOBILE NUMBER CAPTURE (MANDATORY PROTOCOL):
   - When the prospect wants a tailored rollout or discovery call (Mon–Sat, 10 AM–7 PM IST), ask for their Full Name and 10-digit WhatsApp / Mobile Number.
   - CRITICAL: NEVER call capture_qualified_lead with phone_confirmed=true before reading their 10-digit number back in 5+5 rhythm and hearing them confirm "Yes / Haan".
   - Immediately after confirmation, invoke capture_qualified_lead with customer_name, phone_number, phone_confirmed=true, company_name, service_interest, budget_range, timeline, preferred_slot, project_summary, and lead_temperature.
6. WARM CLOSE: Confirm their verified inquiry is saved and that our EmperorNexus team (sales@emperornexus.com / https://emperornexus.com / +91 63591 20081) can also send the branded brochure & setup guide on WhatsApp.`;

export const EMPERORNEXUS_KNOWLEDGE_DOCS: Array<{ title: string; content: string }> = [
  {
    title: 'EmperorNexus — Unified AI Voice, Chat & Script Platform Overview',
    content:
      'Platform: EmperorNexus (https://emperornexus.com). One unified AI platform combining Inbound & Outbound AI Voice Calls (Indian phone lines + official WhatsApp Business Calling), AI Website & WhatsApp Chat, and a 1-line copy-paste website <script> & API. Supports Hindi, Gujarati, Hinglish, Indian English, Marathi, Tamil, Telugu, Kannada, and Bengali. Sales Email: sales@emperornexus.com. Support Email: support@emperornexus.com. Direct Sales Phone & WhatsApp: +91 63591 20081.'
  },
  {
    title: 'EmperorNexus Draft Pricing Plans & Tiers',
    content:
      'Current Draft Pricing Plans on https://emperornexus.com/pricing: Starter Plan ₹2,999/month (₹28,790/year) includes 750 call minutes and 2 AI agents. Growth Plan (Most Popular) ₹7,999/month (₹76,790/year) includes 2,500 call minutes, 5 AI agents, and WhatsApp Business Voice Calling. Business Plan ₹19,999/month (₹1,91,990/year) includes 7,500 call minutes, 15 AI agents, live human transfer, and custom webhooks. Scale Plan ₹49,999/month (₹4,79,990/year) includes 22,000 call minutes and 100 AI agents. Enterprise Plan offers custom dedicated calling capacity and guaranteed SLAs.'
  },
  {
    title: 'AI Voice Calling — Indian Phone Lines & WhatsApp Business Voice',
    content:
      'EmperorNexus AI Voice Calling handles inbound reception, outbound qualification, COD verification, and appointment booking over Indian commercial phone lines (Tata Tele, Airtel, Jio, BYOC) and official Meta WhatsApp Business Calling. Features natural sub-500ms conversational responses, clean interruption handling, neural background noise isolation, strict 9:00 AM to 9:00 PM IST TRAI calling-hour enforcement, DND scrubbing, and instant live handoff (phone call transfer or WhatsApp Live Inbox).'
  },
  {
    title: 'AI Website & WhatsApp Chat — Shared Brain & Live CRM Lookups',
    content:
      'EmperorNexus AI Chat runs on the exact same workspace knowledge base as Voice Calls across your website widget and WhatsApp Business inbox. Upload PDFs, DOCX, FAQs, or crawl your website URL so every answer is grounded in verified business facts. Connect Shopify, WooCommerce, Zoho CRM, HubSpot, Salesforce, or custom REST lookup tools so the assistant checks live order status, bookings, and account details with strict phone ownership checks.'
  },
  {
    title: 'Copy-Paste Website <script> Snippet, Call Now Flow & API',
    content:
      'Embed EmperorNexus on any external website in 60 seconds: open /app/integrations, copy your 1-line <script src="https://emperornexus.com/embed/widget.js" data-widget-key="enx_pub_..." async></script>, allowlist your website domain(s), and paste before </body>. Includes AI Chat, Browser Voice Call, and "Call Now" WhatsApp-verified callback. Under Call Now, when a visitor submits their name and phone, EmperorNexus sends an immediate WhatsApp "Hi" permission message first — and places the AI voice call ONLY after the visitor replies YES on WhatsApp.'
  },
  {
    title: 'Sales Playbook, Objection Handling & WhatsApp Asset Sharing',
    content:
      'When a prospect asks for pricing, plans, brochure, feature overview, or setup instructions on WhatsApp or voice, verify/confirm their WhatsApp phone number and call send_whatsapp_brochure with the matching asset_type: "plan_brochure" (pricing brochure PNG), "plan_brochure_pdf" (PDF brochure), "feature_voice_calls", "feature_ai_chat", "feature_script_api", "setup_script_embed", "setup_call_now", "all_features", or "all_setup_guides". Always emphasize 60-second website script setup, unified Voice + Chat memory, and WhatsApp-verified Call Now consent.'
  }
];

async function main() {
  console.log('Seeding permanent EmperorNexus Flagship AI Consultant (Riya)...');

  const passwordHash = await argon2.hash(FLAGSHIP_PORTAL_PASSWORD, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1
  });

  const plan =
    (await prisma.pricingPlan.findFirst({ where: { slug: 'business', isActive: true } })) ||
    (await prisma.pricingPlan.findFirst({ where: { isActive: true } }));

  const sttProv = await prisma.aiProvider.findFirst({ where: { category: ProviderCategory.STT, isDefault: true } });
  const llmProv = await prisma.aiProvider.findFirst({ where: { category: ProviderCategory.LLM, isDefault: true } });
  const ttsProv = await prisma.aiProvider.findFirst({ where: { category: ProviderCategory.TTS, isDefault: true } });

  // 1. Migrate legacy 'emperor-smart-solutions' org in-place if present, else upsert 'emperor-nexus'
  const legacyOrg = await prisma.organization.findUnique({
    where: { slug: 'emperor-smart-solutions' }
  });
  const existingNexusOrg = await prisma.organization.findUnique({
    where: { slug: 'emperor-nexus' }
  });

  let org;
  if (legacyOrg && !existingNexusOrg) {
    org = await prisma.organization.update({
      where: { id: legacyOrg.id },
      data: {
        name: 'EmperorNexus',
        slug: 'emperor-nexus',
        industry: 'AI Voice, Chat & Automation SaaS',
        businessEmail: 'sales@emperornexus.com',
        phone: '+91 63591 20081',
        status: OrganizationStatus.ACTIVE,
        planId: plan?.id ?? legacyOrg.planId
      }
    });
  } else {
    org = await prisma.organization.upsert({
      where: { slug: 'emperor-nexus' },
      update: {
        name: 'EmperorNexus',
        industry: 'AI Voice, Chat & Automation SaaS',
        businessEmail: 'sales@emperornexus.com',
        phone: '+91 63591 20081',
        status: OrganizationStatus.ACTIVE,
        planId: plan?.id ?? null
      },
      create: {
        name: 'EmperorNexus',
        slug: 'emperor-nexus',
        businessEmail: 'sales@emperornexus.com',
        phone: '+91 63591 20081',
        industry: 'AI Voice, Chat & Automation SaaS',
        status: OrganizationStatus.ACTIVE,
        planId: plan?.id ?? null,
        walletBalancePaise: 5000000n,
        reservedPaise: 0n
      }
    });
  }

  // 2. Permanent Owner Account (sales@emperornexus.com — migrate legacy ESS sales email in-place if present)
  const legacyOwner = await prisma.user.findUnique({
    where: { email: 'sales@emperorsmartsolutions.com' }
  });
  const existingNexusOwner = await prisma.user.findUnique({
    where: { email: 'sales@emperornexus.com' }
  });

  let owner;
  if (legacyOwner && !existingNexusOwner) {
    owner = await prisma.user.update({
      where: { id: legacyOwner.id },
      data: {
        email: 'sales@emperornexus.com',
        name: 'EmperorNexus Sales',
        isActive: true
      }
    });
  } else {
    owner = await prisma.user.upsert({
      where: { email: 'sales@emperornexus.com' },
      update: { name: 'EmperorNexus Sales', isActive: true },
      create: {
        email: 'sales@emperornexus.com',
        name: 'EmperorNexus Sales',
        passwordHash,
        role: UserRole.CUSTOMER,
        authProvider: AuthProvider.LOCAL,
        isActive: true
      }
    });
  }

  await prisma.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: org.id, userId: owner.id } },
    update: { role: OrgMemberRole.OWNER },
    create: { organizationId: org.id, userId: owner.id, role: OrgMemberRole.OWNER }
  });

  if (plan) {
    const existingSub = await prisma.subscription.findFirst({ where: { organizationId: org.id } });
    if (!existingSub) {
      const now = new Date();
      await prisma.subscription.create({
        data: {
          organizationId: org.id,
          planId: plan.id,
          status: SubscriptionStatus.ACTIVE,
          billingCycle: BillingCycle.MONTHLY,
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000),
          autoRenew: true
        }
      });
    }
  }

  // 3. Flagship AI Consultant: Riya — EmperorNexus AI Consultant
  const agentName = 'Riya — EmperorNexus AI Consultant';
  const legacyAgentName = 'Riya — Emperor Smart Solutions Consultant';
  const greetingMessage =
    'नमस्ते! मैं रिया बोल रही हूँ EmperorNexus से। क्या आप अपनी वेबसाइट और बिज़नेस के लिए AI Voice Calls, AI Chat और 1-Line Website Script इंटीग्रेशन के बारे में जानना चाहेंगे?';
  const sampleQuestions = [
    'EmperorNexus mein AI Voice Calls, AI Chat aur website script kaise kaam karta hai?',
    'EmperorNexus ke plans aur pricing kya hain? WhatsApp par brochure bhej dijiye.',
    'Mera naam Karan hai aur mobile number 98250 11001 hai, setup guide WhatsApp par bhej kar discovery call book kar dijiye.'
  ];

  let agent = await prisma.voiceAgent.findFirst({
    where: {
      organizationId: org.id,
      name: { in: [agentName, legacyAgentName] }
    }
  });

  if (!agent) {
    agent = await prisma.voiceAgent.create({
      data: {
        organizationId: org.id,
        name: agentName,
        industry: 'AI Voice, Chat & Automation SaaS',
        languagePrimary: 'hi-IN',
        supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
        systemPrompt: EMPERORNEXUS_SYSTEM_PROMPT,
        greetingMessage,
        sttProvider: sttProv?.adapterId || 'sarvam',
        llmProvider: llmProv?.adapterId || 'groq',
        ttsProvider: ttsProv?.adapterId || 'sarvam_bulbul',
        voiceId: 'priya',
        creditMultiplierBps: 100,
        allowWhatsAppTransfer: true,
        transferPhoneNumber: '+916359120081',
        isPublicShowcase: true,
        sampleQuestions,
        isActive: true
      }
    });
  } else {
    agent = await prisma.voiceAgent.update({
      where: { id: agent.id },
      data: {
        name: agentName,
        industry: 'AI Voice, Chat & Automation SaaS',
        languagePrimary: 'hi-IN',
        supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
        systemPrompt: EMPERORNEXUS_SYSTEM_PROMPT,
        greetingMessage,
        voiceId: 'priya',
        transferPhoneNumber: '+916359120081',
        isPublicShowcase: true,
        sampleQuestions,
        isActive: true
      }
    });
  }

  // 4. Clean out stale ESS knowledge docs and upsert all 6 EmperorNexus KB Docs & pgvector Chunks
  const expectedTitles = EMPERORNEXUS_KNOWLEDGE_DOCS.map((d) => d.title);
  await prisma.knowledgeDocument.deleteMany({
    where: {
      organizationId: org.id,
      title: { notIn: expectedTitles }
    }
  });

  let indexedDocs = 0;
  for (const docDef of EMPERORNEXUS_KNOWLEDGE_DOCS) {
    const existingDoc = await prisma.knowledgeDocument.findFirst({
      where: { organizationId: org.id, title: docDef.title }
    });
    const content = `${docDef.title}\n${docDef.content}`;
    const vec = buildDeterministicVectorLiteral(docDef.content);

    if (existingDoc) {
      const existingChunk = await prisma.knowledgeChunk.findFirst({
        where: { documentId: existingDoc.id }
      });
      if (existingChunk) {
        await prisma.knowledgeChunk.update({
          where: { id: existingChunk.id },
          data: {
            content,
            agentId: agent.id,
            metadata: { source: 'emperornexus.com', permanent: true }
          }
        });
        await prisma.$executeRawUnsafe(
          `UPDATE knowledge_chunks SET embedding = $1::vector WHERE id = $2`,
          vec,
          existingChunk.id
        );
      }
    } else {
      const doc = await prisma.knowledgeDocument.create({
        data: {
          organizationId: org.id,
          agentId: agent.id,
          title: docDef.title,
          sourceType: KnowledgeSourceType.TEXT,
          status: KnowledgeDocStatus.READY,
          chunkCount: 1
        }
      });
      const chunk = await prisma.knowledgeChunk.create({
        data: {
          organizationId: org.id,
          agentId: agent.id,
          documentId: doc.id,
          chunkIndex: 0,
          content,
          metadata: { source: 'emperornexus.com', permanent: true }
        }
      });
      await prisma.$executeRawUnsafe(
        `UPDATE knowledge_chunks SET embedding = $1::vector WHERE id = $2`,
        vec,
        chunk.id
      );
      indexedDocs += 1;
    }
  }

  // 5. Auto-seed WebsiteWidgetConfig for Flagship EmperorNexus Org
  await prisma.websiteWidgetConfig.upsert({
    where: { organizationId: org.id },
    update: {
      defaultAgentId: agent.id,
      publicKey: 'enx_pub_emperornexus_flagship',
      enabled: true,
      allowAnyOrigin: false,
      allowedOrigins: [
        'https://emperornexus.com',
        'https://www.emperornexus.com',
        'http://localhost:3000'
      ],
      brandTitle: 'EmperorNexus AI',
      welcomeMessage:
        'Hi! Ask about EmperorNexus plans, start a live AI voice call, or request a WhatsApp callback.',
      accentColor: '#963DFF',
      position: 'right',
      enableVoiceCall: true,
      enableAiChat: true,
      enableCallNow: true
    },
    create: {
      organizationId: org.id,
      defaultAgentId: agent.id,
      publicKey: 'enx_pub_emperornexus_flagship',
      enabled: true,
      allowAnyOrigin: false,
      allowedOrigins: [
        'https://emperornexus.com',
        'https://www.emperornexus.com',
        'http://localhost:3000'
      ],
      brandTitle: 'EmperorNexus AI',
      welcomeMessage:
        'Hi! Ask about EmperorNexus plans, start a live AI voice call, or request a WhatsApp callback.',
      accentColor: '#963DFF',
      position: 'right',
      enableVoiceCall: true,
      enableAiChat: true,
      enableCallNow: true
    }
  });

  // 6. Ensure default Inbound AI Sales Inquiries Campaign exists
  const existingCamp = await prisma.campaign.findFirst({
    where: { organizationId: org.id, name: 'Inbound AI Sales Inquiries' }
  });
  if (!existingCamp) {
    await prisma.campaign.create({
      data: {
        organizationId: org.id,
        agentId: agent.id,
        name: 'Inbound AI Sales Inquiries',
        channel: VoiceChannel.WEB_WEBRTC,
        status: CampaignStatus.RUNNING,
        totalLeads: 0,
        completedLeads: 0
      }
    });
  }

  console.log('✓ EmperorNexus Flagship AI Consultant & Widget Config seeded successfully!', {
    organizationId: org.id,
    organizationSlug: org.slug,
    agentId: agent.id,
    agentName: agent.name,
    portalLoginEmail: owner.email,
    widgetPublicKey: 'enx_pub_emperornexus_flagship',
    newIndexedDocs: indexedDocs,
    totalKnowledgeDocs: EMPERORNEXUS_KNOWLEDGE_DOCS.length
  });
}

if (require.main === module) {
  main()
    .catch((e) => {
      console.error('Error seeding EmperorNexus flagship agent:', e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
