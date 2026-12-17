import { PrismaClient, ContentStatus } from '@prisma/client';

interface PageSeedDef {
  slug: string;
  title: string;
  description: string;
  metaTitle: string;
  metaDescription: string;
  sections: Array<{
    sectionKey: string;
    heading: string;
    subheading?: string;
    orderIndex: number;
    content: Record<string, unknown>;
  }>;
}

const CMS_PAGES: PageSeedDef[] = [
  {
    slug: 'home',
    title: 'EmperorNexus — Unified AI Voice Calls, AI Chat & Website Script Platform',
    description: 'Natural Hindi, Gujarati, and English AI voice calls, AI chat, and 1-line website integration for modern businesses.',
    metaTitle: 'EmperorNexus — AI Voice Calling, AI Chat & Website Automation',
    metaDescription: 'Deploy AI voice calls, AI website & WhatsApp chat, and WhatsApp-verified Call Now callbacks from one unified platform.',
    sections: [
      {
        sectionKey: 'hero',
        heading: 'AI voice calls, chat & instant callbacks,',
        subheading: 'live on your website in minutes.',
        orderIndex: 1,
        content: {
          eyebrow: 'Unified AI Voice, Chat & 1-Line Website Script',
          description:
            'Turn any website and business line into an autonomous AI voice and chat desk in Hindi, Gujarati, and English — with WhatsApp-verified Call Now callbacks.',
          primaryCtaLabel: 'Start free workspace',
          primaryCtaHref: '/register',
          secondaryCtaLabel: 'Talk to EmperorNexus live'
        }
      },
      {
        sectionKey: 'dual-channel',
        heading: 'AI voice calls, AI chat, and 1-line website script,',
        subheading: 'working as one team.',
        orderIndex: 2,
        content: {
          eyebrow: 'Three Unified Pillars',
          description:
            'EmperorNexus unifies Indian phone lines, official WhatsApp Business voice & chat, and an embeddable website script under one shared business brain.',
          cards: [
            {
              step: '01 · AI VOICE CALLS',
              icon: 'phone',
              title: 'Inbound & outbound Phone + WhatsApp voice calling',
              description:
                'Reach new leads moments after an enquiry or answer incoming calls 24/7. EmperorNexus speaks naturally, handles interruptions politely, and scales across concurrent lines.'
            },
            {
              step: '02 · AI WEBSITE & WHATSAPP CHAT',
              icon: 'whatsapp',
              title: 'Shared knowledge brain with live CRM & order lookups',
              description:
                'Answer visitor questions on your website and WhatsApp with one trained brain, share branded brochures and setup guides on WhatsApp, and run live order lookups.'
            },
            {
              step: '03 · COPY-PASTE <SCRIPT> & API',
              icon: 'handoff',
              title: 'Embed voice, chat & Call Now on any site in 60 seconds',
              description:
                'Paste one script tag or connect our REST API to unlock live web voice calls, AI chat, and WhatsApp-verified Call Now callbacks with domain-level security.'
            }
          ]
        }
      },
      {
        sectionKey: 'how-it-works',
        heading: 'From sign-up to your first live call',
        subheading: 'in minutes.',
        orderIndex: 3,
        content: {
          eyebrow: 'Three Simple Steps',
          description: 'No complex setup or lengthy onboarding. Launch directly from your EmperorNexus workspace.',
          steps: [
            {
              number: '01',
              title: 'Train on your business',
              description: 'Upload your pricing PDFs, brochures, FAQs, or paste your website URL so your AI knows your exact offerings.'
            },
            {
              number: '02',
              title: 'Paste 1 script or connect Phone & WhatsApp',
              description: 'Embed our copy-paste website script on your domain or link an Indian phone line and official WhatsApp Business number.'
            },
            {
              number: '03',
              title: 'Launch & review qualified leads',
              description: 'Start inbound, outbound, or Call Now campaigns and watch live transcripts, lead scores, and booked appointments appear in your workspace.'
            }
          ]
        }
      },
      {
        sectionKey: 'testimonials',
        heading: 'Verified customer stories',
        subheading: 'across India.',
        orderIndex: 4,
        content: {
          eyebrow: 'Customer Outcomes',
          items: []
        }
      },
      {
        sectionKey: 'cta',
        heading: 'Ready to answer every call and reach',
        subheading: 'every lead automatically?',
        orderIndex: 5,
        content: {
          eyebrow: 'Start Building',
          description: 'Create your workspace in minutes or schedule a live walkthrough tailored to your calling workflow.',
          primaryCtaLabel: 'Start free workspace',
          primaryCtaHref: '/register',
          secondaryCtaLabel: 'Book live demo',
          secondaryCtaHref: '/book-demo'
        }
      }
    ]
  },
  {
    slug: 'about',
    title: 'About EmperorNexus',
    description: 'Engineering unified AI voice calling, AI chat, and website automation infrastructure for modern businesses.',
    metaTitle: 'About Us | EmperorNexus',
    metaDescription: 'Learn about EmperorNexus and the principles behind our unified AI voice, chat, and website integration platform.',
    sections: [
      {
        sectionKey: 'hero',
        heading: 'Built in India for the way',
        subheading: 'modern businesses converse.',
        orderIndex: 1,
        content: {
          eyebrow: 'About EmperorNexus',
          description:
            'EmperorNexus replaces rigid IVR menus, disconnected chatbots, and slow manual follow-ups with unified multilingual AI voice calls, AI chat, and 1-line website integration.'
        }
      },
      {
        sectionKey: 'pillars',
        heading: 'Our Engineering Principles',
        subheading: 'Reliable voice infrastructure designed for Indian telecom realities.',
        orderIndex: 2,
        content: {
          items: [
            {
              title: 'Regional Language Fluency',
              description: 'Purpose-built voice pipelines supporting Hindi, Gujarati, Indian English, and natural bilingual code-mixing.'
            },
            {
              title: 'Dual-Channel Continuity',
              description: 'Regular Indian phone calling and official WhatsApp Business calling sharing one workspace knowledge base and lead timeline.'
            },
            {
              title: 'Regulatory Guardrails First',
              description: 'DND registry scrubbing, approved calling hours (9 AM – 9 PM IST), and transparent caller identification built into the dialer.'
            },
            {
              title: 'Human-in-the-Loop Control',
              description: 'Live call handoff to sales representatives, full recordings, transcripts, and auditable lead qualification rules.'
            }
          ]
        }
      }
    ]
  },
  {
    slug: 'how-it-works',
    title: 'How EmperorNexus Works',
    description: 'Four clear stages from uploading your business knowledge to automated voice calls, website chat, and CRM sync.',
    metaTitle: 'How It Works | EmperorNexus AI Platform',
    metaDescription: 'See how EmperorNexus trains on your business documents, embeds on your website, connects Indian phone and WhatsApp lines, and delivers qualified leads.',
    sections: [
      {
        sectionKey: 'steps',
        heading: 'Launch autonomous voice calling',
        subheading: 'in four clear steps.',
        orderIndex: 1,
        content: {
          eyebrow: 'Platform Workflow',
          steps: [
            {
              step: '01',
              title: 'Upload Your Business Knowledge',
              description: 'Add brochures, pricing sheets, FAQs, or website links so your agent answers customer questions strictly from verified business facts.'
            },
            {
              step: '02',
              title: 'Configure Persona & Guardrails',
              description: 'Choose your agent language, voice tone, qualification questions, and live handoff triggers for high-intent buyers.'
            },
            {
              step: '03',
              title: 'Connect Indian Phone & WhatsApp Lines',
              description: 'Assign your Indian commercial calling number and WhatsApp Business channel with DND scrubbing and lawful calling-hour enforcement.'
            },
            {
              step: '04',
              title: 'Launch Campaigns & Sync CRM',
              description: 'Upload contact lists or connect lead webhooks. Review recordings, transcripts, and Hot/Warm/Cold scores in real time.'
            }
          ]
        }
      }
    ]
  },
  {
    slug: 'product',
    title: 'EmperorNexus Product Suite',
    description: 'Unified AI voice calling, AI chat, and website embed modules built for modern teams.',
    metaTitle: 'Product Overview | EmperorNexus AI Platform',
    metaDescription: 'Explore AI Voice Agents, Outbound Campaigns, Inbound Reception, Lead Qualification, Appointment Booking, Analytics, and Integrations.',
    sections: [
      {
        sectionKey: 'modules',
        heading: 'One voice platform for every',
        subheading: 'customer conversation.',
        orderIndex: 1,
        content: {
          eyebrow: 'Product Suite',
          description:
            'Every module shares the same knowledge base, wallet, and lead timeline so inbound support and outbound sales stay perfectly aligned.',
          items: [
            {
              slug: 'ai-voice-agents',
              href: '/product/ai-voice-agents',
              badge: 'Core Engine',
              title: 'AI Voice Agents',
              description: 'Natural conversational agents trained on your business documents with smooth barge-in handling and regional language fluency.',
              capabilities: ['Natural interruption handling', 'Hindi, Gujarati, Hinglish & English', 'Grounded business knowledge answers', 'Customizable agent persona']
            },
            {
              slug: 'outbound-calling',
              href: '/product/outbound-calling',
              badge: 'Growth',
              title: 'Outbound Campaigns',
              description: 'Upload contact lists or connect lead forms to dial prospects automatically with built-in DND scrubbing and calling-hour guardrails.',
              capabilities: ['Automated retry schedules', 'TRAI 9 AM–9 PM IST enforcement', 'DND & opt-out suppression', 'Smart WhatsApp missed-call follow-up']
            },
            {
              slug: 'inbound-calling',
              href: '/product/inbound-calling',
              badge: 'Always On',
              title: 'Inbound Receptionist',
              description: 'Answer incoming phone and WhatsApp calls without keypad IVR menus, capture caller intent, and route urgent cases live.',
              capabilities: ['Zero keypad IVR friction', 'Instant FAQ resolution', 'Live human call transfer', 'Complete recordings & transcripts']
            },
            {
              slug: 'lead-qualification',
              href: '/product/lead-qualification',
              badge: 'Sales Ops',
              title: 'Lead Qualification',
              description: 'Capture budget, timeline, requirements, and decision authority during natural calls and classify leads as Hot, Warm, or Cold.',
              capabilities: ['Structured BANT extraction', 'Hot / Warm / Cold scoring', 'Instant CRM sync', 'Actionable next-step summaries']
            },
            {
              slug: 'appointment-booking',
              href: '/product/appointment-booking',
              badge: 'Scheduling',
              title: 'Appointment Booking',
              description: 'Check calendar availability during live calls, confirm visit slots, and dispatch WhatsApp location pins and reminders.',
              capabilities: ['Calendar slot verification', 'Automated reminder calls', 'One-tap rescheduling', 'WhatsApp confirmation dispatch']
            },
            {
              slug: 'analytics',
              href: '/product/analytics',
              badge: 'Visibility',
              title: 'Analytics & Recordings',
              description: 'Inspect call outcomes, language distribution, transcript timelines, and wallet spend from one transparent dashboard.',
              capabilities: ['Turn-by-turn call transcripts', 'Channel & outcome breakdowns', 'Wallet & minute utilization tracking', 'Exportable operational reports']
            },
            {
              slug: 'integrations',
              href: '/product/integrations',
              badge: 'Ecosystem',
              title: 'CRM & Calendar Integrations',
              description: 'Connect HubSpot, Salesforce, Zoho CRM, Shopify, Google Calendar, WhatsApp Business, and signed custom webhooks.',
              capabilities: ['Bi-directional CRM sync', 'Signed webhook event delivery', 'Automatic retry & dead-letter queue', 'Meta Lead Ads instant triggers']
            }
          ]
        }
      }
    ]
  },
  {
    slug: 'product-ai-voice-agents',
    title: 'AI Voice Agents',
    description: 'Natural multilingual voice agents trained strictly on your business knowledge.',
    metaTitle: 'AI Voice Agents | EmperorNexus',
    metaDescription: 'Deploy human-like Hindi, Gujarati, and English voice agents trained on your PDFs, brochures, and FAQs.',
    sections: [
      {
        sectionKey: 'overview',
        heading: 'Conversational voice agents that sound',
        subheading: 'natural and stay on script.',
        orderIndex: 1,
        content: {
          eyebrow: 'Core Voice Engine',
          description:
            'Replace rigid keypad IVRs with voice agents that understand interruptions, respond in your customer’s preferred language, and ground every answer in your approved knowledge base.',
          features: [
            { title: 'Natural Barge-In Handling', description: 'When a caller speaks mid-sentence, the agent pauses cleanly and responds to their new question without talking over them.' },
            { title: 'Multilingual Code-Mixing', description: 'Switch seamlessly between Hindi, Gujarati, Hinglish, and Indian English within the same phone call.' },
            { title: 'Grounded Knowledge Retrieval', description: 'Upload pricing sheets, project brochures, and FAQs so agents quote verified figures instead of guessing.' },
            { title: 'Live Human Escalation', description: 'Transfer ready-to-buy callers directly to your sales desk or ring your team inside the EmperorNexus Live Inbox.' }
          ]
        }
      }
    ]
  },
  {
    slug: 'product-outbound-calling',
    title: 'Outbound Campaigns',
    description: 'Compliant automated outbound phone and WhatsApp follow-up campaigns.',
    metaTitle: 'Outbound Voice Campaigns | EmperorNexus',
    metaDescription: 'Automate high-volume outbound qualification, reminders, and COD verification calls with built-in TRAI and DND compliance.',
    sections: [
      {
        sectionKey: 'overview',
        heading: 'Reach every new lead',
        subheading: 'while interest is fresh.',
        orderIndex: 1,
        content: {
          eyebrow: 'Outbound Calling',
          description:
            'Trigger calls from CSV uploads or live lead webhooks with automated retry logic, DND scrubbing, and WhatsApp fallback when a customer cannot pick up.',
          features: [
            { title: 'CSV & Webhook Campaign Triggers', description: 'Launch batch outreach lists or dial new ad leads automatically moments after submission.' },
            { title: 'DND & Calling-Hours Guardrails', description: 'Automatically enforce NDNC scrubbing and lawful Indian commercial calling hours (9 AM – 9 PM IST).' },
            { title: 'Smart WhatsApp Fallback', description: 'Follow up missed phone calls with a branded WhatsApp message and tap-to-call voice option.' },
            { title: 'Per-Campaign Outcomes', description: 'Track connected, busy, no-answer, opted-out, and qualified lead counts in real time.' }
          ]
        }
      }
    ]
  },
  {
    slug: 'product-inbound-calling',
    title: 'Inbound Receptionist',
    description: 'Always-on phone and WhatsApp receptionist with live human transfer.',
    metaTitle: 'Inbound AI Receptionist | EmperorNexus',
    metaDescription: 'Answer incoming customer calls around the clock without hold music or frustrating keypad IVRs.',
    sections: [
      {
        sectionKey: 'overview',
        heading: 'Answer every incoming call',
        subheading: 'without hold queues.',
        orderIndex: 1,
        content: {
          eyebrow: 'Inbound Reception',
          description:
            'Greet callers warmly on your existing business phone number or WhatsApp Business account, answer common questions instantly, and transfer urgent requests straight to your staff.',
          features: [
            { title: 'Zero Keypad Menus', description: 'Callers explain what they need in plain speech instead of navigating rigid numbered prompts.' },
            { title: 'Instant Business FAQ Answers', description: 'Share timings, pricing, location details, and order or appointment guidance from your uploaded documents.' },
            { title: 'Live Handoff with Context', description: 'Hand off phone calls directly to your team or alert human agents inside the Live Inbox with the call summary.' },
            { title: 'Unified Call History', description: 'Every inbound conversation is transcribed, summarized, and logged inside your workspace.' }
          ]
        }
      }
    ]
  },
  {
    slug: 'product-lead-qualification',
    title: 'Lead Qualification',
    description: 'Structured discovery, scoring, and instant CRM sync on every call.',
    metaTitle: 'AI Lead Qualification | EmperorNexus',
    metaDescription: 'Automatically capture buyer budget, timeline, and requirements during natural calls and deliver Hot leads to your sales team.',
    sections: [
      {
        sectionKey: 'overview',
        heading: 'Focus your sales closers on',
        subheading: 'ready-to-buy leads.',
        orderIndex: 1,
        content: {
          eyebrow: 'Sales Qualification',
          description:
            'EmperorNexus conducts structured discovery conversations, extracts key buyer criteria, assigns Hot/Warm/Cold grades, and pushes clean summaries to your CRM.',
          features: [
            { title: 'Structured Discovery Fields', description: 'Capture Budget, Authority, Need, and Timeline naturally without sounding like a robotic survey.' },
            { title: 'Transparent Lead Scoring', description: 'Review every score alongside the exact call transcript and recommended next action.' },
            { title: 'Instant CRM Webhooks', description: 'Push qualified leads straight into HubSpot, Salesforce, Zoho CRM, or your custom backend.' },
            { title: 'WhatsApp Follow-Up Assets', description: 'Send project brochures, payment links, or meeting confirmations automatically after qualification.' }
          ]
        }
      }
    ]
  },
  {
    slug: 'product-appointment-booking',
    title: 'Appointment Booking',
    description: 'Live calendar scheduling, confirmations, and polite reminder calls.',
    metaTitle: 'Automated Appointment Booking | EmperorNexus',
    metaDescription: 'Let AI voice agents book, confirm, and reschedule site visits, clinic appointments, and consultations automatically.',
    sections: [
      {
        sectionKey: 'overview',
        heading: 'Fill your calendar without',
        subheading: 'manual back-and-forth.',
        orderIndex: 1,
        content: {
          eyebrow: 'Voice Scheduling',
          description:
            'Confirm site visits, clinic consultations, test drives, and sales walkthroughs directly during the call and follow up with WhatsApp reminders.',
          features: [
            { title: 'Live Slot Verification', description: 'Offer open time windows and prevent double-bookings across your team calendar.' },
            { title: 'Automated Reminder Calls', description: 'Remind confirmed guests before their visit and reschedule cancelled slots automatically.' },
            { title: 'WhatsApp Location & Pass', description: 'Send calendar confirmations and Google Maps directions right after the call.' },
            { title: 'Calendar Sync', description: 'Works with Google Calendar, Calendly, and custom booking endpoints.' }
          ]
        }
      }
    ]
  },
  {
    slug: 'product-analytics',
    title: 'Analytics & Transcripts',
    description: 'Real-time visibility across calls, outcomes, languages, and wallet spend.',
    metaTitle: 'Voice Analytics & Transcripts | EmperorNexus',
    metaDescription: 'Monitor real-time call outcomes, bilingual transcripts, lead conversion funnels, and wallet usage in one workspace.',
    sections: [
      {
        sectionKey: 'overview',
        heading: 'Every call measured, transcribed,',
        subheading: 'and easy to audit.',
        orderIndex: 1,
        content: {
          eyebrow: 'Operational Visibility',
          description:
            'Track live campaign completion, channel distribution across phone and WhatsApp, lead temperature mix, and exact per-call wallet charges with zero guesswork.',
          features: [
            { title: 'Turn-by-Turn Transcripts', description: 'Inspect every caller and agent turn with language labels and extracted lead notes.' },
            { title: 'Channel & Outcome Breakdown', description: 'Compare Phone SIP vs. WhatsApp Voice performance across campaigns.' },
            { title: 'Transparent Wallet Ledger', description: 'Audit every recharge, minute charge, and remaining balance in exact INR.' },
            { title: 'Live Activity Monitoring', description: 'Filter calls by date, agent, status, or lead temperature in seconds.' }
          ]
        }
      }
    ]
  },
  {
    slug: 'product-integrations',
    title: 'Integrations & Webhooks',
    description: 'Connect EmperorNexus to your CRM, calendar, store, website, and custom backend.',
    metaTitle: 'CRM, Website & Telephony Integrations | EmperorNexus',
    metaDescription: 'Sync EmperorNexus voice calls and chat with HubSpot, Salesforce, Zoho CRM, Shopify, Google Calendar, WhatsApp Business, and signed webhooks.',
    sections: [
      {
        sectionKey: 'overview',
        heading: 'Plug voice calling directly into',
        subheading: 'the tools your team already uses.',
        orderIndex: 1,
        content: {
          eyebrow: 'Connected Stack',
          description:
            'Keep contacts, deal stages, calendar bookings, and order confirmations synchronized automatically through native integrations and signed event webhooks.'
        }
      }
    ]
  },
  {
    slug: 'case-studies',
    title: 'Deployment Blueprints & Case Studies',
    description: 'Real operational workflows for Indian sales, commerce, and healthcare teams.',
    metaTitle: 'Deployment Blueprints & Case Studies | EmperorNexus',
    metaDescription: 'Explore how real estate, D2C e-commerce, and healthcare teams deploy EmperorNexus phone, WhatsApp, and website AI workflows.',
    sections: [
      {
        sectionKey: 'blueprints',
        heading: 'Operational blueprints across',
        subheading: 'high-touch Indian industries.',
        orderIndex: 1,
        content: {
          eyebrow: 'Deployment Blueprints',
          description:
            'Each workflow below is configurable directly inside your EmperorNexus workspace using your own scripts, documents, and CRM hooks.',
          items: [
            {
              industry: 'Real Estate',
              title: 'Instant Portal Lead Qualification & Site-Visit Scheduling',
              challenge: 'Property inquiries arriving from portals and social ads often wait hours for a first phone call, causing buyers to move on.',
              workflow: 'EmperorNexus dials new inquiries automatically, checks BHK and budget requirements in Hindi, Gujarati, or English, books a site visit, and sends the project brochure on WhatsApp.',
              outcomes: [
                'Immediate callback triggered via CRM or ad-lead webhook',
                'Structured budget, location, and visit-time capture',
                'Direct WhatsApp brochure and map pin delivery'
              ]
            },
            {
              industry: 'E-commerce D2C',
              title: 'Automated Cash-on-Delivery Verification Before Dispatch',
              challenge: 'Unconfirmed COD orders and incomplete addresses create costly return shipments for warehouse teams.',
              workflow: 'Moments after checkout, EmperorNexus places a short confirmation call in the buyer’s language to verify order intent, delivery address, and preferred time window.',
              outcomes: [
                'Verifies buyer intent before warehouse packing',
                'Captures address corrections and delivery slot notes',
                'Syncs confirmed or cancelled tags back to Shopify'
              ]
            },
            {
              industry: 'Healthcare Clinics',
              title: 'Always-On Appointment Desk & Morning Reminder Calls',
              challenge: 'Busy reception desks miss incoming calls during OPD hours while manual reminder calls consume staff time.',
              workflow: 'EmperorNexus answers patient booking calls around the clock, confirms doctor slots, and runs automated reminder calls with WhatsApp clinic directions.',
              outcomes: [
                'Zero keypad menus for patients calling to book',
                'Automated rescheduling when patients need a different slot',
                'Instant escalation to front-desk staff for urgent cases'
              ]
            }
          ]
        }
      }
    ]
  },
  {
    slug: 'guides',
    title: 'Playbooks & Operational Guides',
    description: 'Practical guides on Indian voice compliance, prompt design, and dual-channel calling.',
    metaTitle: 'Guides & Playbooks | EmperorNexus',
    metaDescription: 'Read operational guides on TRAI compliance, bilingual voice scripting, website embeds, and Phone + WhatsApp calling workflows.',
    sections: [
      {
        sectionKey: 'guides',
        heading: 'Practical guides for launching',
        subheading: 'reliable voice operations.',
        orderIndex: 1,
        content: {
          eyebrow: 'Guides & Playbooks',
          items: [
            {
              category: 'Compliance',
              readTime: '6 min read',
              title: 'TRAI & DND Compliance Checklist for Indian Businesses',
              description: 'How to configure 140-series commercial headers, DND scrubbing, opt-out handling, and lawful 9 AM – 9 PM IST calling windows.',
              href: '/compliance'
            },
            {
              category: 'Workflow Design',
              readTime: '5 min read',
              title: 'Designing Bilingual Hindi, Gujarati & English Voice Prompts',
              description: 'Best practices for concise spoken sentences, polite barge-in recovery, and grounding answers in your uploaded brochures.',
              href: '/product/ai-voice-agents'
            },
            {
              category: 'Dual-Channel',
              readTime: '5 min read',
              title: 'Combining Phone Calling with WhatsApp Business Follow-Ups',
              description: 'Turn missed phone calls into live WhatsApp conversations and send brochures or booking confirmations inside the same thread.',
              href: '/how-it-works'
            },
            {
              category: 'CRM & Sales',
              readTime: '4 min read',
              title: 'Connecting EmperorNexus Lead Scores to Zoho, HubSpot & Salesforce',
              description: 'Map extracted buyer budget, timeline, and call recordings directly into your existing sales pipeline using signed webhooks.',
              href: '/integrations'
            }
          ]
        }
      }
    ]
  },
  {
    slug: 'careers',
    title: 'Careers at EmperorNexus',
    description: 'Join the engineering and product team building EmperorNexus.',
    metaTitle: 'Careers | EmperorNexus',
    metaDescription: 'Explore open engineering, voice AI, and customer success roles at EmperorNexus.',
    sections: [
      {
        sectionKey: 'openings',
        heading: 'Build the future of Indian',
        subheading: 'conversational voice.',
        orderIndex: 1,
        content: {
          eyebrow: 'Careers',
          description:
            'We are a focused product and engineering team solving real-time audio, Indian telephony, and multilingual voice workflows.',
          items: [
            {
              title: 'Full-Stack Product Engineer',
              department: 'Engineering',
              location: 'Ahmedabad / Remote (India)',
              type: 'Full-time',
              summary: 'Build reliable customer workspaces, real-time call dashboards, and scalable backend services.'
            },
            {
              title: 'Voice AI & Telephony Engineer',
              department: 'Voice Systems',
              location: 'Ahmedabad / Hybrid',
              type: 'Full-time',
              summary: 'Optimize streaming speech pipelines, Indian SIP trunk routing, and WhatsApp voice orchestration.'
            },
            {
              title: 'Enterprise Solutions Specialist',
              department: 'Customer Success',
              location: 'Mumbai / Remote (India)',
              type: 'Full-time',
              summary: 'Partner with real estate, healthcare, and commerce teams to design high-converting voice workflows.'
            }
          ]
        }
      }
    ]
  },
  {
    slug: 'partners',
    title: 'Agency & Implementation Partners',
    description: 'Partner with EmperorNexus to deliver autonomous voice calling and AI chat for your clients.',
    metaTitle: 'Partner Program | EmperorNexus',
    metaDescription: 'Join the EmperorNexus Agency, CRM Implementation, and Technology Partner program.',
    sections: [
      {
        sectionKey: 'tiers',
        heading: 'Grow your agency with',
        subheading: 'autonomous voice solutions.',
        orderIndex: 1,
        content: {
          eyebrow: 'Partner Program',
          description:
            'Deliver automated phone and WhatsApp calling for your client portfolio with dedicated onboarding support and transparent commercial terms.',
          items: [
            {
              name: 'Agency Partner',
              audience: 'Performance marketing & lead-gen agencies',
              description: 'Turn ad clicks into instant phone and WhatsApp follow-ups so your clients convert more of the leads you generate.',
              benefits: ['Multi-client workspace onboarding', 'Co-branded demo support', 'Dedicated partner manager']
            },
            {
              name: 'CRM Implementation Partner',
              audience: 'Zoho, HubSpot & Salesforce consultancies',
              description: 'Bundle autonomous voice qualification and live call logging into your CRM transformation engagements.',
              benefits: ['Webhook & CRM mapping support', 'Sandbox testing workspaces', 'Joint solution architecture reviews']
            },
            {
              name: 'Enterprise Reseller',
              audience: 'Telecom & BPO solution providers',
              description: 'Pair Indian SIP connectivity with EmperorNexus multilingual voice agents for regional and national enterprise accounts.',
              benefits: ['BYOC & carrier trunk onboarding', 'Custom volume pricing', 'Priority technical escalation']
            }
          ]
        }
      }
    ]
  },
  {
    slug: 'resources',
    title: 'Resources Hub',
    description: 'Guides, blog insights, FAQs, and deployment blueprints for voice automation.',
    metaTitle: 'Resources | EmperorNexus',
    metaDescription: 'Access EmperorNexus guides, articles, compliance docs, deployment blueprints, and FAQs.',
    sections: [
      {
        sectionKey: 'hub',
        heading: 'Everything you need to plan',
        subheading: 'and launch voice automation.',
        orderIndex: 1,
        content: {
          eyebrow: 'Resource Library',
          cards: [
            { title: 'How It Works', description: 'Step-by-step walkthrough from knowledge upload to live calls.', href: '/how-it-works' },
            { title: 'Deployment Blueprints', description: 'Industry workflows for real estate, e-commerce, and healthcare.', href: '/case-studies' },
            { title: 'Operational Guides', description: 'Playbooks on TRAI compliance, bilingual scripts, and WhatsApp fallback.', href: '/guides' },
            { title: 'Blog & Insights', description: 'Articles on Indian voice calling and customer communication.', href: '/blog' },
            { title: 'Compliance Center', description: 'TRAI calling hours, DND scrubbing, and India data protection practices.', href: '/compliance' },
            { title: 'Frequently Asked Questions', description: 'Direct answers on setup, languages, phone lines, and billing.', href: '/faq' }
          ]
        }
      }
    ]
  },
  {
    slug: 'compliance',
    title: 'Regulatory Compliance & Data Protection',
    description: 'TRAI calling guardrails, DND scrubbing, and India DPDP-aligned data practices.',
    metaTitle: 'Compliance & Data Protection | EmperorNexus',
    metaDescription: 'Learn how EmperorNexus enforces TRAI calling hours, NDNC DND scrubbing, and secure data governance for Indian businesses.',
    sections: [
      {
        sectionKey: 'pillars',
        heading: 'Engineered for Indian telecom',
        subheading: 'and privacy compliance.',
        orderIndex: 1,
        content: {
          eyebrow: 'Trust & Compliance',
          description:
            'EmperorNexus builds regulatory guardrails directly into every outbound campaign, website widget, and customer workspace.',
          items: [
            {
              title: 'TRAI Calling-Hour Guardrails',
              description: 'Outbound promotional campaigns automatically respect Indian calling hours (9:00 AM – 9:00 PM IST).'
            },
            {
              title: 'DND & Opt-Out Suppression',
              description: 'Contacts registered on DND or marked opted-out are automatically skipped before dialing.'
            },
            {
              title: 'Approved Commercial Caller IDs',
              description: 'Supports compliant Indian SIP trunk routing and approved 140-series commercial headers.'
            },
            {
              title: 'Workspace Data Isolation',
              description: 'Every organization’s documents, transcripts, and lead records remain strictly isolated to its own workspace.'
            }
          ]
        }
      }
    ]
  }
];

export async function seedCmsPages(prisma: PrismaClient): Promise<void> {
  for (const pageDef of CMS_PAGES) {
    const page = await prisma.websitePage.upsert({
      where: { slug: pageDef.slug },
      update: {
        title: pageDef.title,
        description: pageDef.description,
        metaTitle: pageDef.metaTitle,
        metaDescription: pageDef.metaDescription,
        status: ContentStatus.PUBLISHED
      },
      create: {
        slug: pageDef.slug,
        title: pageDef.title,
        description: pageDef.description,
        metaTitle: pageDef.metaTitle,
        metaDescription: pageDef.metaDescription,
        status: ContentStatus.PUBLISHED
      }
    });

    for (const sec of pageDef.sections) {
      const existing = await prisma.pageSection.findFirst({
        where: { pageId: page.id, sectionKey: sec.sectionKey }
      });
      if (existing) {
        await prisma.pageSection.update({
          where: { id: existing.id },
          data: {
            heading: sec.heading,
            subheading: sec.subheading ?? null,
            content: sec.content as any,
            orderIndex: sec.orderIndex,
            isActive: true
          }
        });
      } else {
        await prisma.pageSection.create({
          data: {
            pageId: page.id,
            sectionKey: sec.sectionKey,
            heading: sec.heading,
            subheading: sec.subheading ?? null,
            content: sec.content as any,
            orderIndex: sec.orderIndex,
            isActive: true
          }
        });
      }
    }
  }
}
