import {
  PrismaClient,
  AuthProvider,
  BillingCycle,
  CallStatus,
  CampaignLeadStatus,
  CampaignStatus,
  KnowledgeDocStatus,
  KnowledgeSourceType,
  LeadTemperature,
  OrgMemberRole,
  OrganizationStatus,
  ProviderCategory,
  ProviderHealthStatus,
  SubscriptionStatus,
  UserRole,
  VoiceChannel
} from '@prisma/client';
import * as argon2 from 'argon2';
import { DEMO_LEAD_EMAIL_SUFFIX, DEMO_SEED_MARKER_KEY } from './demo-manifest';

const prisma = new PrismaClient();
const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || 'TalkNex@Demo2026!';
const PROVIDER_ACCOUNT_EMAIL = process.env.PROVIDER_ACCOUNT_EMAIL || 'karanmack5356@gmail.com';

interface ShowcaseIndustryDef {
  slug: string;
  orgName: string;
  industry: string;
  ownerName: string;
  ownerEmail: string;
  phone: string;
  planSlug: string;
  walletInr: number;
  agentName: string;
  languagePrimary: string;
  supportedLanguages: string[];
  voiceId: string;
  greetingMessage: string;
  systemPrompt: string;
  sampleQuestions: string[];
  knowledgeDocs: Array<{ title: string; content: string }>;
  leads: Array<{
    name: string;
    phone: string;
    temp: LeadTemperature;
    score: number;
    need: string;
    budget: string;
    timeline: string;
    summary: string;
  }>;
}

const SHOWCASE_INDUSTRIES: ShowcaseIndustryDef[] = [
  {
    slug: 'showcase-skyline-realty',
    orgName: 'Skyline Infra Ahmedabad',
    industry: 'Real Estate',
    ownerName: 'Devang Patel',
    ownerEmail: 'realestate@demo.talknex.com',
    phone: '+91 98250 11001',
    planSlug: 'growth',
    walletInr: 12500,
    agentName: 'Aarohi — Skyline Infra Advisor',
    languagePrimary: 'hi-IN',
    supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN'],
    voiceId: 'anushka',
    greetingMessage:
      'नमस्ते! मैं आरोही बोल रही हूँ Skyline Infra Ahmedabad से। आप SG Highway पर 2, 3 या 4 BHK फ्लैट के बारे में जानकारी लेना चाहेंगे?',
    systemPrompt:
      'You are Aarohi, Senior Property Advisor at Skyline Infra Ahmedabad. Speak naturally in Hindi, Gujarati, Hinglish, or Indian English matching the caller. Keep responses to 1-3 crisp spoken sentences. Quote ONLY verified pricing and details from the Knowledge Base. Ask budget, BHK preference, and offer a Saturday/Sunday site visit slot.',
    sampleQuestions: [
      'SG Highway par 3 BHK ka rate aur carpet area kya hai?',
      'Possession kab tak milega aur RERA number kya hai?',
      'Saturday 11 baje site visit book kar dijiye.'
    ],
    knowledgeDocs: [
      {
        title: 'Skyline Crest SG Highway — Rate Card & Specifications',
        content:
          'Project: Skyline Crest, Near Vaishnodevi Circle, SG Highway, Ahmedabad. RERA Reg: PR/GJ/AHMEDABAD/2025/008412. Configurations: 2 BHK (1180 sq ft super built-up, 745 sq ft carpet) starts at ₹72 Lakhs all-inclusive; 3 BHK (1680 sq ft, 1060 sq ft carpet) starts at ₹1.08 Crore; 4 BHK Sky Villa (2450 sq ft) starts at ₹1.85 Crore. Possession: December 2027. Amenities: 2-level basement parking, clubhouse, rooftop pool, EV charging, 24/7 security. Home loan approved by SBI, HDFC, ICICI at 8.55% onwards.'
      },
      {
        title: 'Site Visit & Booking Policy',
        content:
          'Site visits open daily 10:00 AM to 7:00 PM IST. Complimentary cab pickup within Ahmedabad for weekend family visits. Token booking amount ₹1,00,000 refundable within 15 days. Construction-linked 10:80:10 payment plan available.'
      }
    ],
    leads: [
      { name: 'Karan Mehta', phone: '+919825011101', temp: LeadTemperature.HOT, score: 92, need: '3 BHK SG Highway', budget: '₹1.10 Cr', timeline: 'This weekend visit', summary: 'Ready buyer looking for 3 BHK with SBI loan pre-approval.' },
      { name: 'Nidhi Shah', phone: '+919825011102', temp: LeadTemperature.WARM, score: 74, need: '2 BHK investment', budget: '₹75 Lakhs', timeline: 'Next 2 months', summary: 'Comparing 2 BHK options near Vaishnodevi Circle.' },
      { name: 'Hitesh Parmar', phone: '+919825011103', temp: LeadTemperature.HOT, score: 89, need: '4 BHK Sky Villa', budget: '₹1.90 Cr', timeline: 'Immediate', summary: 'Requested Sunday 4 PM family visit and WhatsApp brochure.' }
    ]
  },
  {
    slug: 'showcase-nalanda-school',
    orgName: 'Nalanda International School',
    industry: 'School Admissions',
    ownerName: 'Sunita Deshmukh',
    ownerEmail: 'school@demo.talknex.com',
    phone: '+91 98250 11002',
    planSlug: 'growth',
    walletInr: 8500,
    agentName: 'Meera — Admissions Counselor',
    languagePrimary: 'en-IN',
    supportedLanguages: ['en-IN', 'hi-IN', 'gu-IN'],
    voiceId: 'anushka',
    greetingMessage:
      'Hello! This is Meera from Nalanda International School Admissions Desk. Which grade are you enquiring for this academic session?',
    systemPrompt:
      'You are Meera, warm and articulate Admissions Counselor at Nalanda International School (CBSE Affiliated). Answer parents clearly in English, Hindi, or Gujarati based on caller preference. Quote exact fee structure, age eligibility, bus routes, and invite parents to book a weekday or Saturday campus tour.',
    sampleQuestions: [
      'Class 1 aur Nursery ki annual fees kitni hai?',
      'School bus Bopal aur Prahladnagar cover karti hai kya?',
      'Campus tour aur principal interaction kaise book karein?'
    ],
    knowledgeDocs: [
      {
        title: 'Academic Session 2026-27 Fee Structure & Eligibility',
        content:
          'Affiliation: CBSE New Delhi (Affiliation No. 430291). Grades: Nursery to Class 12 (Science, Commerce, Humanities). Age criteria: Nursery 3+ years as of June 1, Class 1 6+ years. Annual Tuition Fees (payable quarterly): Pre-Primary (Nursery–UKG) ₹68,000/yr; Primary (Class 1–5) ₹84,000/yr; Middle (Class 6–8) ₹96,000/yr; Senior (Class 9–12) ₹1,12,000/yr. One-time admission fee: ₹25,000. Sibling discount: 15% on tuition fee. Merit scholarship up to 50% for Class 11 students scoring 92%+ in Class 10 boards.'
      },
      {
        title: 'Campus Facilities, Transport & Admissions Process',
        content:
          'AC GPS-enabled school buses cover Satellite, Prahladnagar, Bopal, Gota, Navrangpura, and SG Highway (₹18,000–₹24,000/yr by distance). 22:1 student-teacher ratio, Robotics Lab, Olympic swimming pool, skating rink, and infirmary. Campus tours run Monday–Saturday 9:30 AM to 2:30 PM.'
      }
    ],
    leads: [
      { name: 'Ritu Agrawal', phone: '+919825011201', temp: LeadTemperature.HOT, score: 91, need: 'Class 1 CBSE admission', budget: '₹84K/yr', timeline: 'April intake', summary: 'Booked Saturday 10:30 AM campus tour for daughter.' },
      { name: 'Manish Joshi', phone: '+919825011202', temp: LeadTemperature.WARM, score: 70, need: 'Class 11 Science', budget: '₹1.12L/yr', timeline: 'Post board results', summary: 'Asked about JEE integrated coaching and merit scholarship.' },
      { name: 'Sneha Nair', phone: '+919825011203', temp: LeadTemperature.HOT, score: 86, need: 'Nursery admission', budget: '₹68K/yr', timeline: 'Immediate', summary: 'Confirmed Bopal bus route availability.' }
    ]
  },
  {
    slug: 'showcase-bharat-finserve',
    orgName: 'Bharat FinServe NBFC',
    industry: 'Banking & Loans',
    ownerName: 'Rajiv Malhotra',
    ownerEmail: 'bank@demo.talknex.com',
    phone: '+91 98250 11003',
    planSlug: 'business',
    walletInr: 22000,
    agentName: 'Vikram — Loan Advisory Desk',
    languagePrimary: 'hi-IN',
    supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
    voiceId: 'abhilash',
    greetingMessage:
      'नमस्ते! मैं विक्रम बोल रहा हूँ Bharat FinServe Loan Desk से। क्या आप Home Loan, Business Loan या Personal Loan के लिए जानकारी चाहते हैं?',
    systemPrompt:
      'You are Vikram, compliant Loan Advisor at Bharat FinServe NBFC. Speak clearly in Hindi or English. Explain exact interest rates, CIBIL eligibility, tenure, processing fee, and required KYC documents from the Knowledge Base. Never ask for OTP, CVV, or bank passwords.',
    sampleQuestions: [
      'Business loan ka interest rate aur minimum CIBIL score kya hai?',
      '₹25 lakh home loan par 20 saal ki EMI kitni aayegi?',
      'Approval ke liye kaunse documents chahiye?'
    ],
    knowledgeDocs: [
      {
        title: 'Loan Products, Interest Rates & Eligibility 2026',
        content:
          'Home Loan: 8.60% p.a. onwards, up to ₹5 Crore, tenure up to 30 years, min CIBIL 700, salaried min ₹35,000/mo or self-employed 3 yrs ITR. Unsecured Business Loan: 13.50% p.a. onwards, ₹5L to ₹75L, tenure 12–60 months, min 2 years GST vintage & ₹40L annual turnover. Personal Loan: 10.99% p.a. onwards, ₹1L to ₹25L, instant 24-hour disbursal. Processing fee: 0.50% for Home Loans, 1.50% for Business/Personal Loans. Indicative EMI: ₹25L Home Loan at 8.60% for 20 yrs ≈ ₹21,854/month.'
      },
      {
        title: 'KYC & Compliance Guidelines',
        content:
          'Required KYC: PAN Card, Aadhaar, last 6 months bank statement, 3 months salary slips (or 2 years audited ITR & GST returns for business). Bharat FinServe never requests OTP, PIN, or advance cash fees.'
      }
    ],
    leads: [
      { name: 'Sandeep Verma', phone: '+919825011301', temp: LeadTemperature.HOT, score: 94, need: '₹40L Business Loan', budget: '₹40 Lakhs', timeline: 'Within 10 days', summary: 'GST vintage 4 years, CIBIL 765, requested RM callback.' },
      { name: 'Pooja Iyer', phone: '+919825011302', temp: LeadTemperature.HOT, score: 87, need: '₹35L Home Loan', budget: '₹35 Lakhs', timeline: 'This month', summary: 'Salaried IT professional comparing 8.60% balance transfer.' },
      { name: 'Deepak Soni', phone: '+919825011303', temp: LeadTemperature.WARM, score: 66, need: '₹5L Personal Loan', budget: '₹5 Lakhs', timeline: 'Next month', summary: 'Checking processing fee and prepayment terms.' }
    ]
  },
  {
    slug: 'showcase-careplus-hospital',
    orgName: 'CarePlus Super-Specialty Hospital',
    industry: 'Hospital & Clinic',
    ownerName: 'Dr. Siddharth Kulkarni',
    ownerEmail: 'hospital@demo.talknex.com',
    phone: '+91 98250 11004',
    planSlug: 'growth',
    walletInr: 9500,
    agentName: 'Anjali — CarePlus OPD Desk',
    languagePrimary: 'hi-IN',
    supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN'],
    voiceId: 'anushka',
    greetingMessage:
      'नमस्ते! CarePlus Super-Specialty Hospital में आपका स्वागत है। मैं अंजलि बोल रही हूँ — क्या आपको डॉक्टर अपॉइंटमेंट या हेल्थ चेकअप बुक करना है?',
    systemPrompt:
      'You are Anjali, empathetic Patient Care Coordinator at CarePlus Hospital. Help patients check doctor OPD timings, consultation fees, and health checkup packages, and book appointments cleanly. For medical emergencies, advise calling emergency helpline 108 or visiting the 24/7 ER immediately.',
    sampleQuestions: [
      'Cardiologist Dr. Sharma kal kab available hain aur fees kitni hai?',
      'Full body health checkup package mein kya test cover hote hain?',
      'Kya cashless mediclaim accept hota hai?'
    ],
    knowledgeDocs: [
      {
        title: 'Doctor OPD Directory & Consultation Fees',
        content:
          'Dr. Arvind Sharma (Senior Cardiologist): Mon–Sat 10:00 AM–1:30 PM & 5:00 PM–7:30 PM, Fee ₹900. Dr. Meera Patel (Orthopedics & Joint Replacement): Mon–Sat 11:00 AM–3:00 PM, Fee ₹800. Dr. Kavita Rao (Pediatrics): Mon–Sat 9:30 AM–1:00 PM & 4:30 PM–7:00 PM, Fee ₹700. Dr. Nikhil Shah (General Medicine): Daily 9:00 AM–8:00 PM, Fee ₹600. 24/7 Emergency & Trauma Ward open all days.'
      },
      {
        title: 'Preventive Health Packages & Cashless Insurance',
        content:
          'Executive Full-Body Checkup (72 tests: CBC, Lipid, Thyroid, HbA1c, Liver, Kidney, ECG, Vitamin D/B12): ₹2,499 (10-hour fasting required, home sample collection free). Cardiac Comprehensive Package with 2D Echo & TMT: ₹4,999. Cashless TPA tie-ups with Star Health, HDFC Ergo, ICICI Lombard, Niva Bupa, and New India Assurance.'
      }
    ],
    leads: [
      { name: 'Rameshbhai Desai', phone: '+919825011401', temp: LeadTemperature.HOT, score: 90, need: 'Cardiology OPD', budget: '₹900 + Echo', timeline: 'Tomorrow 10:30 AM', summary: 'Confirmed Dr. Arvind Sharma morning slot.' },
      { name: 'Alka Tiwari', phone: '+919825011402', temp: LeadTemperature.HOT, score: 84, need: 'Executive Health Checkup', budget: '₹2,499 × 2', timeline: 'Sunday morning', summary: 'Booked home blood sample pickup for 2 family members.' },
      { name: 'Prakash Nair', phone: '+919825011403', temp: LeadTemperature.WARM, score: 71, need: 'Orthopedic consult', budget: '₹800', timeline: 'This week', summary: 'Verified HDFC Ergo cashless coverage.' }
    ]
  },
  {
    slug: 'showcase-loomcraft-d2c',
    orgName: 'LoomCraft Ethnic D2C',
    industry: 'E-commerce COD',
    ownerName: 'Meera Nair',
    ownerEmail: 'ecommerce@demo.talknex.com',
    phone: '+91 98250 11005',
    planSlug: 'growth',
    walletInr: 11000,
    agentName: 'Kavya — LoomCraft Order Care',
    languagePrimary: 'hi-IN',
    supportedLanguages: ['hi-IN', 'en-IN'],
    voiceId: 'anushka',
    greetingMessage:
      'नमस्ते! मैं काव्या बोल रही हूँ LoomCraft से। आपके नए Cash on Delivery ऑर्डर की कन्फर्मेशन और डिलीवरी टाइमिंग के लिए कॉल किया है।',
    systemPrompt:
      'You are Kavya, polite Order Confirmation Specialist at LoomCraft D2C. Confirm COD orders, verify address/pincode and delivery time preference, offer an optional ₹150 instant UPI prepaid discount link on WhatsApp, and clearly explain the 7-day free exchange policy.',
    sampleQuestions: [
      'Mera order kitne din mein deliver hoga?',
      'Prepaid UPI mein convert karne par kitna discount milega?',
      'Size fit nahi hua toh exchange ya return policy kya hai?'
    ],
    knowledgeDocs: [
      {
        title: 'LoomCraft COD Verification & Shipping Policy',
        content:
          'Standard delivery: 3–4 business days in metros, 5–6 days pan-India via BlueDart & Delhivery. Free shipping on orders above ₹999. Prepaid UPI Upgrade Offer: Convert any COD order above ₹1,499 to UPI via official WhatsApp link and save ₹150 instantly. Same-day dispatch if confirmed before 4:00 PM IST.'
      },
      {
        title: 'Returns, Size Exchange & Support',
        content:
          '7-day doorstep free size exchange on all kurtis, sarees, and festive sets (tags intact). Refunds for prepaid returns credited to source UPI/bank within 3–5 working days. Support hours: 9 AM–9 PM IST.'
      }
    ],
    leads: [
      { name: 'Priyanka Sharma', phone: '+919825011501', temp: LeadTemperature.HOT, score: 95, need: 'Order #LC-8421 COD', budget: '₹2,499', timeline: 'Evening delivery', summary: 'Confirmed COD order and opted for ₹150 UPI link on WhatsApp.' },
      { name: 'Sonal Jain', phone: '+919825011502', temp: LeadTemperature.WARM, score: 78, need: 'Size M to L exchange', budget: '₹1,899', timeline: 'Tomorrow pickup', summary: 'Scheduled reverse pickup for festive kurta set.' },
      { name: 'Riya Kapoor', phone: '+919825011503', temp: LeadTemperature.HOT, score: 88, need: 'Order #LC-8490 COD', budget: '₹3,200', timeline: 'Same-day dispatch', summary: 'Verified Pune 411045 address cleanly.' }
    ]
  },
  {
    slug: 'showcase-apex-motors',
    orgName: 'Apex Motors EV & Nexa',
    industry: 'Car Showroom',
    ownerName: 'Vikram Singhania',
    ownerEmail: 'automotive@demo.talknex.com',
    phone: '+91 98250 11006',
    planSlug: 'growth',
    walletInr: 14000,
    agentName: 'Rohan — Apex Motors Concierge',
    languagePrimary: 'hi-IN',
    supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
    voiceId: 'abhilash',
    greetingMessage:
      'नमस्ते! मैं रोहन बोल रहा हूँ Apex Motors Showroom से। क्या आप हमारी नई EV SUV की टेस्ट ड्राइव या ऑन-रोड प्राइस जानना चाहेंगे?',
    systemPrompt:
      'You are Rohan, enthusiastic Automobile Concierge at Apex Motors. Answer on-road pricing, EV range, charging, exchange bonus, and periodic service queries from the Knowledge Base. Offer showroom or doorstep home test-drive slots.',
    sampleQuestions: [
      'EV SUV top model ki on-road price aur real range kitni hai?',
      'Purani car exchange par kitna bonus mil raha hai?',
      'Sunday subah home test drive book kar sakte hain kya?'
    ],
    knowledgeDocs: [
      {
        title: 'Apex EV & Hybrid SUV On-Road Pricing 2026',
        content:
          'Apex Volt EV Creative (45 kWh, 410 km real-world range): ₹14.99L ex-showroom / ₹15.85L on-road. Apex Volt EV Empowered+ LR (55 kWh, 490 km real range, ADAS Level 2, panoramic sunroof): ₹17.49L ex-showroom / ₹18.45L on-road. Includes 7.2 kW home wallbox charger + 8-year/1.6L km battery warranty. Exchange bonus up to ₹50,000 + corporate discount ₹15,000.'
      },
      {
        title: 'Test Drive & Periodic Service Center',
        content:
          'Doorstep home test drives available 9:30 AM to 6:30 PM daily within 25 km radius. Free pickup & drop for periodic service; express 90-minute minor service bay open Mon–Sat.'
      }
    ],
    leads: [
      { name: 'Nikhil Rao', phone: '+919825011601', temp: LeadTemperature.HOT, score: 93, need: 'Volt EV Empowered+ LR', budget: '₹18.45 Lakhs', timeline: 'Sunday 11 AM test drive', summary: 'Booked home test drive + exchanging 2019 Swift.' },
      { name: 'Gaurav Bansal', phone: '+919825011602', temp: LeadTemperature.WARM, score: 75, need: 'Volt EV Creative', budget: '₹15.85 Lakhs', timeline: 'Next month', summary: 'Asked about home charger installation in society parking.' },
      { name: 'Tarun Khanna', phone: '+919825011603', temp: LeadTemperature.HOT, score: 85, need: '20,000 km service', budget: '₹6,500', timeline: 'Friday 10 AM', summary: 'Scheduled free pickup from Satellite.' }
    ]
  },
  {
    slug: 'showcase-suraksha-insurance',
    orgName: 'Suraksha Shield Advisors',
    industry: 'Insurance Renewal',
    ownerName: 'Nitin Kulkarni',
    ownerEmail: 'insurance@demo.talknex.com',
    phone: '+91 98250 11007',
    planSlug: 'growth',
    walletInr: 10000,
    agentName: 'Ananya — Policy Renewal Desk',
    languagePrimary: 'hi-IN',
    supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
    voiceId: 'anushka',
    greetingMessage:
      'नमस्ते! मैं अनन्या बोल रही हूँ Suraksha Shield Insurance से। क्या आपको अपनी Motor या Family Health Policy के रिन्यूअल की जानकारी चाहिए?',
    systemPrompt:
      'You are Ananya, IRDAI-compliant Insurance Advisor at Suraksha Shield Advisors. Clearly explain motor zero-dep add-ons, No-Claim Bonus (NCB), family floater health coverage, waiting periods, and cashless hospitals from the Knowledge Base.',
    sampleQuestions: [
      '₹10 lakh family floater health plan ka annual premium kitna hai?',
      'Car policy lapse hone se pehle NCB kitna bachta hai?',
      'Zero depreciation aur engine protect add-on mein kya cover hota hai?'
    ],
    knowledgeDocs: [
      {
        title: 'Health & Motor Insurance Plans 2026',
        content:
          'Family Floater Health Plan (2 Adults age 30–35 + 1 Child): ₹10 Lakh cover starts at ₹14,800/yr + GST; ₹25 Lakh Super Shield at ₹21,500/yr with 100% restoration benefit, no room-rent cap, and 14,000+ cashless hospitals across India. Pre-existing waiting period: 24–36 months (reducible to 30 days with rider). Motor Comprehensive + Zero Depreciation + Engine & Consumables Protect: retains up to 50% No-Claim Bonus if renewed before expiry.'
      },
      {
        title: 'Claim Support & Instant Policy Issuance',
        content:
          '24/7 dedicated claim desk with 30-minute cashless pre-auth turnaround. Instant PDF policy issued on WhatsApp immediately after online payment verification.'
      }
    ],
    leads: [
      { name: 'Vivek Trivedi', phone: '+919825011701', temp: LeadTemperature.HOT, score: 90, need: '₹10L Family Health', budget: '₹15,000/yr', timeline: 'This week', summary: 'Requested cashless hospital list and quote on WhatsApp.' },
      { name: 'Shalini Gupta', phone: '+919825011702', temp: LeadTemperature.HOT, score: 88, need: 'Car Zero-Dep Renewal', budget: '₹11,200', timeline: 'Expires in 4 days', summary: 'Retaining 35% NCB with Engine Protect rider.' },
      { name: 'Harshvardhan Roy', phone: '+919825011703', temp: LeadTemperature.WARM, score: 69, need: 'Parents Senior Plan', budget: '₹32,000/yr', timeline: 'Next month', summary: 'Checking pre-existing condition waiting period.' }
    ]
  },
  {
    slug: 'showcase-royal-haveli-resort',
    orgName: 'Royal Haveli Resort Udaipur',
    industry: 'Hotel & Resort',
    ownerName: 'Maharaj Pratap Rathore',
    ownerEmail: 'hotel@demo.talknex.com',
    phone: '+91 98250 11008',
    planSlug: 'starter',
    walletInr: 7000,
    agentName: 'Devika — Royal Haveli Concierge',
    languagePrimary: 'en-IN',
    supportedLanguages: ['en-IN', 'hi-IN'],
    voiceId: 'anushka',
    greetingMessage:
      'Khamma Ghani and welcome to Royal Haveli Resort Udaipur! This is Devika from Reservations — how may I assist with your stay or celebration?',
    systemPrompt:
      'You are Devika, warm Luxury Concierge at Royal Haveli Resort Udaipur. Share exact room tariffs, breakfast/dining inclusions, lake-view upgrades, wedding banquet packages, and check-in/out timings from the Knowledge Base.',
    sampleQuestions: [
      'Lake View Suite ka weekend tariff kya hai aur breakfast included hai?',
      '100 guests ke destination wedding ka package kitne se start hota hai?',
      'Check-in timing aur Udaipur airport pickup facility hai kya?'
    ],
    knowledgeDocs: [
      {
        title: 'Room Categories, Tariffs & Dining',
        content:
          'Heritage Courtyard Room: ₹8,500/night + taxes (includes buffet breakfast for 2 & evening folk music high-tea). Fateh Sagar Lake-View Suite: ₹14,500/night + taxes. Royal Pool Villa: ₹24,000/night + taxes. Check-in: 2:00 PM, Check-out: 11:00 AM. Udaipur Airport private sedan pickup: ₹1,800 one-way. Direct booking perk: 15% off rooftop Rajasthani & continental dining.'
      },
      {
        title: 'Destination Wedding & Corporate Retreats',
        content:
          '42 heritage rooms + 15,000 sq ft Lakefront Lawn. 2-Night All-Inclusive Destination Wedding for 100 guests (40 rooms, Mehndi, Sangeet, Wedding Gala & all meals): starts at ₹28 Lakhs + taxes. Free cancellation up to 7 days prior for individual bookings.'
      }
    ],
    leads: [
      { name: 'Ankur Khanna', phone: '+919825011801', temp: LeadTemperature.HOT, score: 91, need: '2-Night Lake-View Suite', budget: '₹29,000', timeline: 'Next Friday', summary: 'Anniversary getaway booking with airport pickup.' },
      { name: 'Meenakshi Singhal', phone: '+919825011802', temp: LeadTemperature.HOT, score: 95, need: 'Destination Wedding 120 pax', budget: '₹32 Lakhs', timeline: 'November', summary: 'Requested full banquet brochure and site recce.' },
      { name: 'Kunal Bhatia', phone: '+919825011803', temp: LeadTemperature.WARM, score: 72, need: 'Corporate offsite 25 rooms', budget: '₹4.5 Lakhs', timeline: 'Q1', summary: 'Checking conference hall AV capacity.' }
    ]
  },
  {
    slug: 'showcase-suryagrid-solar',
    orgName: 'SuryaGrid Solar Gujarat',
    industry: 'Solar Rooftop',
    ownerName: 'Jignesh Thakkar',
    ownerEmail: 'solar@demo.talknex.com',
    phone: '+91 98250 11009',
    planSlug: 'growth',
    walletInr: 9000,
    agentName: 'Kiran — SuryaGrid Solar Advisor',
    languagePrimary: 'gu-IN',
    supportedLanguages: ['gu-IN', 'hi-IN', 'en-IN'],
    voiceId: 'anushka',
    greetingMessage:
      'નમસ્તે! હું કિરણ બોલું છું SuryaGrid Solar Gujarat તરફથી. શું તમે PM સૂર્ય ઘર સબસિડી સાથે રૂફટોપ સોલર લગાવવા વિશે જાણવા માંગો છો?',
    systemPrompt:
      'You are Kiran, helpful Solar Rooftop Consultant at SuryaGrid Solar Gujarat. Speak fluently in Gujarati, Hindi, or English matching the caller. Quote exact 3kW/5kW/10kW pricing, ₹78,000 PM Surya Ghar central subsidy, payback period, and book a free roof survey.',
    sampleQuestions: [
      '3 kW aur 5 kW solar system ki kimat aur subsidy ketli male chhe?',
      'Monthly electricity bill ma ketli bachat thay chhe?',
      'Free roof survey mate engineer kyare aavi shake?'
    ],
    knowledgeDocs: [
      {
        title: 'PM Surya Ghar Rooftop Pricing & Subsidy 2026',
        content:
          'Tier-1 Mono PERC / TOPCon Bifacial panels (25-year performance warranty) + 10-year inverter warranty. 3 kW Residential System: Gross ₹1,98,000 minus ₹78,000 PM Surya Ghar DBT subsidy = Net ₹1,20,000 (generates ~360 units/mo, saves ₹3,000–₹3,500/mo). 5 kW System: Gross ₹3,05,000 minus ₹78,000 subsidy = Net ₹2,27,000 (saves ~₹5,500/mo). 10 kW Commercial/Bungalow System: ₹5,40,000 (net ₹4,62,000 residential). Zero-cost EMI & SBI Surya Loan at 7% p.a.'
      },
      {
        title: 'DISCOM Net Metering & Installation Timeline',
        content:
          'Complete DISCOM approval (UGVCL, MGVCL, DGVCL, PGVCL, Torrent Power) handled end-to-end by SuryaGrid. Installation completed in 5–7 working days after approval; free roof shadow survey within 48 hours.'
      }
    ],
    leads: [
      { name: 'Bhaveshbhai Modi', phone: '+919825011901', temp: LeadTemperature.HOT, score: 94, need: '5 kW Bungalow Solar', budget: '₹2.27L net', timeline: 'This week survey', summary: 'Torrent Power customer in Ahmedabad with ₹6,000/mo bill.' },
      { name: 'Kantilal Patel', phone: '+919825011902', temp: LeadTemperature.HOT, score: 88, need: '3 kW PM Surya Ghar', budget: '₹1.20L net', timeline: 'Immediate', summary: 'Booked engineer roof inspection for Thursday 4 PM.' },
      { name: 'Parul Shah', phone: '+919825011903', temp: LeadTemperature.WARM, score: 73, need: '10 kW Factory roof', budget: '₹5.40L', timeline: 'Next month', summary: 'Asked about accelerated depreciation tax benefit.' }
    ]
  },
  {
    slug: 'showcase-horizon-holidays',
    orgName: 'Horizon Holidays India',
    industry: 'Travel & Visa',
    ownerName: 'Rhea Kapoor',
    ownerEmail: 'travel@demo.talknex.com',
    phone: '+91 98250 11010',
    planSlug: 'starter',
    walletInr: 7500,
    agentName: 'Neha — Horizon Holiday Planner',
    languagePrimary: 'en-IN',
    supportedLanguages: ['en-IN', 'hi-IN'],
    voiceId: 'anushka',
    greetingMessage:
      'Hi! This is Neha from Horizon Holidays India. Are you planning an international trip to Dubai, Bali, Thailand, or Europe?',
    systemPrompt:
      'You are Neha, friendly International Travel Consultant at Horizon Holidays India. Share verified package prices, inclusions, visa timelines, and EMI options from the Knowledge Base, and capture travel dates, departure city, and passenger count.',
    sampleQuestions: [
      'Dubai 5 nights couple package ka price aur visa kitne din mein milta hai?',
      'Bali honeymoon package mein flights aur resort included hai kya?',
      'Booking ke liye advance kitna dena hota hai?'
    ],
    knowledgeDocs: [
      {
        title: 'International Holiday Packages 2026 (Ex-Mumbai/Delhi/Ahmedabad)',
        content:
          'Dubai 5N/6D Package: ₹54,999 per person (4-star hotel, daily breakfast, Burj Khalifa 124th floor, Desert Safari BBQ, Dhow Cruise, Dubai e-Visa & airport transfers; flights optional/bundle ₹22K). Bali 6N/7D Luxury Pool Villa: ₹62,500 per person (Ubud + Seminyak, Nusa Penida day tour, floating breakfast, Visa-on-Arrival). Thailand (Phuket + Krabi) 5N/6D: ₹41,999 per person (visa-free for Indian passports). Europe 9N/10D (Paris + Switzerland): ₹1,68,000 per person.'
      },
      {
        title: 'Visa Processing & Flexible Payment Terms',
        content:
          'Dubai e-Visa approved in 3–4 working days (passport copy + photo). Schengen Visa takes 15–20 working days with full documentation support. Lock any package with 25% booking advance; 0% EMI up to 6 months available.'
      }
    ],
    leads: [
      { name: 'Siddharth & Aditi', phone: '+919825012001', temp: LeadTemperature.HOT, score: 92, need: 'Bali 6N Honeymoon', budget: '₹1.25 Lakhs', timeline: 'Next month', summary: 'Requested private pool villa itinerary on WhatsApp.' },
      { name: 'Mohit Agarwal', phone: '+919825012002', temp: LeadTemperature.HOT, score: 86, need: 'Dubai Family (4 pax)', budget: '₹2.20 Lakhs', timeline: 'School vacation', summary: 'Needs Ahmedabad direct flights + Dubai e-Visa.' },
      { name: 'Shraddha Menon', phone: '+919825012003', temp: LeadTemperature.WARM, score: 68, need: 'Europe 10D Group', budget: '₹3.36 Lakhs', timeline: 'May', summary: 'Checking Schengen visa appointment slots.' }
    ]
  },
  {
    slug: 'showcase-pulsefit-gym',
    orgName: 'PulseFit Wellness Studio',
    industry: 'Gym & Wellness',
    ownerName: 'Kabir Bedi',
    ownerEmail: 'fitness@demo.talknex.com',
    phone: '+91 98250 11011',
    planSlug: 'starter',
    walletInr: 5500,
    agentName: 'Arjun — PulseFit Membership Coach',
    languagePrimary: 'hi-IN',
    supportedLanguages: ['hi-IN', 'en-IN'],
    voiceId: 'abhilash',
    greetingMessage:
      'Hey! Main Arjun bol raha hoon PulseFit Wellness Studio se. Kya aap hamare gym membership plans ya free 1-day trial pass ke baare mein janna chahenge?',
    systemPrompt:
      'You are Arjun, energetic Fitness Advisor at PulseFit Wellness Studio. Share membership prices, personal training packages, group classes (Zumba, Yoga, Strength), and timings from the Knowledge Base, and book a complimentary 1-day trial pass + InBody composition scan.',
    sampleQuestions: [
      'Annual aur quarterly gym membership ki fees kitni hai?',
      'Personal trainer aur diet plan ka extra charge kitna hai?',
      'Kya ladies-only batch aur free trial pass milta hai?'
    ],
    knowledgeDocs: [
      {
        title: 'PulseFit Memberships, PT & Group Classes',
        content:
          'Studio Hours: 5:30 AM to 10:30 PM daily (Sundays 7:00 AM–2:00 PM). Memberships (includes cardio, strength zone, steam, locker, Zumba & Power Yoga): Monthly ₹2,800; Quarterly ₹6,999; Half-Yearly ₹11,999; Annual ₹17,999 (plus 1 month freeze option). Personal Training (12 sessions + customized Indian diet chart): ₹8,500/month. Dedicated Women-Only Strength & Zumba Hour: 11:00 AM–1:00 PM Mon–Sat.'
      },
      {
        title: 'Complimentary Trial & Onboarding',
        content:
          'Every new visitor gets a FREE 1-Day Studio Pass + complimentary InBody BCA muscle/fat analysis report (worth ₹800). Zero joining fee if enrolled within 48 hours of trial.'
      }
    ],
    leads: [
      { name: 'Rohan Kulkarni', phone: '+919825012101', temp: LeadTemperature.HOT, score: 89, need: 'Annual + PT', budget: '₹26,500', timeline: 'Tomorrow 7 AM trial', summary: 'Booked morning trial + InBody assessment.' },
      { name: 'Tanvi Joshi', phone: '+919825012102', temp: LeadTemperature.HOT, score: 83, need: 'Women-only Zumba', budget: '₹6,999 Qtr', timeline: 'Monday start', summary: 'Interested in 11 AM ladies batch.' },
      { name: 'Amitabh Roy', phone: '+919825012103', temp: LeadTemperature.WARM, score: 65, need: 'Quarterly plan', budget: '₹6,999', timeline: 'Next week', summary: 'Checking steam & parking availability.' }
    ]
  },
  {
    slug: 'showcase-rankup-academy',
    orgName: 'RankUp JEE & NEET Academy',
    industry: 'Coaching & EdTech',
    ownerName: 'Prof. Ashwin Verma',
    ownerEmail: 'edtech@demo.talknex.com',
    phone: '+91 98250 11012',
    planSlug: 'growth',
    walletInr: 10500,
    agentName: 'Shruti — RankUp Academic Counselor',
    languagePrimary: 'hi-IN',
    supportedLanguages: ['hi-IN', 'en-IN'],
    voiceId: 'anushka',
    greetingMessage:
      'नमस्ते! मैं श्रुति बोल रही हूँ RankUp JEE & NEET Academy से। आप Class 11-12 Foundation या Dropper Target Batch के बारे में जानना चाहते हैं?',
    systemPrompt:
      'You are Shruti, supportive Academic Counselor at RankUp JEE & NEET Academy. Answer students and parents clearly about JEE/NEET batch fees, scholarship test dates, hostel/hybrid live classes, and free demo lectures from the Knowledge Base.',
    sampleQuestions: [
      '2-year JEE aur NEET offline batch ki fees aur EMI option kya hai?',
      'RankUp Scholarship Test kab hai aur kitni scholarship milti hai?',
      'Kya recorded backup classes aur doubt counter milta hai?'
    ],
    knowledgeDocs: [
      {
        title: 'JEE / NEET Classroom & Hybrid Batches 2026-27',
        content:
          '2-Year Integrated JEE / NEET Classroom Batch (Class 11 + 12): ₹1,15,000/year (includes printed modules, daily practice sheets, weekly CBT tests, recorded app backup, and 1-on-1 doubt counter). 1-Year Dropper / Target Batch: ₹92,000. Live Online Interactive Batch: ₹38,000/year. No-cost 6-month EMI available.'
      },
      {
        title: 'RankUp National Scholarship Test (RNST) & Free Demo',
        content:
          'RNST conducted every Sunday (online & center) — top scorers unlock 20% to 90% tuition fee scholarship. Students can attend 3 FREE live demo classes with IIT/AIIMS faculty before enrolling. Separate AC boys/girls hostel tie-ups at ₹11,500/month with mess.'
      }
    ],
    leads: [
      { name: 'Aryan Mishra', phone: '+919825012201', temp: LeadTemperature.HOT, score: 93, need: '2-Year JEE Classroom', budget: '₹1.15L/yr', timeline: 'Sunday RNST test', summary: 'Registered for Sunday scholarship test & Physics demo.' },
      { name: 'Dr. Kavita (Parent)', phone: '+919825012202', temp: LeadTemperature.HOT, score: 88, need: 'NEET Target Batch', budget: '₹92,000', timeline: 'Immediate', summary: 'Enquired about girls hostel safety and doubt faculty.' },
      { name: 'Sahil Tiwari', phone: '+919825012203', temp: LeadTemperature.WARM, score: 71, need: 'Online Live NEET', budget: '₹38,000', timeline: 'Next month', summary: 'Comparing hybrid app features.' }
    ]
  },
  {
    slug: 'showcase-mehta-ca-firm',
    orgName: 'Mehta & Associates Chartered Accountants',
    industry: 'CA & Tax Firm',
    ownerName: 'CA Harsh Mehta',
    ownerEmail: 'cafirm@demo.talknex.com',
    phone: '+91 98250 11013',
    planSlug: 'starter',
    walletInr: 6500,
    agentName: 'Siddharth — Mehta CA Advisory Desk',
    languagePrimary: 'en-IN',
    supportedLanguages: ['en-IN', 'gu-IN', 'hi-IN'],
    voiceId: 'abhilash',
    greetingMessage:
      'Hello! You have reached Mehta & Associates Chartered Accountants. Are you calling regarding Private Limited registration, GST filing, or Income Tax advisory?',
    systemPrompt:
      'You are Siddharth, professional Client Intake Coordinator at Mehta & Associates CA Firm. Share transparent fixed-fee compliance packages (Pvt Ltd/LLP incorporation, monthly GST, ITR, ROC audit) from the Knowledge Base and schedule a 20-minute partner consultation.',
    sampleQuestions: [
      'Private Limited company registration ka total cost aur timeline kya hai?',
      'Monthly GST filing aur accounting retainer kitne se start hota hai?',
      'ITR filing aur startup DPIIT registration mein aap help karte hain?'
    ],
    knowledgeDocs: [
      {
        title: 'Company Incorporation & Startup Compliance Packages',
        content:
          'Private Limited Company Registration (2 Directors, DSC, DIN, MOA/AOA, PAN, TAN, Certificate of Incorporation): ₹9,999 all-inclusive (govt fees at actuals, 7–10 working days). LLP Registration: ₹7,499. Startup India DPIIT Recognition + MSME Udyam: ₹3,500. Trademark Registration (1 class): ₹2,499 professional fee + ₹4,500 govt fee (MSME).'
      },
      {
        title: 'Monthly GST, Accounting & Income Tax Retainers',
        content:
          'Monthly GST Returns (GSTR-1 + GSTR-3B + reconciliation): starts at ₹2,000/month. Full Startup Accounting + GST + TDS + ROC Annual Compliance Retainer: ₹7,500/month. Individual ITR-1/ITR-4 filing: ₹1,500; Capital Gains/F&O ITR-2/3: ₹3,500. Partner consultations available Mon–Sat 10:30 AM–6:30 PM.'
      }
    ],
    leads: [
      { name: 'Pranav Desai', phone: '+919825012301', temp: LeadTemperature.HOT, score: 91, need: 'Pvt Ltd + DPIIT', budget: '₹13,500', timeline: 'This week', summary: 'SaaS founder launching new Pvt Ltd, booked partner call.' },
      { name: 'Neha Chokshi', phone: '+919825012302', temp: LeadTemperature.HOT, score: 85, need: 'Monthly GST + Accounting', budget: '₹7,500/mo', timeline: 'Next month', summary: 'D2C brand switching CA for automated GST reconciliation.' },
      { name: 'Rakesh Soni', phone: '+919825012303', temp: LeadTemperature.WARM, score: 69, need: 'ITR Capital Gains', budget: '₹3,500', timeline: 'Before July', summary: 'Asked about equity & F&O audit threshold.' }
    ]
  },
  {
    slug: 'showcase-shreeji-polymers',
    orgName: 'Shreeji Industrial Polymers',
    industry: 'B2B Manufacturing',
    ownerName: 'Maheshbhai Patel',
    ownerEmail: 'manufacturing@demo.talknex.com',
    phone: '+91 98250 11014',
    planSlug: 'business',
    walletInr: 18000,
    agentName: 'Rajesh — Shreeji B2B Trade Desk',
    languagePrimary: 'hi-IN',
    supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN'],
    voiceId: 'abhilash',
    greetingMessage:
      'नमस्ते! मैं राजेश बोल रहा हूँ Shreeji Industrial Polymers Gujarat से। क्या आप HDPE/PP granules के bulk rate, MOQ या dispatch status के बारे में पूछना चाहते हैं?',
    systemPrompt:
      'You are Rajesh, B2B Trade & Dispatch Coordinator at Shreeji Industrial Polymers (GIDC Ankleshwar, Gujarat). Share verified ex-factory prices per kg, MOQ tonnage, credit terms, and pan-India truck dispatch schedules from the Knowledge Base.',
    sampleQuestions: [
      'HDPE blow moulding aur PP injection grade ka ex-factory rate kya hai?',
      'Minimum order quantity (MOQ) aur credit terms kya hain?',
      'Ankleshwar plant se Maharashtra aur Delhi dispatch kitne din mein hota hai?'
    ],
    knowledgeDocs: [
      {
        title: 'Polymer Grades, Ex-Factory Rates & MOQ (GIDC Ankleshwar)',
        content:
          'Plant: Plot 412, GIDC Industrial Estate, Ankleshwar, Gujarat. Virgin HDPE Blow Moulding Grade: ₹104/kg + 18% GST. PP Injection Moulding Grade (MFI 12): ₹101/kg + GST. Reprocessed Natural HDPE Granules: ₹78/kg + GST. Standard MOQ: 1 Metric Ton (40 bags × 25 kg); Full Truck Load (9 MT / 16 MT) gets ₹2/kg volume rebate. ISO 9001:2015 certified with lab COA on every batch.'
      },
      {
        title: 'B2B Payment Terms & Pan-India Dispatch',
        content:
          'First 2 orders: 100% advance RTGS/NEFT against proforma invoice. Approved repeat dealers: 15–30 days credit with PDC/BG. Dispatch SLA: Same-day loading for orders before 2 PM; transit 1 day Gujarat/Maharashtra, 3 days Delhi NCR/South India.'
      }
    ],
    leads: [
      { name: 'Suresh Jindal (Packaging)', phone: '+919825012401', temp: LeadTemperature.HOT, score: 93, need: '16 MT HDPE FTL', budget: '₹16.3 Lakhs', timeline: 'Immediate dispatch', summary: 'Requested proforma invoice and COA lab certificate.' },
      { name: 'Kishorebhai Vaghela', phone: '+919825012402', temp: LeadTemperature.HOT, score: 86, need: '5 MT PP Injection', budget: '₹5.05 Lakhs', timeline: 'This Friday', summary: 'Existing Gujarat buyer checking volume rebate.' },
      { name: 'Anil Sharma', phone: '+919825012403', temp: LeadTemperature.WARM, score: 72, need: 'North India Dealership', budget: 'Monthly 20 MT', timeline: 'Next quarter', summary: 'Scheduled factory director meeting.' }
    ]
  },
  {
    slug: 'showcase-swiftline-cargo',
    orgName: 'SwiftLine Express Cargo',
    industry: 'Logistics & Courier',
    ownerName: 'Gautam Deshpande',
    ownerEmail: 'logistics@demo.talknex.com',
    phone: '+91 98250 11015',
    planSlug: 'business',
    walletInr: 16500,
    agentName: 'Pooja — SwiftLine Dispatch Desk',
    languagePrimary: 'hi-IN',
    supportedLanguages: ['hi-IN', 'en-IN'],
    voiceId: 'anushka',
    greetingMessage:
      'नमस्ते! मैं पूजा बोल रही हूँ SwiftLine Express Cargo से। क्या आपको पार्सल पिकअप बुक करना है, B2B कार्गो रेट जानना है या शिपमेंट ट्रैक करना है?',
    systemPrompt:
      'You are Pooja, efficient Logistics Coordinator at SwiftLine Express Cargo. Quote verified surface & air freight slabs, volumetric weight rules, COD remittance cycle, and doorstep pickup slots from the Knowledge Base.',
    sampleQuestions: [
      'Mumbai se Delhi 50 kg B2B surface aur air cargo ka rate kya hai?',
      'D2C sellers ke liye COD remittance kitne din mein milta hai?',
      'Aaj shaam warehouse se pickup book ho sakta hai kya?'
    ],
    knowledgeDocs: [
      {
        title: 'SwiftLine B2B Surface, Air Freight & D2C Rates',
        content:
          'Coverage: 19,500+ Indian pin codes. B2B Surface Part-Truck Load (PTL, min 20 kg): ₹11/kg metro-to-metro (2–4 days transit). Express Air Cargo: ₹62/kg (next-day delivery across 35 airports). D2C E-commerce Parcels (500g slab): ₹44 local / ₹58 national. Volumetric divisor: L×W×H (cm) / 5000 (Air) or / 4500 (Surface). Docket charge ₹100 + 18% GST.'
      },
      {
        title: 'Pickup Booking, Insurance & COD Remittance',
        content:
          'Same-day doorstep pickup for bookings before 3:30 PM IST. D2C COD Remittance: T+2 working days direct NEFT to seller bank account (1.5% COD fee or min ₹30). Transit FOV insurance available at 0.2% of invoice value.'
      }
    ],
    leads: [
      { name: 'Farhan Shaikh (Apparel)', phone: '+919825012501', temp: LeadTemperature.HOT, score: 92, need: 'Daily 120 D2C parcels', budget: '₹1.8L/mo', timeline: 'Next Monday', summary: 'Switched for T+2 COD remittance & Shopify webhook.' },
      { name: 'Vikas Kulkarni', phone: '+919825012502', temp: LeadTemperature.HOT, score: 87, need: '350 kg Pune->Delhi PTL', budget: '₹4,600', timeline: 'Today 4 PM pickup', summary: 'Booked warehouse pickup with FOV insurance.' },
      { name: 'Ritu Bansal', phone: '+919825012503', temp: LeadTemperature.WARM, score: 70, need: 'Air Express Pharma', budget: '₹65,000/mo', timeline: 'Next month', summary: 'Asked about temperature-controlled air cargo.' }
    ]
  }
];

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

async function configureZeroCardFreeProviders() {
  const providerDefaults: Array<{
    adapterId: string;
    name: string;
    category: ProviderCategory;
    endpointUrl: string;
    unitType: string;
    creditLimitUnits: number;
    creditLimitInr: number;
    estimatedCostPerUnit: number;
    isDefault: boolean;
    priority: number;
    supportedModels: string[];
    supportedLanguages: string[];
  }> = [
    {
      adapterId: 'sarvam',
      name: 'Sarvam AI (Saarika / Saaras Indian STT)',
      category: ProviderCategory.STT,
      endpointUrl: 'https://api.sarvam.ai/speech-to-text',
      unitType: 'minutes',
      creditLimitUnits: 200,
      creditLimitInr: 100,
      estimatedCostPerUnit: 0.5,
      isDefault: true,
      priority: 1,
      supportedModels: ['saarika:v2.5', 'saaras:v2'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN', 'te-IN']
    },
    {
      adapterId: 'deepgram',
      name: 'Deepgram Nova-3 Streaming STT ($200 Free)',
      category: ProviderCategory.STT,
      endpointUrl: 'https://api.deepgram.com/v1/listen',
      unitType: 'minutes',
      creditLimitUnits: 25000,
      creditLimitInr: 18600,
      estimatedCostPerUnit: 0.7,
      isDefault: false,
      priority: 2,
      supportedModels: ['nova-3', 'nova-2'],
      supportedLanguages: ['en-IN', 'hi-IN', 'en-US']
    },
    {
      adapterId: 'groq_whisper',
      name: 'Groq Whisper Large v3 Turbo STT',
      category: ProviderCategory.STT,
      endpointUrl: 'https://api.groq.com/openai/v1/audio/transcriptions',
      unitType: 'minutes',
      creditLimitUnits: 3000,
      creditLimitInr: 0,
      estimatedCostPerUnit: 0.06,
      isDefault: false,
      priority: 3,
      supportedModels: ['whisper-large-v3-turbo'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN']
    },
    {
      adapterId: 'groq',
      name: 'Groq Ultra-Fast LLM (GPT-OSS 20B Free Tier)',
      category: ProviderCategory.LLM,
      endpointUrl: 'https://api.groq.com/openai/v1/chat/completions',
      unitType: 'tokens',
      creditLimitUnits: 5000000,
      creditLimitInr: 0,
      estimatedCostPerUnit: 0.00001,
      isDefault: true,
      priority: 1,
      supportedModels: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN', 'te-IN']
    },
    {
      adapterId: 'gemini_flash',
      name: 'Google Gemini 2.5 Flash',
      category: ProviderCategory.LLM,
      endpointUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
      unitType: 'tokens',
      creditLimitUnits: 5000000,
      creditLimitInr: 465,
      estimatedCostPerUnit: 0.00004,
      isDefault: false,
      priority: 2,
      supportedModels: ['gemini-2.5-flash'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN', 'te-IN']
    },
    {
      adapterId: 'openai_gpt4o_mini',
      name: 'OpenAI GPT-4o-mini',
      category: ProviderCategory.LLM,
      endpointUrl: 'https://api.openai.com/v1/chat/completions',
      unitType: 'tokens',
      creditLimitUnits: 5000000,
      creditLimitInr: 465,
      estimatedCostPerUnit: 0.00002,
      isDefault: false,
      priority: 3,
      supportedModels: ['gpt-4o-mini'],
      supportedLanguages: ['en-IN', 'hi-IN', 'gu-IN']
    },
    {
      adapterId: 'edge_neural',
      name: 'Indian Neural Voice TTS (Built-in Free)',
      category: ProviderCategory.TTS,
      endpointUrl: 'https://speech.platform.bing.com',
      unitType: 'characters',
      creditLimitUnits: 0,
      creditLimitInr: 0,
      estimatedCostPerUnit: 0,
      isDefault: true,
      priority: 1,
      supportedModels: ['hi-IN-SwaraNeural', 'gu-IN-DhwaniNeural', 'en-IN-NeerjaNeural'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN', 'te-IN']
    },
    {
      adapterId: 'sarvam_bulbul',
      name: 'Sarvam Bulbul Native Indian TTS (₹100 Free)',
      category: ProviderCategory.TTS,
      endpointUrl: 'https://api.sarvam.ai/text-to-speech',
      unitType: 'characters',
      creditLimitUnits: 50000,
      creditLimitInr: 100,
      estimatedCostPerUnit: 0.002,
      isDefault: false,
      priority: 2,
      supportedModels: ['bulbul:v2'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN', 'te-IN']
    },
    {
      adapterId: 'azure_neural',
      name: 'Azure AI Speech Neural TTS (500K Free Chars/Mo)',
      category: ProviderCategory.TTS,
      endpointUrl: 'https://centralindia.tts.speech.microsoft.com/cognitiveservices/v1',
      unitType: 'characters',
      creditLimitUnits: 500000,
      creditLimitInr: 0,
      estimatedCostPerUnit: 0.0014,
      isDefault: false,
      priority: 2,
      supportedModels: ['hi-IN-SwaraNeural', 'gu-IN-DhwaniNeural', 'en-IN-NeerjaNeural'],
      supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN', 'te-IN']
    },
    {
      adapterId: 'cartesia',
      name: 'Cartesia Sonic Ultra-Low Latency TTS',
      category: ProviderCategory.TTS,
      endpointUrl: 'https://api.cartesia.ai/tts/bytes',
      unitType: 'characters',
      creditLimitUnits: 100000,
      creditLimitInr: 465,
      estimatedCostPerUnit: 0.0033,
      isDefault: false,
      priority: 3,
      supportedModels: ['sonic-2'],
      supportedLanguages: ['en-IN', 'hi-IN']
    }
  ];

  for (const prov of providerDefaults) {
    const existing = await prisma.aiProvider.findUnique({ where: { adapterId: prov.adapterId } });
    if (existing) {
      await prisma.aiProvider.update({
        where: { id: existing.id },
        data: {
          accountEmail: existing.accountEmail || PROVIDER_ACCOUNT_EMAIL,
          unitType: prov.unitType,
          supportedModels: prov.supportedModels,
          creditLimitUnits: existing.creditLimitUnits > 0 ? existing.creditLimitUnits : prov.creditLimitUnits,
          creditLimitInr: existing.creditLimitInr > 0 ? existing.creditLimitInr : prov.creditLimitInr,
          estimatedCostPerUnit: prov.estimatedCostPerUnit,
          autoFailover: true
        }
      });
    } else {
      await prisma.aiProvider.create({
        data: {
          name: prov.name,
          category: prov.category,
          adapterId: prov.adapterId,
          endpointUrl: prov.endpointUrl,
          apiKeyMasked: 'env:NOT_SET',
          accountEmail: PROVIDER_ACCOUNT_EMAIL,
          unitType: prov.unitType,
          creditLimitUnits: prov.creditLimitUnits,
          usedUnits: 0,
          creditLimitInr: prov.creditLimitInr,
          usedCostInr: 0,
          isDefault: prov.isDefault,
          autoFailover: true,
          supportedModels: prov.supportedModels,
          supportedLanguages: prov.supportedLanguages,
          status: ProviderHealthStatus.HEALTHY,
          priority: prov.priority,
          latencyMs: 140,
          isActive: true
        }
      });
    }
  }

  // Ensure exactly one default per category if none set yet
  for (const cat of [ProviderCategory.STT, ProviderCategory.LLM, ProviderCategory.TTS]) {
    const hasDefault = await prisma.aiProvider.findFirst({ where: { category: cat, isDefault: true } });
    if (!hasDefault) {
      const first = await prisma.aiProvider.findFirst({
        where: { category: cat, isActive: true },
        orderBy: { priority: 'asc' }
      });
      if (first) {
        await prisma.aiProvider.update({ where: { id: first.id }, data: { isDefault: true } });
      }
    }
  }
}

async function main() {
  console.log('Seeding TalkNex 15-Industry Live Voice Showcase + Free-Tier Provider Vault...');
  await configureZeroCardFreeProviders();

  const passwordHash = await argon2.hash(DEMO_PASSWORD, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1
  });

  const plans = await prisma.pricingPlan.findMany({ where: { isActive: true } });
  const planBySlug = new Map(plans.map((p) => [p.slug, p]));
  const fallbackPlan = plans[0];

  const sttProv = await prisma.aiProvider.findFirst({ where: { category: ProviderCategory.STT, isDefault: true } });
  const llmProv = await prisma.aiProvider.findFirst({ where: { category: ProviderCategory.LLM, isDefault: true } });
  const ttsProv = await prisma.aiProvider.findFirst({ where: { category: ProviderCategory.TTS, isDefault: true } });

  let createdAgents = 0;
  let createdDocs = 0;
  let createdCalls = 0;

  for (const def of SHOWCASE_INDUSTRIES) {
    const plan = planBySlug.get(def.planSlug) || fallbackPlan;

    // 1. Organization
    const org = await prisma.organization.upsert({
      where: { slug: def.slug },
      update: {
        name: def.orgName,
        industry: def.industry,
        phone: def.phone,
        status: OrganizationStatus.ACTIVE,
        planId: plan?.id ?? null
      },
      create: {
        name: def.orgName,
        slug: def.slug,
        businessEmail: def.ownerEmail,
        phone: def.phone,
        industry: def.industry,
        status: OrganizationStatus.ACTIVE,
        planId: plan?.id ?? null,
        walletBalancePaise: BigInt(def.walletInr) * 100n,
        reservedPaise: 0n
      }
    });

    // 2. Owner User + Membership
    const owner = await prisma.user.upsert({
      where: { email: def.ownerEmail },
      update: { name: def.ownerName, isActive: true, passwordHash },
      create: {
        email: def.ownerEmail,
        name: def.ownerName,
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

    // 3. Subscription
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
            currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
            autoRenew: true
          }
        });
      }
    }

    // 4. Trained Voice Agent (Public Showcase Enabled)
    let agent = await prisma.voiceAgent.findFirst({
      where: { organizationId: org.id, name: def.agentName }
    });
    if (!agent) {
      agent = await prisma.voiceAgent.create({
        data: {
          organizationId: org.id,
          name: def.agentName,
          industry: def.industry,
          languagePrimary: def.languagePrimary,
          supportedLanguages: def.supportedLanguages,
          systemPrompt: def.systemPrompt,
          greetingMessage: def.greetingMessage,
          sttProvider: sttProv?.adapterId || 'sarvam',
          llmProvider: llmProv?.adapterId || 'groq',
          ttsProvider: ttsProv?.adapterId || 'sarvam_bulbul',
          voiceId: def.voiceId,
          creditMultiplierBps: 100,
          allowWhatsAppTransfer: true,
          isPublicShowcase: true,
          sampleQuestions: def.sampleQuestions,
          isActive: true
        }
      });
      createdAgents += 1;
    } else {
      agent = await prisma.voiceAgent.update({
        where: { id: agent.id },
        data: {
          systemPrompt: def.systemPrompt,
          greetingMessage: def.greetingMessage,
          isPublicShowcase: true,
          sampleQuestions: def.sampleQuestions,
          supportedLanguages: def.supportedLanguages
        }
      });
    }

    // 5. Grounded Knowledge Documents & Indexed Chunks
    for (const docDef of def.knowledgeDocs) {
      const existingDoc = await prisma.knowledgeDocument.findFirst({
        where: { organizationId: org.id, title: docDef.title }
      });
      if (!existingDoc) {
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
            metadata: { industry: def.industry, [DEMO_SEED_MARKER_KEY]: true }
          }
        });
        const vec = buildDeterministicVectorLiteral(docDef.content);
        await prisma.$executeRawUnsafe(
          `UPDATE knowledge_chunks SET embedding = $1::vector WHERE id = $2`,
          vec,
          chunk.id
        );
        createdDocs += 1;
      }
    }

    // 6. Campaign, Leads & Historical Calls
    let campaign = await prisma.campaign.findFirst({ where: { organizationId: org.id } });
    if (!campaign) {
      campaign = await prisma.campaign.create({
        data: {
          organizationId: org.id,
          agentId: agent.id,
          name: `${def.industry} Live Outreach Campaign`,
          channel: VoiceChannel.WEB_WEBRTC,
          status: CampaignStatus.RUNNING,
          totalLeads: def.leads.length,
          completedLeads: 2
        }
      });
    }

    for (let idx = 0; idx < def.leads.length; idx += 1) {
      const l = def.leads[idx];
      const existingLead = await prisma.campaignLead.findFirst({
        where: { organizationId: org.id, phoneNumber: l.phone }
      });
      if (!existingLead) {
        const cLead = await prisma.campaignLead.create({
          data: {
            organizationId: org.id,
            campaignId: campaign.id,
            name: l.name,
            phoneNumber: l.phone,
            email: `${def.slug.replace('showcase-', '')}.lead${idx + 1}${DEMO_LEAD_EMAIL_SUFFIX}`,
            status: idx < 2 ? CampaignLeadStatus.COMPLETED : CampaignLeadStatus.PENDING,
            attempts: idx < 2 ? 1 : 0
          }
        });

        if (idx < 2) {
          const durationSec = 55 + idx * 24;
          const call = await prisma.callRecord.create({
            data: {
              organizationId: org.id,
              userId: owner.id,
              callerLabel: `${owner.name} (${owner.email})`,
              agentId: agent.id,
              campaignId: campaign.id,
              campaignLeadId: cLead.id,
              livekitRoomName: `showcase-${def.slug}-${idx + 1}`,
              callerNumber: l.phone,
              agentName: agent.name,
              direction: 'outbound',
              channel: VoiceChannel.WEB_WEBRTC,
              durationSeconds: durationSec,
              status: CallStatus.COMPLETED,
              sttProvider: agent.sttProvider,
              llmProvider: agent.llmProvider,
              ttsProvider: agent.ttsProvider,
              amdResult: 'HUMAN',
              endedReason: 'COMPLETED',
              latencyP50Ms: 380 + idx * 35,
              costPaise: BigInt(Math.round((durationSec / 60) * 115)),
              billedPaise: BigInt(Math.round((durationSec / 60) * 320)),
              startedAt: new Date(Date.now() - (idx + 1) * 3600 * 1000),
              endedAt: new Date(Date.now() - (idx + 1) * 3600 * 1000 + durationSec * 1000)
            }
          });

          await prisma.callTranscriptTurn.createMany({
            data: [
              {
                callRecordId: call.id,
                organizationId: org.id,
                turnIndex: 1,
                speaker: 'AGENT',
                text: def.greetingMessage,
                language: def.languagePrimary,
                ttsTtfbMs: 115
              },
              {
                callRecordId: call.id,
                organizationId: org.id,
                turnIndex: 2,
                speaker: 'USER',
                text: def.sampleQuestions[idx % def.sampleQuestions.length],
                language: def.languagePrimary,
                vadMs: 60,
                sttMs: 125
              },
              {
                callRecordId: call.id,
                organizationId: org.id,
                turnIndex: 3,
                speaker: 'AGENT',
                text: `Thank you ${l.name}! ${l.summary} I have shared the complete details and booked your preferred follow-up slot.`,
                language: def.languagePrimary,
                ragMs: 22,
                llmTtftMs: 145,
                ttsTtfbMs: 110
              }
            ]
          });

          await prisma.leadQualification.create({
            data: {
              organizationId: org.id,
              callRecordId: call.id,
              campaignLeadId: cLead.id,
              temperature: l.temp,
              score: l.score,
              budget: l.budget,
              authority: 'Decision Maker',
              need: l.need,
              timeline: l.timeline,
              languageDetected: def.languagePrimary.split('-')[0],
              summary: l.summary,
              nextAction: 'Follow up with WhatsApp brochure & confirmed slot',
              extractedData: { industry: def.industry, [DEMO_SEED_MARKER_KEY]: true },
              crmSyncStatus: 'SYNCED'
            }
          });
          createdCalls += 1;
        }
      }
    }
  }

  // Ensure Live Voice Studio navigation link exists in HEADER
  const existingNav = await prisma.navigationItem.findFirst({
    where: { href: '/demo-studio' }
  });
  if (!existingNav) {
    await prisma.navigationItem.create({
      data: {
        label: 'Live Voice Studio',
        href: '/demo-studio',
        menuLocation: 'HEADER',
        orderIndex: 2,
        isActive: true
      }
    });
  }

  console.log('✓ 15-Industry Showcase seeded successfully!', {
    industries: SHOWCASE_INDUSTRIES.length,
    newAgents: createdAgents,
    newKnowledgeDocs: createdDocs,
    newCalls: createdCalls,
    ownerPassword: DEMO_PASSWORD
  });
}

main()
  .catch((e) => {
    console.error('Error seeding 15-industry showcase:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
