import {
  PrismaClient,
  ContentStatus,
  MenuLocation,
  IntegrationStatus,
  LeadStatus,
  BookingStatus,
  UserRole,
  AdminRoleType,
  AuthProvider,
  OrganizationStatus,
  OrgMemberRole,
  ProviderCategory,
  ProviderHealthStatus,
  TelephonyProviderType,
  SubscriptionStatus,
  BillingCycle,
  TransactionType,
  TransactionStatus,
  LedgerEntryType,
  KnowledgeSourceType,
  KnowledgeDocStatus,
  VoiceChannel,
  CampaignStatus,
  CampaignLeadStatus,
  CallStatus,
  LeadTemperature
} from '@prisma/client';
import * as argon2 from 'argon2';
import { IntegrationCategory } from '@talknex/shared';
import { seedCmsPages } from './seed-cms-pages';

const prisma = new PrismaClient();

function buildDeterministicSandboxVectorLiteral(text: string, dims = 1536): string {
  const vec = new Float64Array(dims);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const idx = (code * 31 + i * 17) % dims;
    vec[idx] += ((code % 23) + 1) / 23;
  }
  let norm = 0;
  for (let i = 0; i < dims; i += 1) {
    norm += vec[i] * vec[i];
  }
  const mag = Math.sqrt(norm) || 1;
  const parts: string[] = new Array(dims);
  for (let i = 0; i < dims; i += 1) {
    parts[i] = (vec[i] / mag).toFixed(6);
  }
  return `[${parts.join(',')}]`;
}

async function main() {
  console.log('Seeding EmperorNexus production database...');

  const websiteSettingData = {
    brandName: 'EmperorNexus',
    companyName: 'EmperorNexus',
    tagline: 'Unified AI Voice Calls, AI Chat & 1-Line Website Automation Platform.',
    supportEmail: 'support@emperornexus.com',
    salesEmail: 'sales@emperornexus.com',
    contactPhone: '+91 63591 20081',
    address: 'EmperorNexus, Ahmedabad & Mumbai, India',
    socialLinks: {
      twitter: 'https://twitter.com/emperornexus',
      linkedin: 'https://linkedin.com/company/emperornexus',
      youtube: 'https://youtube.com/@emperornexus',
      instagram: 'https://instagram.com/emperornexus'
    }
  };

  // 1. Website Settings (idempotent update overwrites legacy TalkNex / ESS rows)
  await prisma.websiteSetting.upsert({
    where: { id: 'default-settings' },
    update: websiteSettingData,
    create: {
      id: 'default-settings',
      ...websiteSettingData
    }
  });

  // 1b. Dynamic CMS Website Pages & Sections
  await seedCmsPages(prisma);

  // 2. Navigation Items
  const navItems = [
    { label: 'Product', href: '/product', menuLocation: MenuLocation.HEADER, orderIndex: 1 },
    { label: 'Use Cases', href: '/use-cases', menuLocation: MenuLocation.HEADER, orderIndex: 2 },
    { label: 'Pricing', href: '/pricing', menuLocation: MenuLocation.HEADER, orderIndex: 3 },
    { label: 'Resources', href: '/resources', menuLocation: MenuLocation.HEADER, orderIndex: 4 },
    { label: 'Company', href: '/about', menuLocation: MenuLocation.HEADER, orderIndex: 5 },

    { label: 'AI Voice Agents', href: '/product/ai-voice-agents', menuLocation: MenuLocation.FOOTER_PRODUCT, orderIndex: 1 },
    { label: 'Outbound Calling', href: '/product/outbound-calling', menuLocation: MenuLocation.FOOTER_PRODUCT, orderIndex: 2 },
    { label: 'Inbound Calling', href: '/product/inbound-calling', menuLocation: MenuLocation.FOOTER_PRODUCT, orderIndex: 3 },
    { label: 'Lead Qualification', href: '/product/lead-qualification', menuLocation: MenuLocation.FOOTER_PRODUCT, orderIndex: 4 },
    { label: 'Appointment Booking', href: '/product/appointment-booking', menuLocation: MenuLocation.FOOTER_PRODUCT, orderIndex: 5 },
    { label: 'Analytics & Reports', href: '/product/analytics', menuLocation: MenuLocation.FOOTER_PRODUCT, orderIndex: 6 },
    { label: 'Integrations', href: '/product/integrations', menuLocation: MenuLocation.FOOTER_PRODUCT, orderIndex: 7 },

    { label: 'Real Estate', href: '/use-cases/real-estate', menuLocation: MenuLocation.FOOTER_USE_CASES, orderIndex: 1 },
    { label: 'Healthcare', href: '/use-cases/healthcare', menuLocation: MenuLocation.FOOTER_USE_CASES, orderIndex: 2 },
    { label: 'Education', href: '/use-cases/education', menuLocation: MenuLocation.FOOTER_USE_CASES, orderIndex: 3 },
    { label: 'E-commerce', href: '/use-cases/ecommerce', menuLocation: MenuLocation.FOOTER_USE_CASES, orderIndex: 4 },
    { label: 'Manufacturing', href: '/use-cases/manufacturing', menuLocation: MenuLocation.FOOTER_USE_CASES, orderIndex: 5 },
    { label: 'Automotive', href: '/use-cases/automotive', menuLocation: MenuLocation.FOOTER_USE_CASES, orderIndex: 6 },

    { label: 'Blog & Articles', href: '/blog', menuLocation: MenuLocation.FOOTER_RESOURCES, orderIndex: 1 },
    { label: 'How It Works', href: '/how-it-works', menuLocation: MenuLocation.FOOTER_RESOURCES, orderIndex: 2 },
    { label: 'Guides & Manuals', href: '/guides', menuLocation: MenuLocation.FOOTER_RESOURCES, orderIndex: 3 },
    { label: 'Compare Plans', href: '/pricing/compare', menuLocation: MenuLocation.FOOTER_RESOURCES, orderIndex: 4 },
    { label: 'Frequently Asked Questions', href: '/#faq', menuLocation: MenuLocation.FOOTER_RESOURCES, orderIndex: 5 },

    { label: 'About EmperorNexus', href: '/about', menuLocation: MenuLocation.FOOTER_COMPANY, orderIndex: 1 },
    { label: 'Contact Us', href: '/contact', menuLocation: MenuLocation.FOOTER_COMPANY, orderIndex: 2 },
    { label: 'Book a Demonstration', href: '/book-demo', menuLocation: MenuLocation.FOOTER_COMPANY, orderIndex: 3 },
    { label: 'Careers', href: '/careers', menuLocation: MenuLocation.FOOTER_COMPANY, orderIndex: 4 },
    { label: 'Partners & Agencies', href: '/partners', menuLocation: MenuLocation.FOOTER_COMPANY, orderIndex: 5 },
    { label: 'Privacy Policy', href: '/privacy-policy', menuLocation: MenuLocation.FOOTER_COMPANY, orderIndex: 6 },
    { label: 'Terms of Service', href: '/terms-of-service', menuLocation: MenuLocation.FOOTER_COMPANY, orderIndex: 7 },
    { label: 'Compliance & Regulations', href: '/compliance', menuLocation: MenuLocation.FOOTER_COMPANY, orderIndex: 8 }
  ];

  for (const item of navItems) {
    const existing = await prisma.navigationItem.findFirst({
      where: { href: item.href, menuLocation: item.menuLocation }
    });
    if (existing) {
      await prisma.navigationItem.update({
        where: { id: existing.id },
        data: { label: item.label, orderIndex: item.orderIndex, isActive: true }
      });
    } else {
      await prisma.navigationItem.create({ data: item });
    }
  }

  // 3. Pricing Plans (Starter ₹2,999 | Growth ₹7,999 | Business ₹19,999 | Scale ₹49,999 | Enterprise Custom)
  const plans = [
    {
      slug: 'starter',
      name: 'Starter',
      tagline: 'Ideal for growing teams launching automated voice outreach.',
      monthlyPriceInr: 2999,
      yearlyPriceInr: 28790,
      callMinutesIncluded: 750,
      voiceAgentsLimit: 2,
      isPopular: false,
      ctaText: 'Get Started',
      ctaHref: '/register?plan=starter',
      displayOrder: 1
    },
    {
      slug: 'growth',
      name: 'Growth',
      tagline: 'Most popular plan for scaling PSTN & WhatsApp voice operations.',
      monthlyPriceInr: 7999,
      yearlyPriceInr: 76790,
      callMinutesIncluded: 2500,
      voiceAgentsLimit: 5,
      isPopular: true,
      ctaText: 'Start Free Trial',
      ctaHref: '/register?plan=growth',
      displayOrder: 2
    },
    {
      slug: 'business',
      name: 'Business',
      tagline: 'Priority concurrency, human handoff, and custom CRM webhooks.',
      monthlyPriceInr: 19999,
      yearlyPriceInr: 191990,
      callMinutesIncluded: 7500,
      voiceAgentsLimit: 15,
      isPopular: false,
      ctaText: 'Get Started',
      ctaHref: '/register?plan=business',
      displayOrder: 3
    },
    {
      slug: 'scale',
      name: 'Scale',
      tagline: 'High-volume multi-workspace outreach with dedicated SIP capacity.',
      monthlyPriceInr: 49999,
      yearlyPriceInr: 479990,
      callMinutesIncluded: 22000,
      voiceAgentsLimit: 100,
      isPopular: false,
      ctaText: 'Scale Now',
      ctaHref: '/register?plan=scale',
      displayOrder: 4
    },
    {
      slug: 'enterprise',
      name: 'Enterprise',
      tagline: 'Dedicated SIP trunk pools, custom voices, and guaranteed SLAs.',
      monthlyPriceInr: 0,
      yearlyPriceInr: 0,
      callMinutesIncluded: 0,
      voiceAgentsLimit: 0,
      isPopular: false,
      ctaText: 'Talk to Sales',
      ctaHref: '/contact?subject=Enterprise+Inquiry',
      displayOrder: 5
    }
  ];

  for (const plan of plans) {
    await prisma.pricingPlan.upsert({
      where: { slug: plan.slug },
      update: plan,
      create: plan
    });
  }

  // 4. Pricing Features & Matrix
  const features = [
    { category: 'Calling & Capacity', name: 'Included Call Minutes', orderIndex: 1 },
    { category: 'Calling & Capacity', name: 'Active AI Voice Agents', orderIndex: 2 },
    { category: 'Calling & Capacity', name: 'Concurrent Calls', orderIndex: 3 },
    { category: 'Languages & Voice', name: 'Indian Languages (Hindi, Gujarati, etc.)', orderIndex: 4 },
    { category: 'Languages & Voice', name: 'Human-like Voice Synthesizer', orderIndex: 5 },
    { category: 'Features', name: 'Outbound & Inbound SIP Calling', orderIndex: 6 },
    { category: 'Features', name: 'WhatsApp Business Voice Calling', orderIndex: 7 },
    { category: 'Features', name: 'Knowledge Base Training (PDF, URL, FAQ)', orderIndex: 8 },
    { category: 'Features', name: 'Lead Qualification & CRM Push', orderIndex: 9 },
    { category: 'Features', name: 'Automated Calendar Appointment Booking', orderIndex: 10 },
    { category: 'Features', name: 'Call Recording & Bilingual Transcription', orderIndex: 11 },
    { category: 'Support & Infrastructure', name: 'Live Human Call Transfer', orderIndex: 12 },
    { category: 'Support & Infrastructure', name: 'Custom Webhooks & Team Roles', orderIndex: 13 },
    { category: 'Support & Infrastructure', name: 'Dedicated Account Manager & SLA', orderIndex: 14 }
  ];

  for (const feat of features) {
    const existing = await prisma.pricingFeature.findFirst({ where: { name: feat.name } });
    if (!existing) {
      await prisma.pricingFeature.create({ data: feat });
    }
  }

  const starterPlan = await prisma.pricingPlan.findUnique({ where: { slug: 'starter' } });
  const growthPlan = await prisma.pricingPlan.findUnique({ where: { slug: 'growth' } });
  const businessPlan = await prisma.pricingPlan.findUnique({ where: { slug: 'business' } });
  const scalePlan = await prisma.pricingPlan.findUnique({ where: { slug: 'scale' } });
  const enterprisePlan = await prisma.pricingPlan.findUnique({ where: { slug: 'enterprise' } });
  const allFeatures = await prisma.pricingFeature.findMany();

  if (starterPlan && growthPlan && businessPlan && scalePlan && enterprisePlan) {
    for (const feat of allFeatures) {
      // Starter
      let starterIncluded = false;
      let starterVal: string | null = null;
      if (feat.name === 'Included Call Minutes') { starterIncluded = true; starterVal = '750 mins/mo'; }
      else if (feat.name === 'Active AI Voice Agents') { starterIncluded = true; starterVal = '2 Agents'; }
      else if (feat.name === 'Concurrent Calls') { starterIncluded = true; starterVal = '5 Concurrent'; }
      else if (feat.name === 'Indian Languages (Hindi, Gujarati, etc.)') { starterIncluded = true; starterVal = 'Hindi & English'; }
      else if (feat.name === 'Human-like Voice Synthesizer') { starterIncluded = true; starterVal = 'Standard Voices'; }
      else if (feat.name === 'Outbound & Inbound SIP Calling') { starterIncluded = true; }
      else if (feat.name === 'Knowledge Base Training (PDF, URL, FAQ)') { starterIncluded = true; starterVal = 'FAQ & Text'; }
      else if (feat.name === 'Call Recording & Bilingual Transcription') { starterIncluded = true; }

      await prisma.planFeatureAssignment.upsert({
        where: { planId_featureId: { planId: starterPlan.id, featureId: feat.id } },
        update: { isIncluded: starterIncluded, valueText: starterVal },
        create: { planId: starterPlan.id, featureId: feat.id, isIncluded: starterIncluded, valueText: starterVal }
      });

      // Growth
      let growthIncluded = true;
      let growthVal: string | null = null;
      if (feat.name === 'Included Call Minutes') growthVal = '2,500 mins/mo';
      else if (feat.name === 'Active AI Voice Agents') growthVal = '5 Agents';
      else if (feat.name === 'Concurrent Calls') growthVal = '20 Concurrent';
      else if (feat.name === 'Indian Languages (Hindi, Gujarati, etc.)') growthVal = 'Hindi, Gujarati, English + 5 more';
      else if (feat.name === 'Dedicated Account Manager & SLA') growthIncluded = false;
      else if (feat.name === 'Custom Webhooks & Team Roles') growthIncluded = false;

      await prisma.planFeatureAssignment.upsert({
        where: { planId_featureId: { planId: growthPlan.id, featureId: feat.id } },
        update: { isIncluded: growthIncluded, valueText: growthVal },
        create: { planId: growthPlan.id, featureId: feat.id, isIncluded: growthIncluded, valueText: growthVal }
      });

      // Business
      let bizIncluded = true;
      let bizVal: string | null = null;
      if (feat.name === 'Included Call Minutes') bizVal = '7,500 mins/mo';
      else if (feat.name === 'Active AI Voice Agents') bizVal = '15 Agents';
      else if (feat.name === 'Concurrent Calls') bizVal = '50 Concurrent';
      else if (feat.name === 'Indian Languages (Hindi, Gujarati, etc.)') bizVal = 'All 12+ Indian Languages';
      else if (feat.name === 'Dedicated Account Manager & SLA') bizVal = 'Priority Support';

      await prisma.planFeatureAssignment.upsert({
        where: { planId_featureId: { planId: businessPlan.id, featureId: feat.id } },
        update: { isIncluded: bizIncluded, valueText: bizVal },
        create: { planId: businessPlan.id, featureId: feat.id, isIncluded: bizIncluded, valueText: bizVal }
      });

      // Scale
      let scaleVal: string | null = null;
      if (feat.name === 'Included Call Minutes') scaleVal = '22,000 mins/mo';
      else if (feat.name === 'Active AI Voice Agents') scaleVal = 'Unlimited Agents';
      else if (feat.name === 'Concurrent Calls') scaleVal = '150 Concurrent';
      else if (feat.name === 'Indian Languages (Hindi, Gujarati, etc.)') scaleVal = 'All 12+ Indian Languages';
      else if (feat.name === 'Dedicated Account Manager & SLA') scaleVal = '24/7 Priority SLA';

      await prisma.planFeatureAssignment.upsert({
        where: { planId_featureId: { planId: scalePlan.id, featureId: feat.id } },
        update: { isIncluded: true, valueText: scaleVal },
        create: { planId: scalePlan.id, featureId: feat.id, isIncluded: true, valueText: scaleVal }
      });

      // Enterprise
      await prisma.planFeatureAssignment.upsert({
        where: { planId_featureId: { planId: enterprisePlan.id, featureId: feat.id } },
        update: { isIncluded: true, valueText: 'Unlimited / Custom' },
        create: { planId: enterprisePlan.id, featureId: feat.id, isIncluded: true, valueText: 'Unlimited / Custom' }
      });
    }
  }

  // 5. Industry Use Cases
  const useCases = [
    {
      slug: 'real-estate',
      title: 'Real Estate Lead Qualification & Site Visits',
      industry: 'Real Estate',
      summary: 'Qualify buyer leads, share project amenities, verify budgets, and automatically schedule physical site visits with sales agents.',
      problemStatement: 'Real estate developers and brokers receive high volumes of portal inquiries daily, and leads quickly go cold when manual callbacks are delayed.',
      solutionOverview: 'EmperorNexus triggers automated calls moments after enquiry submission, answers queries about 2 BHK / 3 BHK configurations, checks budget, and locks calendar slots for site tours.',
      sampleDialogue: [
        { speaker: 'Customer', time: '00:00:06', text: 'क्या आप प्रोजेक्ट के बारे में जानकारी दे सकते हैं?', language: 'Hindi' },
        { speaker: 'AI Agent', time: '00:00:10', text: 'ज़रूर! हमारे पास 2 BHK और 3 BHK के अपार्टमेंट्स उपलब्ध हैं। क्या आप अपना बजट बताना चाहेंगे?', language: 'Hindi' },
        { speaker: 'Customer', time: '00:00:18', text: 'मेरा बजट लगभग 75 लाख के आसपास है।', language: 'Hindi' },
        { speaker: 'AI Agent', time: '00:00:23', text: 'बहुत बढ़िया! 75 लाख के बजट में हमारे पास प्रीमियम टावर में शानदार विकल्प उपलब्ध हैं। क्या हम कल दोपहर 3 बजे साइट विज़िट बुक करें?', language: 'Hindi' }
      ],
      benefits: [
        'Immediate automated callback on incoming portal enquiries',
        'Filters out unqualified leads and captures verified budgets automatically',
        'Direct synchronization into CRM (HubSpot, Salesforce, Zoho)',
        'Bilingual communication in Hindi, Gujarati and English'
      ],
      orderIndex: 1
    },
    {
      slug: 'healthcare',
      title: 'Healthcare Patient Appointments & Care Follow-ups',
      industry: 'Healthcare',
      summary: 'Handle clinic bookings, outpatient reminders, post-consultation check-ins, and diagnostic lab scheduling with compassionate voice AI.',
      problemStatement: 'Hospitals and specialty clinics face frequent appointment no-shows and overburdened front-desk reception staff during peak OPD hours.',
      solutionOverview: 'EmperorNexus automates patient booking confirmations, pre-procedure instructions, and empathetic follow-ups around the clock in regional languages.',
      sampleDialogue: [
        { speaker: 'Customer', time: '00:00:04', text: 'I need to check if Dr. Sharma is available tomorrow morning.', language: 'English' },
        { speaker: 'AI Agent', time: '00:00:08', text: 'Dr. Sharma has openings tomorrow at 10:30 AM and 11:45 AM. Which time suits you better?', language: 'English' }
      ],
      benefits: [
        'Automated appointment reminders and one-call rescheduling',
        'Zero waiting time for patients calling clinic desk',
        'Strict patient privacy and consent protocols',
        'Direct calendar locking with clinic management software'
      ],
      orderIndex: 2
    },
    {
      slug: 'education',
      title: 'Education Admissions & Student Counseling',
      industry: 'Education',
      summary: 'Counsel prospective applicants, explain syllabus & fee structures, verify entrance eligibility, and book admissions counselor calls.',
      problemStatement: 'EdTech platforms and universities lose high-intent admission applicants during seasonal peaks due to insufficient counseling bandwidth.',
      solutionOverview: 'EmperorNexus conducts natural, informative admissions guidance calls, explains scholarship options, and routes verified applicants to university counselors.',
      sampleDialogue: [
        { speaker: 'Customer', time: '00:00:05', text: 'Can you tell me about the eligibility criteria for the Data Science diploma?', language: 'English' },
        { speaker: 'AI Agent', time: '00:00:10', text: 'Certainly! The Data Science diploma requires a Bachelor’s degree with mathematics or statistics. Would you like me to email you the complete curriculum?', language: 'English' }
      ],
      benefits: [
        'Scales instantly during high-volume admissions intake cycles',
        'Answers frequently asked questions about syllabus and placement records',
        'Personalized follow-ups based on student interests',
        'Higher conversion rate from inquiry to enrolled application'
      ],
      orderIndex: 3
    },
    {
      slug: 'ecommerce',
      title: 'E-commerce COD Verification & Order Logistics',
      industry: 'E-commerce & Retail',
      summary: 'Automate Cash-On-Delivery (COD) address confirmations, deliver dispatch updates, and reduce Return-to-Origin (RTO) expenses.',
      problemStatement: 'E-commerce merchants in India face high Return-to-Origin (RTO) rates on COD orders, costing substantial reverse-logistics freight.',
      solutionOverview: 'EmperorNexus calls COD buyers immediately post-checkout to confirm shipping address and delivery readiness, drastically slashing fake or accidental orders.',
      sampleDialogue: [
        { speaker: 'AI Agent', time: '00:00:03', text: 'नमस्ते! मैं ShopKart से बोल रहा हूँ। क्या आपने ₹1,899 का लेदर जैकेट ऑर्डर किया है?', language: 'Hindi' },
        { speaker: 'Customer', time: '00:00:08', text: 'हाँ, मैंने किया है। कब तक डिलीवरी होगी?', language: 'Hindi' },
        { speaker: 'AI Agent', time: '00:00:12', text: 'आपका ऑर्डर शुक्रवार तक पहुँच जाएगा। कृपया डिलीवरी के समय सही राशि तैयार रखें। धन्यवाद!', language: 'Hindi' }
      ],
      benefits: [
        'Verifies Cash-on-Delivery buyer intent before dispatch',
        'Confirms customer presence and delivery pin codes',
        'Triggers automated SMS / WhatsApp confirmation links',
        'Instant Shopify and WooCommerce integration'
      ],
      orderIndex: 4
    },
    {
      slug: 'automotive',
      title: 'Automotive Test Drive Leads & Service Reminders',
      industry: 'Automotive',
      summary: 'Engage car and EV buyers, book showroom test drives, and coordinate recurring periodic service appointments.',
      problemStatement: 'Automotive dealerships lose prospective buyers when website test-drive requests are not contacted within minutes.',
      solutionOverview: 'EmperorNexus calls interested car buyers right after digital ad submission, answers basic vehicle spec queries, and books test drive appointments at the nearest dealer.',
      sampleDialogue: [
        { speaker: 'AI Agent', time: '00:00:04', text: 'Hello! Thank you for your interest in the new electric SUV. Would you prefer a test drive at your residence or at our Andheri showroom?', language: 'English' },
        { speaker: 'Customer', time: '00:00:11', text: 'At my residence on Saturday morning, please.', language: 'English' }
      ],
      benefits: [
        'Higher test-drive completion rates',
        'Automated 6-month vehicle maintenance reminders',
        'Syncs with Dealer Management Systems (DMS)',
        'Local language options for regional dealer hubs'
      ],
      orderIndex: 5
    },
    {
      slug: 'manufacturing',
      title: 'Manufacturing Dealer Inquiries & Supply Updates',
      industry: 'Manufacturing',
      summary: 'Handle B2B dealer inquiries, dispatch status notifications, and supplier order confirmations reliably.',
      problemStatement: 'Manufacturers spend excessive manual staff hours answering routine dealer inventory and dispatch queries.',
      solutionOverview: 'EmperorNexus provides automated, 24/7 status updates and dispatch timelines to authorized distributors.',
      sampleDialogue: [
        { speaker: 'Customer', time: '00:00:05', text: 'हमारे पिछले हफ्ते के 500 यूनिट्स का डिस्पैच कब होगा?', language: 'Hindi' },
        { speaker: 'AI Agent', time: '00:00:10', text: 'आपकी कंसाइनमेंट कल शाम पुणे वेयरहाउस से रवाना हो चुकी है और कल दोपहर तक आपके डिपो पहुंचेगी।', language: 'Hindi' }
      ],
      benefits: [
        '24/7 dealer inquiry resolution without extra staff',
        'Reduces shipment disputes and follow-up overhead',
        'Secure distributor verification via registered mobile number',
        'Real-time ERP webhook connectivity'
      ],
      orderIndex: 6
    },
    {
      slug: 'hospitality',
      title: 'Hospitality Reservations & Guest Concierge',
      industry: 'Hospitality',
      summary: 'Automate table and room reservations, guest concierge inquiries, and post-stay feedback collection.',
      problemStatement: 'Hotels and fine-dining restaurants lose reservations when front desks are busy managing on-premise guests.',
      solutionOverview: 'EmperorNexus answers every reservation call instantly, captures party size, dietary requests, and confirms bookings with zero wait time.',
      sampleDialogue: [
        { speaker: 'Customer', time: '00:00:04', text: 'Can I book a table for 4 tonight around 8:30 PM?', language: 'English' },
        { speaker: 'AI Agent', time: '00:00:09', text: 'We have a table available at 8:30 PM in our outdoor patio or main dining hall. Which do you prefer?', language: 'English' }
      ],
      benefits: [
        'Zero dropped reservation phone calls during peak rush',
        'Collects guest dietary preferences in advance',
        'Immediate SMS / WhatsApp confirmation delivery',
        'Integrates with table management software'
      ],
      orderIndex: 7
    }
  ];

  for (const uc of useCases) {
    await prisma.useCase.upsert({
      where: { slug: uc.slug },
      update: uc,
      create: uc
    });
  }

  // 6. Integrations
  const integrations = [
    {
      slug: 'hubspot',
      name: 'HubSpot CRM',
      category: IntegrationCategory.CRM,
      description: 'Automatically log calls, update lead status, and sync conversational transcripts directly to HubSpot contacts and deals.',
      status: IntegrationStatus.AVAILABLE,
      capabilities: ['Two-way Contact Sync', 'Automated Call Logging', 'Transcript & Recording Attachment', 'Deal Stage Automation'],
      connectionGuide: 'Connect via OAuth with your HubSpot account in one click. Map custom fields and configure trigger webhooks.',
      orderIndex: 1
    },
    {
      slug: 'salesforce',
      name: 'Salesforce Sales Cloud',
      category: IntegrationCategory.CRM,
      description: 'Enterprise-grade integration with Salesforce leads, contacts, and custom objects with full field mapping.',
      status: IntegrationStatus.AVAILABLE,
      capabilities: ['Lead Creation', 'Task & Activity Logging', 'Custom Object Mapping', 'Role Hierarchy Permissions'],
      connectionGuide: 'Authorize your Salesforce organization using Connected App credentials. Set up field routing rules.',
      orderIndex: 2
    },
    {
      slug: 'zoho-crm',
      name: 'Zoho CRM',
      category: IntegrationCategory.CRM,
      description: 'Native connection with Zoho CRM for seamless lead intake, notes attachment, and sales pipeline updates across India.',
      status: IntegrationStatus.AVAILABLE,
      capabilities: ['Instant Lead Capture', 'Module Field Mapping', 'Call Status Webhooks', 'Blueprint Automation'],
      connectionGuide: 'Authenticate with Zoho credentials and select target modules for contact and deal synchronization.',
      orderIndex: 3
    },
    {
      slug: 'google-calendar',
      name: 'Google Calendar',
      category: IntegrationCategory.CALENDAR,
      description: 'Allow your AI voice agent to query real-time availability and schedule meetings directly into Google Calendars.',
      status: IntegrationStatus.AVAILABLE,
      capabilities: ['Real-time Conflict Checking', 'Instant Invite Dispatch', 'Timezone Conversion', 'Google Meet Link Generation'],
      connectionGuide: 'Sign in with your Google Workspace account and set availability windows.',
      orderIndex: 4
    },
    {
      slug: 'calendly',
      name: 'Calendly',
      category: IntegrationCategory.CALENDAR,
      description: 'Leverage your existing Calendly event types to let AI agents lock meetings without double-booking.',
      status: IntegrationStatus.AVAILABLE,
      capabilities: ['Event Type Routing', 'Availability Checking', 'Invitee Question Answering', 'Rescheduling Automation'],
      connectionGuide: 'Paste your Calendly token and select your default event type.',
      orderIndex: 5
    },
    {
      slug: 'whatsapp-business',
      name: 'WhatsApp Business Calling & Messaging',
      category: IntegrationCategory.MESSAGING,
      description: 'Handle free inbound WhatsApp voice calls, trigger missed-call WhatsApp callbacks, and dispatch brochures right after a call.',
      status: IntegrationStatus.AVAILABLE,
      capabilities: ['WhatsApp Voice Calling', 'Template Messaging', 'Document & Location Dispatch', 'Opt-in Verification'],
      connectionGuide: 'Configure your Meta WhatsApp Cloud credentials and verify your approved notification templates.',
      orderIndex: 6
    },
    {
      slug: 'meta-lead-ads',
      name: 'Meta Lead Ads (Facebook & Instagram)',
      category: IntegrationCategory.ADS,
      description: 'Trigger immediate automated voice calls within 15 seconds of a user submitting an Instagram or Facebook lead ad form.',
      status: IntegrationStatus.AVAILABLE,
      capabilities: ['Instant Lead Webhook', 'Sub-30-Second Call Trigger', 'UTM & Campaign Attribute Tracking', 'Form Field Mapping'],
      connectionGuide: 'Connect your Facebook Page and select the active lead generation forms to monitor.',
      orderIndex: 7
    },
    {
      slug: 'shopify',
      name: 'Shopify',
      category: IntegrationCategory.ECOMMERCE,
      description: 'Automate COD order confirmation calls, shipping address validation, and customer support queries for Shopify merchants.',
      status: IntegrationStatus.AVAILABLE,
      capabilities: ['Order Status Querying', 'COD Confirmation Calls', 'Address Validation', 'Tag & Fulfillment Triggering'],
      connectionGuide: 'Install the EmperorNexus Shopify private app and enable automated webhook event listeners.',
      orderIndex: 8
    },
    {
      slug: 'webhooks',
      name: 'Custom Webhooks',
      category: IntegrationCategory.WEBHOOKS,
      description: 'Send signed real-time call summaries to your custom backend, Zapier, or Make.com whenever calls conclude.',
      status: IntegrationStatus.AVAILABLE,
      capabilities: ['Signed Payloads', 'Automatic Retries', 'Full Transcript & Score Delivery', 'Configurable Event Triggers'],
      connectionGuide: 'Enter your HTTPS endpoint URL and select the call events you wish to receive.',
      orderIndex: 9
    }
  ];

  for (const integ of integrations) {
    await prisma.integration.upsert({
      where: { slug: integ.slug },
      update: integ,
      create: integ
    });
  }

  // 7. FAQs (delete legacy TalkNex/ESS FAQ rows and upsert EmperorNexus FAQs)
  await prisma.faq.deleteMany({
    where: {
      OR: [
        { question: { contains: 'TalkNex' } },
        { answer: { contains: 'Emperor Smart Solutions' } },
        { answer: { contains: 'TalkNex' } }
      ]
    }
  });

  const faqs = [
    {
      question: 'What is EmperorNexus?',
      answer: 'EmperorNexus is a unified AI Voice Calling, AI Chat, and Website Integration platform that enables businesses to deploy human-like conversational agents across Indian phone lines, WhatsApp Business, and any external website with one script.',
      category: 'General',
      isFeatured: true,
      orderIndex: 1
    },
    {
      question: 'Does it support Indian languages like Hindi and Gujarati?',
      answer: 'Yes! EmperorNexus is engineered from the ground up for India, supporting Hindi, Gujarati, Indian English, Marathi, Tamil, Telugu, Kannada, Bengali, and natural Hinglish code-mixing.',
      category: 'General',
      isFeatured: true,
      orderIndex: 2
    },
    {
      question: 'Can I use my existing phone number or WhatsApp Business number?',
      answer: 'Yes. EmperorNexus supports direct Indian SIP trunks (Tata Tele, Airtel, Jio), Bring-Your-Own-Carrier (BYOC), and official Meta WhatsApp Business Voice Calling.',
      category: 'Technical',
      isFeatured: true,
      orderIndex: 3
    },
    {
      question: 'How is it different from a call center or IVR?',
      answer: 'Traditional IVRs force callers through rigid keypad trees. EmperorNexus conducts dynamic, natural two-way conversations, handles interruptions smoothly, and qualifies leads automatically.',
      category: 'General',
      isFeatured: true,
      orderIndex: 4
    },
    {
      question: 'Is it compliant with TRAI and Indian regulations?',
      answer: 'Yes. EmperorNexus enforces DND scrubbing, approved 140-series commercial calling prefixes, opt-out tracking, and strict 9:00 AM to 9:00 PM IST calling windows.',
      category: 'Compliance',
      isFeatured: true,
      orderIndex: 5
    },
    {
      question: 'How does EmperorNexus integrate with our existing CRM and website?',
      answer: 'EmperorNexus connects directly to Zoho CRM, Salesforce, HubSpot, Google Calendar, and custom endpoints — plus provides a 1-line copy-paste website script for instant AI Voice, AI Chat, and WhatsApp-verified Call Now callbacks.',
      category: 'Technical',
      isFeatured: false,
      orderIndex: 6
    },
    {
      question: 'What happens if a caller asks to speak with a human representative?',
      answer: 'EmperorNexus supports instant live handoff—phone calls transfer directly to your sales team mobile or desk number, and WhatsApp calls ring your team inside the EmperorNexus Live Inbox.',
      category: 'Technical',
      isFeatured: false,
      orderIndex: 7
    }
  ];

  for (const faq of faqs) {
    const existing = await prisma.faq.findFirst({ where: { question: faq.question } });
    if (existing) {
      await prisma.faq.update({ where: { id: existing.id }, data: faq });
    } else {
      await prisma.faq.create({ data: faq });
    }
  }

  // 8. Blog Categories, Author & Posts
  const author = await prisma.author.upsert({
    where: { slug: 'emperor-ai-research' },
    update: {
      name: 'EmperorNexus AI Research',
      title: 'Voice Engineering & Conversational AI Team',
      bio: 'Pioneering speech synthesis, regional language understanding, and unified voice and chat automation for modern businesses.'
    },
    create: {
      slug: 'emperor-ai-research',
      name: 'EmperorNexus AI Research',
      title: 'Voice Engineering & Conversational AI Team',
      bio: 'Pioneering speech synthesis, regional language understanding, and unified voice and chat automation for modern businesses.'
    }
  });

  const catTech = await prisma.blogCategory.upsert({
    where: { slug: 'technology' },
    update: {},
    create: { slug: 'technology', name: 'Technology & AI', description: 'Deep dives into voice AI and regional speech recognition.' }
  });

  const catBusiness = await prisma.blogCategory.upsert({
    where: { slug: 'business-growth' },
    update: {},
    create: { slug: 'business-growth', name: 'Business Growth', description: 'Strategies for scaling sales outreach and customer conversions.' }
  });

  const catCompliance = await prisma.blogCategory.upsert({
    where: { slug: 'compliance' },
    update: {},
    create: { slug: 'compliance', name: 'Compliance & Regulations', description: 'TRAI regulations, consumer consent, and ethical calling standards.' }
  });

  const blogPosts = [
    {
      slug: 'what-are-ai-voice-agents-and-how-do-they-work',
      title: 'What Are AI Voice Agents and How Do They Work?',
      excerpt: 'Explore how modern AI voice agents combine real-time speech understanding, knowledge retrieval, and expressive voices for sub-500ms calls.',
      content: `## The Evolution of Automated Business Conversations\n\nModern AI Voice Agents replace rigid keypad menus with natural, two-way speech across phone lines, WhatsApp Business Calling, and website chat.\n\n### Full-Duplex Interruption Handling\n\nIf a customer speaks mid-sentence, EmperorNexus listens immediately and adapts its answer without forcing them to wait.`,
      readingTimeMinutes: 6,
      authorId: author.id,
      categoryId: catTech.id,
      publishedAt: new Date('2026-11-10T09:00:00Z')
    },
    {
      slug: '10-real-business-use-cases-for-ai-voice-calling-in-india',
      title: '10 Real Business Use Cases for AI Voice Calling in India',
      excerpt: 'Discover practical, high-ROI applications of autonomous voice calling across real estate, healthcare, education, retail, and financial services.',
      content: `## Transforming High-Touch Industries Across India\n\nIn India, voice is the primary channel of commerce. Automated follow-ups within 30 seconds of a lead enquiry dramatically raise site visit and appointment conversion rates.`,
      readingTimeMinutes: 8,
      authorId: author.id,
      categoryId: catBusiness.id,
      publishedAt: new Date('2026-11-05T09:00:00Z')
    },
    {
      slug: 'ai-calling-in-india-compliance-trai-rules-and-best-practices',
      title: 'AI Calling in India: Compliance, TRAI Rules and Best Practices',
      excerpt: 'A comprehensive operational guide to navigating TRAI regulations, DND scrubbing, DLT registration, and lawful voice automation in India.',
      content: `## Operating Lawfully in Indian Telecommunications\n\nEmperorNexus enforces DND scrubbing, 140-series headers, consent logs, and strict 9:00 AM to 9:00 PM IST calling windows out of the box.`,
      readingTimeMinutes: 7,
      authorId: author.id,
      categoryId: catCompliance.id,
      publishedAt: new Date('2026-10-28T09:00:00Z')
    }
  ];

  for (const post of blogPosts) {
    await prisma.blogPost.upsert({
      where: { slug: post.slug },
      update: post,
      create: post
    });
  }

  await prisma.websitePage.upsert({
    where: { slug: 'home' },
    update: {
      title: 'EmperorNexus — Unified AI Voice Calls, AI Chat & Website Automation',
      metaTitle: 'EmperorNexus — AI Voice Calling, AI Chat & Website Script Platform',
      metaDescription: 'Turn any website and business line into an autonomous AI Voice Call, AI Chat, and WhatsApp-verified Call Now platform.'
    },
    create: {
      slug: 'home',
      title: 'EmperorNexus — Unified AI Voice Calls, AI Chat & Website Automation',
      metaTitle: 'EmperorNexus — AI Voice Calling, AI Chat & Website Script Platform',
      metaDescription: 'Turn any website and business line into an autonomous AI Voice Call, AI Chat, and WhatsApp-verified Call Now platform.',
      status: ContentStatus.PUBLISHED
    }
  });

  // 9. Argon2id Users (Super Admin + Demo Client)
  const isProd = process.env.NODE_ENV === 'production';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || (isProd ? '' : 'TalkNexAdmin#2026!');
  const clientPassword = process.env.SEED_CLIENT_PASSWORD || (isProd ? '' : 'TalkNexClient#2026!');
  if (!adminPassword || !clientPassword) {
    throw new Error(
      'SEED_ADMIN_PASSWORD and SEED_CLIENT_PASSWORD must be explicitly set when NODE_ENV=production'
    );
  }
  const adminHash = await argon2.hash(adminPassword, { type: argon2.argon2id });
  const clientHash = await argon2.hash(clientPassword, { type: argon2.argon2id });

  const superAdmin = await prisma.user.upsert({
    where: { email: 'admin@talknex.com' },
    update: {
      name: 'Parvindar Singh (Super Admin)',
      role: UserRole.SUPER_ADMIN,
      adminRole: AdminRoleType.SUPER_ADMIN,
      isActive: true
    },
    create: {
      email: 'admin@talknex.com',
      name: 'Parvindar Singh (Super Admin)',
      passwordHash: adminHash,
      role: UserRole.SUPER_ADMIN,
      adminRole: AdminRoleType.SUPER_ADMIN,
      authProvider: AuthProvider.LOCAL,
      isActive: true
    }
  });

  const clientUser = await prisma.user.upsert({
    where: { email: 'client@talknex.com' },
    update: {
      name: 'Aarav Mehta',
      role: UserRole.CUSTOMER,
      isActive: true
    },
    create: {
      email: 'client@talknex.com',
      name: 'Aarav Mehta',
      passwordHash: clientHash,
      role: UserRole.CUSTOMER,
      authProvider: AuthProvider.LOCAL,
      isActive: true
    }
  });

  // 10. Demo Organization, Membership, Subscription & Double-Entry Wallet Credit (₹5,000.00 = 500000n paise)
  const demoOrg = await prisma.organization.upsert({
    where: { slug: 'emperor-demo-realty' },
    update: {},
    create: {
      name: 'Emperor Demo Realty',
      slug: 'emperor-demo-realty',
      businessEmail: 'client@talknex.com',
      phone: '+919876543210',
      industry: 'Real Estate',
      status: OrganizationStatus.ACTIVE,
      planId: growthPlan?.id ?? null,
      walletBalancePaise: 500000n,
      reservedPaise: 0n
    }
  });

  await prisma.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: demoOrg.id, userId: clientUser.id } },
    update: { role: OrgMemberRole.OWNER },
    create: {
      organizationId: demoOrg.id,
      userId: clientUser.id,
      role: OrgMemberRole.OWNER
    }
  });

  await prisma.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: demoOrg.id, userId: superAdmin.id } },
    update: { role: OrgMemberRole.ADMIN },
    create: {
      organizationId: demoOrg.id,
      userId: superAdmin.id,
      role: OrgMemberRole.ADMIN
    }
  });

  if (growthPlan) {
    const existingSub = await prisma.subscription.findFirst({ where: { organizationId: demoOrg.id } });
    if (!existingSub) {
      const now = new Date();
      const end = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      await prisma.subscription.create({
        data: {
          organizationId: demoOrg.id,
          planId: growthPlan.id,
          status: SubscriptionStatus.ACTIVE,
          billingCycle: BillingCycle.MONTHLY,
          currentPeriodStart: now,
          currentPeriodEnd: end,
          autoRenew: true
        }
      });
    }
  }

  const seedTx = await prisma.transaction.upsert({
    where: { referenceId: 'SEED_WALLET_CREDIT_001' },
    update: {},
    create: {
      organizationId: demoOrg.id,
      referenceId: 'SEED_WALLET_CREDIT_001',
      amountPaise: 500000n,
      type: TransactionType.WALLET_TOPUP,
      status: TransactionStatus.SUCCESS,
      paymentMethod: 'SANDBOX_SEED',
      description: 'Initial workspace wallet credit (₹5,000.00)'
    }
  });

  const seedJournalId = `seed-journal-${demoOrg.id}`;
  const orgAccount = `ORG_WALLET:${demoOrg.id}`;
  await prisma.walletLedgerEntry.upsert({
    where: { idempotencyKey_accountCode: { idempotencyKey: 'seed-initial-credit-v1', accountCode: orgAccount } },
    update: {},
    create: {
      organizationId: demoOrg.id,
      journalGroupId: seedJournalId,
      accountCode: orgAccount,
      idempotencyKey: 'seed-initial-credit-v1',
      entryType: LedgerEntryType.TOPUP_CREDIT,
      deltaPaise: 500000n,
      balanceAfterPaise: 500000n,
      transactionId: seedTx.id,
      multiplierBps: 100,
      description: 'Initial workspace wallet credit (₹5,000.00)'
    }
  });
  await prisma.walletLedgerEntry.upsert({
    where: { idempotencyKey_accountCode: { idempotencyKey: 'seed-initial-credit-v1', accountCode: 'GATEWAY_CLEARING' } },
    update: {},
    create: {
      organizationId: demoOrg.id,
      journalGroupId: seedJournalId,
      accountCode: 'GATEWAY_CLEARING',
      idempotencyKey: 'seed-initial-credit-v1',
      entryType: LedgerEntryType.TOPUP_CREDIT,
      deltaPaise: -500000n,
      balanceAfterPaise: 0n,
      transactionId: seedTx.id,
      multiplierBps: 100,
      description: 'Counter-entry for initial workspace wallet credit'
    }
  });

  // 11. Default AI Providers (STT / LLM / TTS)
  const aiProviders = [
    {
      adapterId: 'sarvam',
      name: 'Sarvam Saaras STT',
      category: ProviderCategory.STT,
      endpointUrl: 'https://api.sarvam.ai/speech-to-text',
      apiKeyMasked: 'env:SARVAM_API_KEY',
      supportedModels: ['saaras:v2', 'saarika:v2'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN', 'te-IN'],
      status: ProviderHealthStatus.HEALTHY,
      priority: 1,
      latencyMs: 135,
      estimatedCostPerUnit: 0.45
    },
    {
      adapterId: 'deepgram',
      name: 'Deepgram Nova-3 STT',
      category: ProviderCategory.STT,
      endpointUrl: 'wss://api.deepgram.com/v1/listen',
      apiKeyMasked: 'env:DEEPGRAM_API_KEY',
      supportedModels: ['nova-3', 'nova-2-general'],
      supportedLanguages: ['en-IN', 'hi-IN', 'en-US'],
      status: ProviderHealthStatus.HEALTHY,
      priority: 2,
      latencyMs: 120,
      estimatedCostPerUnit: 0.50
    },
    {
      adapterId: 'groq_whisper',
      name: 'Groq Whisper Large v3 Turbo',
      category: ProviderCategory.STT,
      endpointUrl: 'https://api.groq.com/openai/v1/audio/transcriptions',
      apiKeyMasked: 'env:GROQ_API_KEY',
      supportedModels: ['whisper-large-v3-turbo'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN'],
      status: ProviderHealthStatus.HEALTHY,
      priority: 3,
      latencyMs: 165,
      estimatedCostPerUnit: 0.35
    },
    {
      adapterId: 'groq',
      name: 'Groq Llama 3.3 70B',
      category: ProviderCategory.LLM,
      endpointUrl: 'https://api.groq.com/openai/v1/chat/completions',
      apiKeyMasked: 'env:GROQ_API_KEY',
      supportedModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN'],
      status: ProviderHealthStatus.HEALTHY,
      priority: 1,
      latencyMs: 140,
      estimatedCostPerUnit: 0.08
    },
    {
      adapterId: 'gemini_flash',
      name: 'Google Gemini 2.5 Flash',
      category: ProviderCategory.LLM,
      endpointUrl: 'https://generativelanguage.googleapis.com',
      apiKeyMasked: 'env:GEMINI_API_KEY',
      supportedModels: ['gemini-2.5-flash'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN'],
      status: ProviderHealthStatus.HEALTHY,
      priority: 2,
      latencyMs: 160,
      estimatedCostPerUnit: 0.10
    },
    {
      adapterId: 'openai_gpt4o_mini',
      name: 'OpenAI GPT-4o Mini',
      category: ProviderCategory.LLM,
      endpointUrl: 'https://api.openai.com/v1/chat/completions',
      apiKeyMasked: 'env:OPENAI_API_KEY',
      supportedModels: ['gpt-4o-mini'],
      supportedLanguages: ['en-IN', 'hi-IN', 'en-US'],
      status: ProviderHealthStatus.HEALTHY,
      priority: 3,
      latencyMs: 190,
      estimatedCostPerUnit: 0.14
    },
    {
      adapterId: 'azure_neural',
      name: 'Azure AI Speech Neural TTS',
      category: ProviderCategory.TTS,
      endpointUrl: 'https://centralindia.tts.speech.microsoft.com',
      apiKeyMasked: 'env:AZURE_SPEECH_KEY',
      supportedModels: ['hi-IN-SwaraNeural', 'gu-IN-DhwaniNeural', 'en-IN-NeerjaNeural'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN'],
      status: ProviderHealthStatus.HEALTHY,
      priority: 1,
      latencyMs: 110,
      estimatedCostPerUnit: 0.40
    },
    {
      adapterId: 'sarvam_bulbul',
      name: 'Sarvam Bulbul Flash TTS',
      category: ProviderCategory.TTS,
      endpointUrl: 'https://api.sarvam.ai/text-to-speech',
      apiKeyMasked: 'env:SARVAM_API_KEY',
      supportedModels: ['bulbul:v2'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN', 'te-IN'],
      status: ProviderHealthStatus.HEALTHY,
      priority: 2,
      latencyMs: 125,
      estimatedCostPerUnit: 0.72
    },
    {
      adapterId: 'cartesia',
      name: 'Cartesia Sonic TTS',
      category: ProviderCategory.TTS,
      endpointUrl: 'https://api.cartesia.ai/tts/bytes',
      apiKeyMasked: 'env:CARTESIA_API_KEY',
      supportedModels: ['sonic-2'],
      supportedLanguages: ['en-IN', 'hi-IN', 'en-US'],
      status: ProviderHealthStatus.HEALTHY,
      priority: 3,
      latencyMs: 90,
      estimatedCostPerUnit: 1.30
    },
    {
      adapterId: 'elevenlabs',
      name: 'ElevenLabs Flash v2.5 / v2',
      category: ProviderCategory.TTS,
      endpointUrl: 'https://api.elevenlabs.io/v1/text-to-speech',
      apiKeyMasked: 'env:ELEVENLABS_API_KEY',
      supportedModels: ['eleven_flash_v2_5', 'eleven_multilingual_v2'],
      supportedLanguages: ['en-IN', 'hi-IN', 'en-US'],
      status: ProviderHealthStatus.HEALTHY,
      priority: 4,
      latencyMs: 150,
      estimatedCostPerUnit: 1.70
    }
  ];

  for (const prov of aiProviders) {
    await prisma.aiProvider.upsert({
      where: { adapterId: prov.adapterId },
      update: prov,
      create: prov
    });
  }

  // 12. Default Tata Tele 30-Ch SIP Trunk Pool
  const existingPool = await prisma.sipTrunkPool.findFirst({
    where: { name: 'Tata Tele 30-Ch Mumbai' }
  });
  if (!existingPool) {
    await prisma.sipTrunkPool.create({
      data: {
        name: 'Tata Tele 30-Ch Mumbai',
        providerType: TelephonyProviderType.TATATELE,
        sipHost: 'sip.tatatelebusiness.com',
        sipPort: 5060,
        callerIdPrefix: '140',
        phoneNumbers: ['+911408800100', '+912248900100'],
        maxChannels: 30,
        priority: 1,
        isActive: true
      }
    });
  }

  // 13. Sample VoiceAgent, KnowledgeDocument, Campaign & Qualified Lead
  let sampleAgent = await prisma.voiceAgent.findFirst({
    where: { organizationId: demoOrg.id, name: 'Aarohi — Real Estate Qualifier' }
  });

  if (!sampleAgent) {
    sampleAgent = await prisma.voiceAgent.create({
      data: {
        organizationId: demoOrg.id,
        name: 'Aarohi — Real Estate Qualifier',
        industry: 'Real Estate',
        languagePrimary: 'hi-IN',
        supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
        systemPrompt:
          'You are Aarohi, a polite and concise property advisor for Emperor Demo Realty in Mumbai. Greet callers warmly in Hindi or English matching their language, qualify 2 BHK or 3 BHK interest, budget, timeline, and offer to schedule a site visit.',
        greetingMessage:
          'नमस्ते! मैं आरोही बोल रही हूँ Emperor Demo Realty से। क्या आप हमारे नए रेजिडेंशियल प्रोजेक्ट के बारे में जानकारी लेना चाहेंगे?',
        sttProvider: 'sarvam',
        llmProvider: 'gemini_flash',
        ttsProvider: 'azure_neural',
        voiceId: 'hi-IN-SwaraNeural',
        creditMultiplierBps: 100,
        allowWhatsAppTransfer: true,
        transferPhoneNumber: '+919876543210',
        isActive: true
      }
    });
  }

  let sampleDoc = await prisma.knowledgeDocument.findFirst({
    where: { organizationId: demoOrg.id, title: 'Emperor Skyline Residences — Project Brochure' }
  });

  if (!sampleDoc) {
    sampleDoc = await prisma.knowledgeDocument.create({
      data: {
        organizationId: demoOrg.id,
        agentId: sampleAgent.id,
        title: 'Emperor Skyline Residences — Project Brochure',
        sourceType: KnowledgeSourceType.TEXT,
        status: KnowledgeDocStatus.READY,
        chunkCount: 3
      }
    });

    const sampleChunks = [
      'Emperor Skyline Residences in Powai, Mumbai offers spacious 2 BHK (840 sq ft, starting ₹1.45 Cr) and 3 BHK (1,180 sq ft, starting ₹2.10 Cr) luxury apartments with lake view.',
      'Site visits are available daily between 10:00 AM and 7:00 PM IST. Zero floor-rise charges on bookings confirmed this month, plus flexible 20:80 payment plan.',
      'Amenities include rooftop infinity pool, 24x7 biometric security, EV charging bays, clubhouse, and 5-minute connectivity to JVLR and Metro Line 6.'
    ];

    for (let i = 0; i < sampleChunks.length; i += 1) {
      const content = sampleChunks[i];
      const chunk = await prisma.knowledgeChunk.create({
        data: {
          organizationId: demoOrg.id,
          agentId: sampleAgent.id,
          documentId: sampleDoc.id,
          chunkIndex: i,
          content,
          metadata: { source: 'seed', section: `part-${i + 1}` }
        }
      });
      const vectorLiteral = buildDeterministicSandboxVectorLiteral(content);
      await prisma.$executeRawUnsafe(
        'UPDATE "knowledge_chunks" SET "embedding" = $1::vector WHERE "id" = $2',
        vectorLiteral,
        chunk.id
      );
    }
  }

  let sampleCampaign = await prisma.campaign.findFirst({
    where: { organizationId: demoOrg.id, name: 'Powai Launch — Weekend Site Visit Drive' }
  });

  if (!sampleCampaign) {
    sampleCampaign = await prisma.campaign.create({
      data: {
        organizationId: demoOrg.id,
        agentId: sampleAgent.id,
        name: 'Powai Launch — Weekend Site Visit Drive',
        channel: VoiceChannel.PSTN_SIP,
        enableWhatsAppFallback: true,
        status: CampaignStatus.DRAFT,
        traiWindowStartIst: '09:00',
        traiWindowEndIst: '21:00',
        maxConcurrency: 10,
        maxRetries: 2,
        totalLeads: 1,
        completedLeads: 1
      }
    });
  }

  let sampleLead = await prisma.campaignLead.findFirst({
    where: { campaignId: sampleCampaign.id, phoneNumber: '+919820012345' }
  });

  if (!sampleLead) {
    sampleLead = await prisma.campaignLead.create({
      data: {
        organizationId: demoOrg.id,
        campaignId: sampleCampaign.id,
        name: 'Rohan Sharma',
        phoneNumber: '+919820012345',
        email: 'rohan.sharma@example.com',
        dndChecked: true,
        isDndBlocked: false,
        optedOut: false,
        status: CampaignLeadStatus.COMPLETED,
        attempts: 1,
        lastAttemptAt: new Date()
      }
    });
  }

  const existingCall = await prisma.callRecord.findFirst({
    where: { organizationId: demoOrg.id, livekitRoomName: 'seed-room-powai-001' }
  });

  if (!existingCall) {
    const callRecord = await prisma.callRecord.create({
      data: {
        organizationId: demoOrg.id,
        agentId: sampleAgent.id,
        campaignId: sampleCampaign.id,
        campaignLeadId: sampleLead.id,
        livekitRoomName: 'seed-room-powai-001',
        callerNumber: '+919820012345',
        agentName: sampleAgent.name,
        direction: 'outbound',
        channel: VoiceChannel.PSTN_SIP,
        durationSeconds: 78,
        status: CallStatus.COMPLETED,
        sttProvider: 'sarvam',
        llmProvider: 'gemini_flash',
        ttsProvider: 'azure_neural',
        amdResult: 'HUMAN',
        endedReason: 'COMPLETED',
        latencyP50Ms: 450,
        costPaise: 145n,
        billedPaise: 416n,
        startedAt: new Date(Date.now() - 120000),
        endedAt: new Date(Date.now() - 42000)
      }
    });

    await prisma.callTranscriptTurn.createMany({
      data: [
        {
          callRecordId: callRecord.id,
          organizationId: demoOrg.id,
          turnIndex: 1,
          speaker: 'AGENT',
          text: 'नमस्ते! मैं आरोही बोल रही हूँ Emperor Demo Realty से। क्या आप हमारे Powai प्रोजेक्ट के बारे में जानकारी लेना चाहेंगे?',
          language: 'hi-IN',
          ttsTtfbMs: 115
        },
        {
          callRecordId: callRecord.id,
          organizationId: demoOrg.id,
          turnIndex: 2,
          speaker: 'USER',
          text: 'हाँ जी, मुझे 2 BHK की कीमत और कल साइट विज़िट की टाइमिंग जाननी थी।',
          language: 'hi-IN',
          vadMs: 65,
          sttMs: 130
        },
        {
          callRecordId: callRecord.id,
          organizationId: demoOrg.id,
          turnIndex: 3,
          speaker: 'AGENT',
          text: 'ज़रूर! Powai में 2 BHK 840 sq ft ₹1.45 Cr से शुरू है, और कल सुबह 11 बजे साइट विज़िट उपलब्ध है। क्या मैं आपका स्लॉट बुक कर दूँ?',
          language: 'hi-IN',
          ragMs: 19,
          llmTtftMs: 155,
          ttsTtfbMs: 110
        }
      ]
    });

    await prisma.leadQualification.create({
      data: {
        organizationId: demoOrg.id,
        callRecordId: callRecord.id,
        campaignLeadId: sampleLead.id,
        temperature: LeadTemperature.HOT,
        score: 88,
        budget: '₹1.45 Cr – ₹1.60 Cr',
        authority: 'Decision Maker',
        need: '2 BHK Lake-View Apartment in Powai',
        timeline: 'Tomorrow 11:00 AM Site Visit',
        languageDetected: 'hi',
        summary: 'Caller expressed strong interest in 2 BHK unit at Emperor Skyline Residences and requested a site visit slot.',
        nextAction: 'Confirm tomorrow 11:00 AM site visit via WhatsApp brochure',
        extractedData: { configuration: '2 BHK', location: 'Powai', siteVisitRequested: true },
        crmSyncStatus: 'PENDING'
      }
    });
  }

  console.log('EmperorNexus database seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('Error during database seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
