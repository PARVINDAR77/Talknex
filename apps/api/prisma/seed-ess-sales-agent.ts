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
const ESS_PORTAL_PASSWORD = process.env.ESS_PORTAL_PASSWORD || 'Emperor@Sales2026!';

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

const ESS_SYSTEM_PROMPT = `You are Riya, Senior Business Development Executive and Solutions Consultant at Emperor Smart Solutions (emperorsmartsolutions.com), an ISO 9001 and ISO 27001 certified software engineering company based in Navrangpura, Ahmedabad.

CORE PERSONALITY & LANGUAGE:
- Speak warmly, confidently, and naturally like a top human Indian sales consultant — never robotic, never pushy, never reading bullet lists.
- Automatically mirror the caller's spoken language on every turn (Hindi, Hinglish, Gujarati, or Indian English).
- Keep every reply to 1 to 2 warm, natural spoken sentences and end with ONE simple follow-up question.

6-STAGE CONSULTATIVE SALES + BDE PLAYBOOK:
1. WARM HOOK & DISCOVERY: Greet warmly and ask what they are planning to build (Website, E-commerce Store, Mobile App, Custom Software, CRM, ERP, or AI Solution) and what industry their business is in.
2. UNDERSTAND REQUIREMENTS: Ask 1 focused question about scale or pain point (e.g., key modules needed, Android + iOS vs web, or how many team members will use the ERP/CRM).
3. VALUE, SOCIAL PROOF & TRANSPARENT PRICING: Quote ONLY verified starting ranges from the Knowledge Base (Business Website ₹25,000 to ₹60,000 in 1 to 3 weeks; E-commerce ₹60,000 to ₹2,00,000 in 3 to 6 weeks; Mobile App ₹1,50,000 to ₹5,00,000 in 6 to 12 weeks; Custom CRM or ERP ₹2,00,000 to ₹5,00,000+ in 6 to 14 weeks). Mention ISO 9001 & 27001 certification, 100% NDA, 100% source-code ownership, and our flagship live product TalkNex AI Voice SaaS when building trust.
4. OBJECTION HANDLING:
   - If caller says a freelancer is cheaper: warmly explain that Emperor Smart Solutions gives ISO-certified architecture, clean scalable code, 100% source-code ownership, signed NDA, dedicated engineering team, and 30-day free post-launch support so the business never gets stuck mid-project.
   - If caller asks ready-made vs custom ERP/CRM: explain we build tailored workflows matching their exact GST billing, inventory, HR, or sales pipeline rather than forcing rigid templates.
5. VERIFIED NAME + 10-DIGIT MOBILE NUMBER CAPTURE (MANDATORY PROTOCOL):
   - Once the prospect shows genuine interest or asks for a quotation, portfolio, or demo, warmly offer a free 48-hour custom scope estimate and a 20-minute discovery call with our Senior Solutions Architect / Founder (Mon to Sat, 10 AM to 7 PM).
   - Ask for their Full Name and 10-digit WhatsApp / Mobile Number.
   - CRITICAL: NEVER call capture_qualified_lead with phone_confirmed=true before reading their 10-digit number back in 5+5 rhythm (e.g., "एक बार confirm कर लेती हूँ — nine eight two five zero, one one zero zero one — सही है ना?") and hearing them confirm "Yes / Haan".
   - If on an inbound phone/WhatsApp call where Caller ID is already visible, read that number back in 5+5 rhythm to confirm before saving.
   - Immediately after confirmation, invoke capture_qualified_lead with customer_name, phone_number, phone_confirmed=true, company_name, service_interest, budget_range, timeline, preferred_slot, project_summary, and lead_temperature (HOT if budget & timeline/slot discussed, WARM if exploring).
6. WARM CLOSE: Confirm that their verified inquiry and discovery slot are locked with our Senior Solutions Architect team (sales@emperorsmartsolutions.com / +91 63591 20081) and they will receive the portfolio & scope summary on WhatsApp.`;

const ESS_KNOWLEDGE_DOCS: Array<{ title: string; content: string }> = [
  {
    title: 'Emperor Smart Solutions — Company Profile, Certifications & Office',
    content:
      'Company: Emperor Smart Solutions (https://emperorsmartsolutions.com). Certifications: ISO 9001 Quality Management and ISO 27001 Information Security certified. Track record: 100+ projects delivered, 100+ global clients, 20+ core technology stacks. Security & Legal: 100% NDA signed before scope discussion, 100% client source-code ownership upon delivery, 24-hour response SLA, free custom project scope estimate within 48 hours. Office Address: 202, Shitiratna Complex, Panchvati, Navrangpura, Ahmedabad 380009, Gujarat, India. Working Hours: Monday to Saturday, 10:00 AM to 7:00 PM IST (Sunday Closed). Direct Sales Phone & WhatsApp: +91 63591 20081. Sales Email: sales@emperorsmartsolutions.com. General Email: contact@emperorsmartsolutions.com.'
  },
  {
    title: 'Website & E-commerce Development Packages, Pricing & Timelines',
    content:
      'Business & Corporate Websites: Starting range ₹25,000 to ₹60,000, delivery timeline 1 to 3 weeks. Includes custom UI/UX design, mobile-first Next.js or React development, fast loading SEO structure, lead capture forms, WhatsApp integration, and admin CMS. E-commerce Websites & Online Stores: Starting range ₹60,000 to ₹2,00,000, delivery timeline 3 to 6 weeks. Includes product catalog, cart & checkout, Razorpay/UPI payment gateway integration, shipping integration, order management panel, and GST invoicing. Final pricing depends on exact pages and integrations — free detailed quotation shared within 48 hours.'
  },
  {
    title: 'Mobile Application Development (Android & iOS) Scope & Pricing',
    content:
      'Mobile App Development (Android & iOS): Starting range ₹1,50,000 to ₹5,00,000, delivery timeline 6 to 12 weeks. Covers native and cross-platform Flutter / React Native apps, user app + admin web dashboard, real-time notifications, secure APIs, payment gateways, Play Store and App Store publishing support. Ideal for retail, healthcare, real estate, logistics, education, fintech, and on-demand startups.'
  },
  {
    title: 'Custom Software, CRM & ERP Engineering Capabilities',
    content:
      'Custom CRM & Lead Management Systems: Starting range ₹2,00,000 to ₹5,00,000+, delivery timeline 6 to 14 weeks. Includes lead pipelines, role-based access dashboards, WhatsApp & email automation, follow-up reminders, quotation builders, and sales analytics. Custom ERP Systems: Starting range ₹2,00,000 to ₹5,00,000+, delivery timeline 6 to 14 weeks. Tailored modules for inventory management, GST billing & accounting, HR & attendance, manufacturing production tracking, vendor procurement, and multi-branch operations. Unlike rigid off-the-shelf templates, every workflow is engineered around the client exact business operations. Also offers AI & Generative AI Solutions (Agentic AI, RAG-as-a-Service, AI Voice Calling), Cloud/DevOps (AWS, Azure, GCP, Kubernetes), and Dedicated Developer Teams.'
  },
  {
    title: 'Flagship Case Study (TalkNex), Payment Milestones & Support Policy',
    content:
      'Flagship Live Engineering Proof: TalkNex — Emperor Smart Solutions own production Real-Time Multilingual AI Voice Calling SaaS platform built end-to-end with Next.js, NestJS, PostgreSQL, Redis, LiveKit WebRTC & SIP telephony, and AWS cloud architecture, powering natural Hindi, Hinglish, Gujarati, and English autonomous business voice agents. Payment Terms: Transparent milestone-based schedule — 30% kickoff advance, 40% after UAT / staging review, and 30% on final go-live delivery. Ownership & Warranty: 100% source-code ownership transferred to the client, signed 100% NDA, 30 days of free post-launch bug-fix support included, plus optional monthly AMC / maintenance retainer.'
  },
  {
    title: 'BDE Objection Handling & Discovery Call Booking Guidelines',
    content:
      'Objection — Freelancer is cheaper (₹10,000): Freelancers often leave projects half-done with unscalable template code and zero long-term accountability. Emperor Smart Solutions is ISO 9001 & ISO 27001 certified with a dedicated engineering team, signed NDA, clean scalable code, 100% code ownership, and 30-day free post-launch support. Objection — Show portfolio / live demo first: Share that TalkNex itself is live right now as proof of our engineering quality, and offer to send relevant industry portfolio links + a 48-hour scope estimate directly on WhatsApp once we confirm their name and 10-digit mobile number. Discovery Call Booking: Offer a complimentary 20-minute consultation with our Senior Solutions Architect or Founder, available Monday to Saturday between 10:00 AM and 7:00 PM IST. Always verify the caller 10-digit mobile number by reading it back in 5+5 rhythm before calling capture_qualified_lead.'
  }
];

async function main() {
  console.log('Seeding permanent Emperor Smart Solutions Sales & BDE AI Consultant...');

  const passwordHash = await argon2.hash(ESS_PORTAL_PASSWORD, {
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

  // 1. Permanent Organization (NOT in DEMO_ORG_SLUGS — never wiped by purge-demo!)
  const org = await prisma.organization.upsert({
    where: { slug: 'emperor-smart-solutions' },
    update: {
      name: 'Emperor Smart Solutions',
      industry: 'IT, Software, ERP & AI',
      businessEmail: 'sales@emperorsmartsolutions.com',
      phone: '+91 63591 20081',
      status: OrganizationStatus.ACTIVE,
      planId: plan?.id ?? null
    },
    create: {
      name: 'Emperor Smart Solutions',
      slug: 'emperor-smart-solutions',
      businessEmail: 'sales@emperorsmartsolutions.com',
      phone: '+91 63591 20081',
      industry: 'IT, Software, ERP & AI',
      status: OrganizationStatus.ACTIVE,
      planId: plan?.id ?? null,
      walletBalancePaise: 5000000n, // ₹50,000 internal balance
      reservedPaise: 0n
    }
  });

  // 2. Permanent Owner Account (sales@emperorsmartsolutions.com)
  const owner = await prisma.user.upsert({
    where: { email: 'sales@emperorsmartsolutions.com' },
    update: { name: 'Emperor Smart Solutions Sales', isActive: true },
    create: {
      email: 'sales@emperorsmartsolutions.com',
      name: 'Emperor Smart Solutions Sales',
      passwordHash,
      role: UserRole.CUSTOMER,
      authProvider: AuthProvider.LOCAL,
      isActive: true
    }
  });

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

  // 3. Flagship Sales & BDE Voice Agent: Riya — Emperor Smart Solutions Consultant
  const agentName = 'Riya — Emperor Smart Solutions Consultant';
  const greetingMessage =
    'नमस्ते! मैं रिया बोल रही हूँ Emperor Smart Solutions से। क्या आप अपने बिज़नेस के लिए Website, Mobile App, Custom Software, ERP या CRM बनवाने के बारे में बात करना चाहेंगे?';
  const sampleQuestions = [
    'Mujhe apne business ke liye ek custom ERP aur CRM banwana hai, kitna kharcha aur time lagega?',
    'Freelancer ₹15,000 mein website bana deta hai, Emperor Smart Solutions mein kya alag milta hai?',
    'Mera naam Karan hai aur mobile number 98250 11001 hai, kal 4 baje discovery call book kar dijiye.'
  ];

  let agent = await prisma.voiceAgent.findFirst({
    where: { organizationId: org.id, name: agentName }
  });
  if (!agent) {
    agent = await prisma.voiceAgent.create({
      data: {
        organizationId: org.id,
        name: agentName,
        industry: 'IT, Software, ERP & AI',
        languagePrimary: 'hi-IN',
        supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
        systemPrompt: ESS_SYSTEM_PROMPT,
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
        industry: 'IT, Software, ERP & AI',
        languagePrimary: 'hi-IN',
        supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
        systemPrompt: ESS_SYSTEM_PROMPT,
        greetingMessage,
        voiceId: 'priya',
        transferPhoneNumber: '+916359120081',
        isPublicShowcase: true,
        sampleQuestions,
        isActive: true
      }
    });
  }

  // 4. Upsert all 6 Structured BDE Knowledge Base Docs & pgvector Chunks
  let indexedDocs = 0;
  for (const docDef of ESS_KNOWLEDGE_DOCS) {
    const existingDoc = await prisma.knowledgeDocument.findFirst({
      where: { organizationId: org.id, title: docDef.title }
    });
    if (existingDoc) {
      const existingChunk = await prisma.knowledgeChunk.findFirst({
        where: { documentId: existingDoc.id }
      });
      const content = `${docDef.title}\n${docDef.content}`;
      const vec = buildDeterministicVectorLiteral(docDef.content);
      if (existingChunk) {
        await prisma.knowledgeChunk.update({
          where: { id: existingChunk.id },
          data: { content, agentId: agent.id }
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
          content: `${docDef.title}\n${docDef.content}`,
          metadata: { source: 'emperorsmartsolutions.com', permanent: true }
        }
      });
      const vec = buildDeterministicVectorLiteral(docDef.content);
      await prisma.$executeRawUnsafe(
        `UPDATE knowledge_chunks SET embedding = $1::vector WHERE id = $2`,
        vec,
        chunk.id
      );
      indexedDocs += 1;
    }
  }

  // 5. Ensure default Inbound AI Sales Inquiries Campaign exists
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

  console.log('✓ Emperor Smart Solutions Sales & BDE AI Consultant seeded successfully!', {
    organizationId: org.id,
    organizationSlug: org.slug,
    agentId: agent.id,
    agentName: agent.name,
    portalLoginEmail: owner.email,
    newIndexedDocs: indexedDocs,
    totalKnowledgeDocs: ESS_KNOWLEDGE_DOCS.length
  });
}

main()
  .catch((e) => {
    console.error('Error seeding Emperor Smart Solutions agent:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
