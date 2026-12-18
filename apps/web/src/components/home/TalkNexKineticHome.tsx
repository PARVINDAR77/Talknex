'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import type { PricingPlanModel } from '@talknex/shared';
import { api, type DemoAvailabilityResponse } from '../../services/api';
import { VoiceCallWidget } from '../voice/VoiceCallWidget';
import './talknex-home.css';

interface TalkNexKineticHomeProps {
  initialPlans: PricingPlanModel[];
  demoAvailability: DemoAvailabilityResponse;
}

interface SampleCallSpec {
  k: string;
  k2: string;
  s: string;
  a: string;
  t: string;
  who: string;
  sub: string;
  lang: string;
  m: string[];
  ok: string;
}

const TICK_ITEMS = [
  'Under 500 ms replies',
  'Hindi, Gujarati, English, Hinglish',
  'Phone and WhatsApp voice',
  'Live human handover',
  'Shopify and WooCommerce lookups',
  'Calls 9 am to 9 pm IST',
  'DND numbers skipped'
];

const SAMPLE_CALLS: SampleCallSpec[] = [
  {
    k: '#F8B51A',
    k2: '#B97E05',
    s: '#1B1547',
    a: '#F8B51A',
    t: '10:42',
    who: 'City Clinic',
    sub: 'Incoming, Hindi',
    lang: 'hi-IN',
    m: [
      'Kal clinic khula hai?',
      '*Ji haan, subah 10 se shaam 7 baje tak. Appointment book kar doon?',
      'Haan, 11 baje'
    ],
    ok: 'Answered from your documents'
  },
  {
    k: '#EE4B2B',
    k2: '#9E2A12',
    s: '#17132A',
    a: '#FF9C82',
    t: '16:08',
    who: 'New lead',
    sub: 'Outgoing, Hinglish',
    lang: 'hi-IN',
    m: [
      '*Aap 2 BHK dekh rahe hain ya 3?',
      '3 BHK, budget 90 lakh tak',
      '*Site visit kab kar sakte hain?'
    ],
    ok: 'Budget ₹90L, sent to CRM'
  },
  {
    k: '#F3EEE4',
    k2: '#B9B0A0',
    s: '#073D2B',
    a: '#5FE39B',
    t: '18:25',
    who: 'Priya S.',
    sub: 'WhatsApp voice, English',
    lang: 'en-IN',
    m: [
      'Can I come in on Saturday?',
      '*11:30 am is open. Shall I confirm it?',
      'Yes please'
    ],
    ok: 'Booked: Saturday, 11:30 am'
  },
  {
    k: '#12A866',
    k2: '#08613A',
    s: '#2A1152',
    a: '#F8B51A',
    t: '11:00',
    who: 'EMI reminder',
    sub: 'Outgoing, Gujarati',
    lang: 'gu-IN',
    m: [
      '*તમારો હપ્તો 5 તારીખે છે.',
      'હું કાલે ભરીશ',
      '*સરસ, કાલે 11 વાગ્યે યાદ કરાવીશ.'
    ],
    ok: 'Callback set: tomorrow, 11 am'
  }
];

const HERO_CALL: SampleCallSpec = {
  k: '#12A866',
  k2: '#08613A',
  s: '#1B1547',
  a: '#F8B51A',
  t: '09:30',
  who: 'Emperor Nexus',
  sub: 'On a call',
  lang: 'en-IN',
  m: [
    'Hello, kya aap abhi open hain?',
    '*Ji haan! Main aapki kaise madad kar sakti hoon?',
    'I want to book a visit',
    '*Sure. Saturday 11 am or 4 pm?'
  ],
  ok: 'Switched from Hindi to English'
};

const SPEC_ROWS: [string, string][] = [
  ['Reply time', 'under 500 ms'],
  ['Languages', '12+ Indian'],
  ['Phone lines', 'in and out'],
  ['WhatsApp calls', 'up to 120 at once'],
  ['Calling hours', '9 am to 9 pm IST'],
  ['Learns from', 'PDF, DOCX, URL'],
  ['Connects to', 'any REST API'],
  ['Handover', 'live, to a human']
];

const PANELS = [
  {
    c: 'var(--violet)',
    w: '#A79DF7',
    t: '#fff',
    word: 'Answer',
    label: ['24/7', 'receptionist'],
    say: 'Every inbound call picked up at once. FAQs answered, tickets raised, and people passed to a human when they need one.'
  },
  {
    c: 'var(--plum)',
    w: 'var(--peri)',
    t: '#fff',
    word: 'Qualify',
    label: ['Outbound', 'sales'],
    say: 'Upload a CSV and go. Emperor Nexus calls each lead, scores budget, authority, need and timeline, then sends it to your CRM.'
  },
  {
    c: 'var(--coral)',
    w: '#FFC4AE',
    t: 'var(--ink)',
    word: 'Booking',
    label: ['Appointments', 'on WhatsApp'],
    say: 'Site visits, demos and check-ups booked mid-call, by phone or on a WhatsApp voice call.'
  },
  {
    c: 'var(--mari)',
    w: 'var(--cream)',
    t: 'var(--ink)',
    word: 'Remind',
    label: ['Payments and', 'renewals'],
    say: 'EMI, fee and renewal reminders in the language your customer speaks, with callbacks logged for later.'
  }
];

const FEATURE_STRIPES = [
  {
    c: 'var(--cream)',
    w: 'var(--coral)',
    t: 'var(--ink)',
    title: 'Switches language',
    body: 'Hindi to English to Gujarati in one call, if that is how your customer talks.'
  },
  {
    c: 'var(--mari)',
    w: 'var(--plum)',
    t: 'var(--ink)',
    title: 'Looks things up live',
    body: 'Order status, stock, slots. Emperor Nexus calls Shopify, WooCommerce, your CRM or any REST API while the customer is on the line.'
  },
  {
    c: 'var(--violet)',
    w: 'var(--mari)',
    t: 'var(--cream)',
    title: 'Knows your business',
    body: 'Upload PDFs, DOCX files, FAQs or links. Answers come from your documents, not guesswork.'
  },
  {
    c: 'var(--coral)',
    w: 'var(--cream)',
    t: 'var(--ink)',
    title: 'Scores every lead',
    body: 'Budget, authority, need and timeline pulled from the call, with a summary and a bilingual transcript.'
  },
  {
    c: 'var(--plum)',
    w: 'var(--peri)',
    t: 'var(--cream)',
    title: 'Hands over live',
    body: 'Phone calls transfer to your team. WhatsApp calls open in your inbox, so a person can take over in the browser.'
  },
  {
    c: 'var(--peri)',
    w: 'var(--cream)',
    t: 'var(--ink)',
    title: 'Plays by the rules',
    body: 'Calls only between 9 am and 9 pm IST, with DND and opt-out numbers filtered before dialling.'
  }
];

const SAMPLE_DECK = [
  {
    c: 'var(--coral)',
    t: 'var(--ink)',
    g: 'var(--plum)',
    gt: 'var(--cream)',
    code: 'RE',
    title: 'Real estate',
    badge: 'Site visit booked',
    dur: '1:42',
    lines: [
      { speaker: 'Caller', text: 'Is the 3 BHK in Bopal still available?' },
      { speaker: 'Emperor Nexus', text: 'Yes, two are left on the 7th floor. Would Sunday at 4 suit you for a visit?' }
    ]
  },
  {
    c: 'var(--mari)',
    t: 'var(--ink)',
    g: 'var(--coral)',
    gt: 'var(--ink)',
    code: 'D2C',
    title: 'Online store',
    badge: 'COD order confirmed',
    dur: '0:38',
    lines: [
      { speaker: 'Emperor Nexus', text: 'Aapka order ₹1,249 ka hai, cash on delivery. Confirm kar doon?' },
      { speaker: 'Caller', text: 'Haan, par address change karna hai.' }
    ]
  },
  {
    c: 'var(--violet)',
    t: 'var(--cream)',
    g: 'var(--mari)',
    gt: 'var(--ink)',
    code: 'ED',
    title: 'Coaching centre',
    badge: 'Demo class booked',
    dur: '2:05',
    lines: [
      { speaker: 'Caller', text: 'My daughter is in class 10. Do you have weekend batches?' },
      { speaker: 'Emperor Nexus', text: 'We do, Saturday and Sunday mornings. Shall I book a free demo class?' }
    ]
  },
  {
    c: 'var(--plum)',
    t: 'var(--cream)',
    g: 'var(--peri)',
    gt: 'var(--ink)',
    code: 'FN',
    title: 'Loan servicing',
    badge: 'Sent to a human',
    dur: '1:16',
    lines: [
      { speaker: 'Caller', text: 'I want to change my EMI date.' },
      { speaker: 'Emperor Nexus', text: 'I can note that. Let me connect you to someone who can approve it now.' }
    ]
  }
];

const MAIN_TILES = [
  {
    key: 're',
    title: 'Real estate',
    desc: 'Site visits, project enquiries and lead scoring',
    c: 'var(--coral)',
    t: 'var(--ink)',
    img: '/images/home/tile-re.webp',
    href: '/use-cases/real-estate'
  },
  {
    key: 'store',
    title: 'Online stores',
    desc: 'COD confirmation, order tracking, failed deliveries',
    c: 'var(--mari)',
    t: 'var(--ink)',
    img: '/images/home/tile-store.webp',
    href: '/use-cases/ecommerce'
  },
  {
    key: 'clinic',
    title: 'Clinics',
    desc: 'Appointments, report follow-ups and reminders',
    c: 'var(--green)',
    t: '#fff',
    img: '/images/home/tile-clinic.webp',
    href: '/use-cases/healthcare'
  },
  {
    key: 'edu',
    title: 'Education',
    desc: 'Admissions, demo classes and fee reminders',
    c: 'var(--peri)',
    t: 'var(--ink)',
    img: '/images/home/tile-edu.webp',
    href: '/use-cases/education'
  }
];

const MORE_INDUSTRIES = [
  { title: 'BFSI and collections', desc: 'EMI reminders, loan pre-qualification, policy renewals', c: 'var(--violet)', t: 'var(--cream)', href: '/demo-studio' },
  { title: 'Automotive', desc: 'Test drive and service booking', c: 'var(--mari)', t: 'var(--ink)', href: '/use-cases/automotive' },
  { title: 'Hospitality', desc: 'Table and room enquiries', c: 'var(--coral)', t: 'var(--ink)', href: '/use-cases/hospitality' },
  { title: 'Travel', desc: 'Trip enquiries and callbacks', c: 'var(--peri)', t: 'var(--ink)', href: '/demo-studio' },
  { title: 'Logistics', desc: 'Delivery updates and rescheduling', c: 'var(--green)', t: '#fff', href: '/demo-studio' },
  { title: 'Manufacturing', desc: 'Dealer and order enquiries', c: 'var(--mari)', t: 'var(--ink)', href: '/use-cases/manufacturing' },
  { title: 'Recruitment', desc: 'Candidate screening calls', c: 'var(--violet)', t: 'var(--cream)', href: '/demo-studio' },
  { title: 'B2B SaaS sales', desc: 'Lead qualification and demo booking', c: 'var(--coral)', t: 'var(--ink)', href: '/demo-studio' }
];

const PLAN_VISUAL_META: Record<
  string,
  {
    c: string;
    t: string;
    concurrency: string;
    highlights: string[];
    badge?: string;
  }
> = {
  starter: {
    c: 'var(--peri)',
    t: 'var(--ink)',
    concurrency: '5',
    highlights: [
      'Hindi and English',
      'Inbound and outbound phone calls',
      'FAQ and text knowledge base',
      'Recording and transcripts'
    ]
  },
  growth: {
    c: 'var(--mari)',
    t: 'var(--ink)',
    concurrency: '20',
    badge: 'Most popular',
    highlights: [
      '8 languages',
      'WhatsApp voice calls',
      'PDF and URL knowledge base',
      'Lead scoring, CRM push and booking',
      'Live human transfer'
    ]
  },
  business: {
    c: 'var(--coral)',
    t: 'var(--ink)',
    concurrency: '50',
    highlights: [
      'All 12+ Indian languages',
      'Everything in Growth',
      'Custom webhooks and team roles',
      'Priority support'
    ]
  },
  scale: {
    c: 'var(--violet)',
    t: 'var(--cream)',
    concurrency: '150',
    highlights: [
      'All 12+ Indian languages',
      'Everything in Business',
      '24/7 priority SLA'
    ]
  }
};

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount);
}

function SplitLines({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.map((line, li) => (
        <span className="ln" aria-hidden="true" key={li}>
          {[...line].map((ch, ci) =>
            ch === ' ' ? (
              ' '
            ) : (
              <span className="ch" key={ci}>
                {ch}
              </span>
            )
          )}
        </span>
      ))}
    </>
  );
}

function TalkNexLogoSvg({ stroke: _stroke = '#0BA86B' }: { stroke?: string }) {
  return (
    <img
      src="/images/brand-icon.svg"
      alt=""
      aria-hidden="true"
      className="brand-ico"
    />
  );
}

function PhoneScreen({
  call,
  isSamplePlaying = false,
  extraClass = '',
  styleOverride
}: {
  call: SampleCallSpec;
  isSamplePlaying?: boolean;
  extraClass?: string;
  styleOverride?: React.CSSProperties;
}) {
  return (
    <div className={`scr ${extraClass}`.trim()} style={styleOverride}>
      <VoiceCallWidget
        variant="phone"
        phoneMeta={{
          time: call.t,
          who: call.who,
          sub: call.sub,
          sampleMessages: call.m,
          sampleOk: call.ok,
          isSamplePlaying
        }}
      />
    </div>
  );
}

function PhoneBack() {
  return (
    <div className="bk">
      <div className="scr spec-scr">
        <div className="st">
          <span>10:42</span>
          <svg viewBox="0 0 60 16">
            <path d="M0 11h3v4H0zM5 8h3v7H5zM10 5h3v10h-3zM15 1h3v14h-3z" />
            <path
              d="M28 2h22a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H28a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4zm0 1.5A2.5 2.5 0 0 0 25.5 6v4a2.5 2.5 0 0 0 2.5 2.5h22a2.5 2.5 0 0 0 2.5-2.5V6A2.5 2.5 0 0 0 50 3.5zM56 6c2 .5 2 3.5 0 4z"
              fillRule="evenodd"
            />
            <rect x="27" y="5" width="18" height="6" rx="1.5" />
          </svg>
        </div>
        <div className="spec">
          <div className="spec-head">
            <h3>What’s inside</h3>
            <span className="spec-pill">Live specs</span>
          </div>
          <ul className="spec-grid">
            {SPEC_ROWS.map(([k, v]) => (
              <li key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </li>
            ))}
          </ul>
        </div>
        <div className="mk">
          <span className="mk-brand">
            <TalkNexLogoSvg stroke="#0BA86B" />
            <span>Emperor Nexus</span>
          </span>
          <span className="mk-tag">TRAI Ready</span>
        </div>
      </div>
      <i className="gl" />
    </div>
  );
}

export function TalkNexKineticHome({
  initialPlans,
  demoAvailability
}: TalkNexKineticHomeProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  const [yearly, setYearly] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [playingPanel, setPlayingPanel] = useState<number | null>(null);

  // Demo booking modal state (wired to POST /api/v1/demo-bookings)
  const defaultDate =
    demoAvailability?.availableDates?.[0]?.date ||
    new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const defaultTime = demoAvailability?.availableDates?.[0]?.slots?.[0] || '11:00 AM';

  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formCompany, setFormCompany] = useState('');
  const [formIndustry, setFormIndustry] = useState('Answering inbound calls');
  const [formDate, setFormDate] = useState(defaultDate);
  const [formTime, setFormTime] = useState(defaultTime);
  const [formNote, setFormNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formStatus, setFormStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const availableSlotsForDate =
    demoAvailability?.availableDates?.find((d) => d.date === formDate)?.slots || [
      '10:00 AM',
      '11:00 AM',
      '02:00 PM',
      '04:00 PM',
      '06:00 PM'
    ];

  // Filter live DB plans into the 4 standard tiers + Enterprise
  const standardPlans = initialPlans
    .filter((p) => p.slug !== 'enterprise' && p.monthlyPriceInr > 0)
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

  const openDemoModal = (preselectedTopic?: string) => {
    setFormStatus(null);
    if (preselectedTopic) setFormIndustry(preselectedTopic);
    dialogRef.current?.showModal();
    lenisRef.current?.stop();
  };

  const closeDemoModal = () => {
    dialogRef.current?.close();
    lenisRef.current?.start();
  };

  const scrollToSection = (e: React.MouseEvent<HTMLAnchorElement>, selector: string) => {
    const el = rootRef.current?.querySelector(selector) as HTMLElement | null;
    if (!el) return;
    e.preventDefault();
    setNavOpen(false);
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { duration: 1.5 });
    } else {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Replay animated transcript bubbles + speak sample call aloud
  const playSampleCall = (idx: number) => {
    const root = rootRef.current;
    if (!root) return;
    const panels = root.querySelectorAll('.pan');
    const phone = panels[idx]?.querySelector('.phone') as HTMLElement | null;
    if (phone) {
      phone.classList.remove('play');
      void phone.offsetWidth;
      phone.classList.add('play');
    }

    if (playingPanel === idx) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setPlayingPanel(null);
      return;
    }

    setPlayingPanel(idx);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const spec = SAMPLE_CALLS[idx];
      // Delay speak slightly so Chrome's cancel() event does not abort the new utterances
      window.setTimeout(() => {
        const voices = window.speechSynthesis.getVoices();
        const preferredVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith(spec.lang.toLowerCase().slice(0, 2))) ||
          voices.find((v) => v.lang.toLowerCase().includes('in')) ||
          null;

        spec.m.forEach((rawLine, lineIdx) => {
          const isAi = rawLine.startsWith('*');
          const text = isAi ? rawLine.slice(1) : rawLine;
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = spec.lang;
          if (preferredVoice) utter.voice = preferredVoice;
          utter.rate = isAi ? 1.05 : 0.96;
          utter.pitch = isAi ? 1.08 : 0.92;
          if (lineIdx === spec.m.length - 1) {
            utter.onend = () => setPlayingPanel((cur) => (cur === idx ? null : cur));
            utter.onerror = (ev) => {
              if (ev.error !== 'canceled' && ev.error !== 'interrupted') {
                setPlayingPanel((cur) => (cur === idx ? null : cur));
              }
            };
          }
          window.speechSynthesis.speak(utter);
        });
      }, 60);
    }
  };

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormStatus(null);
    try {
      const res = await api.submitDemoBooking({
        name: formName.trim(),
        email: formEmail.trim(),
        phone: formPhone.trim(),
        company: formCompany.trim(),
        industry: formIndustry,
        preferredDate: formDate,
        preferredTime: formTime,
        timeZone: 'Asia/Kolkata',
        requirements: formNote.trim() || `Requested demo for ${formIndustry}`,
        consent: true
      });
      const bookingId = res?.data?.id || res?.id;
      setFormStatus({
        type: 'ok',
        text: bookingId
          ? `Demo confirmed for ${formDate} at ${formTime} IST (Ref: ${String(bookingId).slice(0, 8)}). We’ll call you shortly!`
          : `Demo confirmed for ${formDate} at ${formTime} IST. Our team will reach out shortly!`
      });
      setFormName('');
      setFormEmail('');
      setFormPhone('');
      setFormCompany('');
      setFormNote('');
    } catch (err: any) {
      setFormStatus({
        type: 'err',
        text: err?.message || 'Could not submit demo request. Please check your details and try again.'
      });
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const container = rootRef.current;
    if (!container) return;

    const html = document.documentElement;
    const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = container) =>
      r.querySelector(s) as T | null;
    const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = container) =>
      Array.from(r.querySelectorAll(s)) as T[];

    const small = () => window.innerWidth <= 760 || window.innerWidth <= window.innerHeight;
    const fit = () => {
      $$('[data-fit]').forEach((w) => {
        const l = $('.ln', w);
        if (!l) return;
        w.style.fontSize = '100px';
        l.style.display = 'inline-block';
        const b = l.getBoundingClientRect().width || 1;
        w.style.fontSize =
          Math.min(
            ((window.innerWidth * (small() ? 0.94 : 0.9)) / b) * 100,
            window.innerHeight * (small() ? 0.3 : 0.74)
          ) + 'px';
        l.style.display = '';
      });
    };

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      const sheet = $('#sheet');
      const specs = $('#specs');
      const flip = $('#flip');
      const industries = $('#industries');
      if (sheet && specs) {
        sheet.append(specs);
        specs.style.top = '0';
      }
      if (flip && industries) {
        flip.style.position = 'relative';
        flip.append(industries);
        industries.style.top = '0';
      }
      fit();
      document.fonts?.ready.then(fit);
      window.addEventListener('resize', fit);
      return () => {
        window.removeEventListener('resize', fit);
      };
    }

    html.classList.add('tk-mo');
    if (!window.location.hash) {
      html.classList.add('tk-loading');
    }

    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });

    const lenis = new Lenis({ lerp: 0.11 });
    lenisRef.current = lenis;
    const onLenisScroll = () => ScrollTrigger.update();
    lenis.on('scroll', onLenisScroll);
    const rafCb = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(rafCb);
    gsap.ticker.lagSmoothing(0);

    let preloaderTicker: (() => void) | null = null;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    let lastWidth = window.innerWidth;

    const ctx = gsap.context(() => {
      fit();

      // Hero pointer tilt
      const hx = gsap.quickTo('#nex .in', 'x', { duration: 0.9 });
      const ry = gsap.quickTo('#nex .in', 'rotationY', { duration: 0.9 });
      const rx = gsap.quickTo('#nex .in', 'rotationX', { duration: 0.9 });

      const onPointerMove = (e: PointerEvent) => {
        if (window.scrollY > window.innerHeight) return;
        const x = (e.clientX / window.innerWidth) * 2 - 1;
        const y = (e.clientY / window.innerHeight) * 2 - 1;
        hx(x * 14);
        ry(x * 16);
        rx(-y * 7);
      };
      window.addEventListener('pointermove', onPointerMove, { passive: true });

      gsap
        .timeline({
          scrollTrigger: { trigger: '#work', start: 'top bottom', end: 'top top', scrub: true }
        })
        .to('.dim', { opacity: 0.4, ease: 'none' }, 0)
        .to('#hero h1', { yPercent: -12, ease: 'none' }, 0);

      // Four job panels + 3D phone flip + spec sheet
      const P = $$('.pan').map((p) => ({
        el: p,
        ch: $$('.ch', p),
        w: $('.word', p)!,
        ph: $('.phone', p)!,
        lab: $('.lab', p)!,
        d: $('.disc', p)!,
        s: $('.say', p)!
      }));
      const col = ['#3D22D6', '#2A1152', '#EE4B2B', '#F8B51A'];
      const H = () => window.innerHeight;
      const W = () => window.innerWidth;

      // Lock initial hidden & off-screen states so inactive panels/phones never bleed or stack
      gsap.set([P[1].el, P[2].el, P[3].el], { autoAlpha: 0 });
      gsap.set(P[1].ch, { yPercent: -115 });
      gsap.set(P[2].ch, { yPercent: 115 });
      gsap.set(P[1].ph, { y: () => -H() * 1.1, x: () => -W() * 0.14, rotation: 88, rotationY: -40 });
      gsap.set(P[2].ph, { y: () => H() * 1.1, x: () => W() * 0.16, rotation: -80, rotationY: 40 });
      gsap.set(P[3].ph, { x: () => -Math.max(W() * 0.9, H() * 0.8), rotation: -120 });
      gsap.set(P[3].w, { x: () => -W() * 1.1 });
      gsap.set([P[1].lab, P[1].d, P[2].lab, P[2].d, P[3].lab, P[3].d], { scale: 0 });
      gsap.set([P[1].s, P[2].s, P[3].s], { opacity: 0, y: 24 });

      const T = gsap.timeline({
        defaults: { ease: 'power2.inOut' },
        scrollTrigger: {
          trigger: '#work',
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.7,
          invalidateOnRefresh: true
        }
      });

      const leave = (a: (typeof P)[0], time: number) => {
        T.to([a.lab, a.d], { scale: 0, duration: 0.3, ease: 'power2.in' }, time - 0.1).to(
          a.s,
          { opacity: 0, y: -20, duration: 0.25 },
          time
        );
      };
      const come = (b: (typeof P)[0], time: number) => {
        T.fromTo(
          [b.lab, b.d],
          { scale: 0 },
          { scale: 1, duration: 0.4, ease: 'back.out(1.7)', stagger: 0.08, immediateRender: false },
          time + 0.85
        ).fromTo(
          b.s,
          { opacity: 0, y: 24 },
          { opacity: 1, y: 0, duration: 0.3, immediateRender: false },
          time + 0.75
        );
      };

      let t = 0.5;
      leave(P[0], t);
      T.to('#stage', { backgroundColor: col[1], duration: 1 }, t)
        .to(P[0].ch, { yPercent: 115, duration: 0.5, stagger: 0.045, ease: 'power2.in' }, t)
        .to(
          P[0].ph,
          { y: () => H() * 1.1, x: () => W() * 0.16, rotation: -62, rotationY: 40, duration: 0.7, ease: 'power2.in' },
          t
        )
        .set(P[0].el, { autoAlpha: 0 }, t + 0.72)
        .set(P[1].el, { autoAlpha: 1 }, t + 0.35)
        .fromTo(
          P[1].ph,
          { y: () => -H() * 1.1, x: () => -W() * 0.14, rotation: 88, rotationY: -40 },
          { y: 0, x: 0, rotation: 0, rotationY: 0, duration: 0.85, ease: 'power2.out', immediateRender: false },
          t + 0.35
        )
        .fromTo(
          P[1].ch,
          { yPercent: -115 },
          { yPercent: 0, duration: 0.5, stagger: 0.045, ease: 'power2.out', immediateRender: false },
          t + 0.5
        );
      come(P[1], t);
      t += 1.8;

      leave(P[1], t);
      T.to('#stage', { backgroundColor: col[2], duration: 1 }, t)
        .to(P[1].ch, { yPercent: -115, duration: 0.5, stagger: 0.045, ease: 'power2.in' }, t)
        .to(
          P[1].ph,
          { y: () => -H() * 1.1, x: () => -W() * 0.18, rotation: 70, duration: 0.7, ease: 'power2.in' },
          t
        )
        .set(P[1].el, { autoAlpha: 0 }, t + 0.72)
        .set(P[2].el, { autoAlpha: 1 }, t + 0.35)
        .fromTo(
          P[2].ph,
          { y: () => H() * 1.1, x: () => W() * 0.16, rotation: -80, rotationY: 40 },
          { y: 0, x: 0, rotation: 0, rotationY: 0, duration: 0.85, ease: 'power2.out', immediateRender: false },
          t + 0.35
        )
        .fromTo(
          P[2].ch,
          { yPercent: 115 },
          { yPercent: 0, duration: 0.5, stagger: 0.045, ease: 'power2.out', immediateRender: false },
          t + 0.5
        );
      come(P[2], t);
      t += 1.8;

      leave(P[2], t);
      T.to('#stage', { backgroundColor: col[3], duration: 1 }, t)
        .to(P[2].w, { x: () => W() * 1.1, duration: 0.9, ease: 'power2.in' }, t)
        .to(P[2].ph, { x: () => Math.max(W() * 0.9, H() * 0.8), rotation: 120, duration: 0.8, ease: 'power2.in' }, t)
        .set(P[2].el, { autoAlpha: 0 }, t + 0.9)
        .set(P[3].el, { autoAlpha: 1 }, t + 0.35)
        .fromTo(
          P[3].ph,
          { x: () => -Math.max(W() * 0.9, H() * 0.8), rotation: -120 },
          { x: 0, rotation: 0, duration: 0.85, ease: 'power2.out', immediateRender: false },
          t + 0.35
        )
        .fromTo(
          P[3].w,
          { x: () => -W() * 1.1 },
          { x: 0, duration: 0.85, ease: 'power2.out', immediateRender: false },
          t + 0.4
        );
      come(P[3], t);
      t += 1.8;

      leave(P[3], t);
      const F = $$('.ft');
      const n = F.length;
      const peek = (i: number) => (small() ? 100 : 100 - (n - i) * 4.2);

      T.to(P[3].ch, { yPercent: -115, duration: 0.5, stagger: 0.045, ease: 'power2.in' }, t)
        .to(P[3].ph, { rotationY: 180, duration: 1.3 }, t + 0.25)
        .fromTo(P[3].ph, { '--g': '100%' } as any, { '--g': '30%', duration: 1.8, ease: 'none' } as any, t + 0.25)
        .fromTo('#sheet', { yPercent: 100 }, { yPercent: 0, duration: 0.9 }, t + 0.4)
        .fromTo('.lead .ch', { yPercent: 115 }, { yPercent: 0, duration: 0.4, stagger: 0.025, ease: 'power2.out' }, t + 1.15)
        .fromTo('.lead .tag', { scaleX: 0 }, { scaleX: 1, transformOrigin: '0 50%', duration: 0.3 }, t + 1.5)
        .fromTo('.lead p', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.3 }, t + 1.5);

      T.to(
        P[3].ph,
        {
          scale: () => (small() ? (window.innerWidth < 520 ? 0.35 : 0.44) : 1),
          x: () => {
            if (!small()) return 0;
            const s = window.innerWidth < 520 ? 0.35 : 0.44;
            return W() / 2 - 14 - (P[3].ph.offsetWidth * s) / 2;
          },
          y: () => {
            if (!small()) return 0;
            const s = window.innerWidth < 520 ? 0.35 : 0.44;
            return 84 + (P[3].ph.offsetHeight * s) / 2 - P[3].ph.offsetTop - P[3].ph.offsetHeight / 2;
          },
          duration: 0.6
        },
        t + 0.75
      );

      T.fromTo(
        F,
        { xPercent: (i) => 100 + i * 8 },
        { xPercent: (i) => (i ? peek(i) : 0), duration: 0.6, ease: 'power2.out' },
        t + 1.5
      );
      const f0 = t + 2.1;
      F.forEach((f, i) => {
        if (i) {
          const inner = $('div', f);
          T.to(f, { xPercent: 0, duration: 0.65 }, f0 + 0.45 + (i - 1) * 1.05);
          if (inner) {
            T.fromTo(inner, { opacity: 0, x: 50 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power2.out' }, f0 + 0.85 + (i - 1) * 1.05);
          }
        }
      });
      T.to({}, { duration: 0.35 });
      const specsSpot = $('#specs');
      if (specsSpot) {
        specsSpot.style.top = `calc((100% - 100vh) * ${((f0 + 0.1) / T.duration()).toFixed(4)})`;
      }

      // Language ring + stacked call deck -> 3D flip -> industries
      const rc = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const R = 0.85 * Math.max(w, h);
        const q = R * 0.855;
        const a = h * (small() ? 0.22 : 0.42);
        const b = w * (small() ? 0.24 : 0.16);
        const d = Math.hypot(a, b);
        const tt = Math.sqrt(Math.max(0, q * q - (d * d) / 4));
        return [b / 2 + (tt * a) / d - w / 2, a / 2 + (tt * b) / d - R];
      };

      gsap
        .timeline({
          scrollTrigger: { trigger: '#calls', start: 'top bottom', end: 'top top', scrub: 0.5, invalidateOnRefresh: true }
        })
        .fromTo('.ring', { y: '8vh', x: 0 }, { y: () => rc()[1], x: () => rc()[0], ease: 'power1.in' }, 0);

      gsap.to('#rg', {
        rotation: -110,
        svgOrigin: '1000 1000',
        ease: 'none',
        scrollTrigger: { trigger: '#calls', start: 'top bottom', end: 'bottom bottom', scrub: 0.8 }
      });

      const C = gsap.timeline({
        defaults: { ease: 'power2.out' },
        scrollTrigger: { trigger: '#calls', start: 'top top', end: 'bottom bottom', scrub: 0.7, invalidateOnRefresh: true }
      });
      const K = $$('.card');
      K.forEach((k, i) => {
        if (i) {
          C.fromTo(k, { y: () => H(), rotation: i % 2 ? 14 : -14 }, { y: 0, rotation: [0, 3, -3, 2][i], duration: 0.8 }, 0.3 + (i - 1)).to(
            K.slice(0, i),
            { rotation: (j) => (j % 2 ? 3 : -3) * (i % 2 ? 1 : -1), duration: 0.6 },
            0.5 + (i - 1)
          );
        }
      });

      const last = K[K.length - 1];
      const fl = $('#flip');
      const ex = $('#exp');
      const dk = $('#deck');
      const cs = $('#cs');
      const f1 = 3.35;
      const st = { b: -90, o: 0 };
      const mix = (a: number, b: number) => a + (b - a) * st.o;
      const paint = () => {
        if (!fl || !ex || !dk || !cs) return;
        const w = cs.clientWidth;
        const h = cs.clientHeight;
        const a = dk.offsetWidth;
        const b = dk.offsetHeight;
        const y = dk.offsetTop - h / 2;
        const k = Math.min(a / w, b / h);
        const on = C.time() >= f1 + 0.9;
        gsap.set(fl, {
          xPercent: -50,
          yPercent: -50,
          width: mix(a, w),
          height: mix(b, h),
          y: mix(y, 0),
          borderRadius: mix(10, 0),
          rotationY: st.b,
          transformPerspective: 1500,
          autoAlpha: on ? 1 : 0
        });
        gsap.set(ex, { xPercent: -50, yPercent: -50, width: w, height: h, scale: mix(k, 1) });
      };

      if (last) {
        gsap.set(last, { transformPerspective: 1500 });
        C.to(last, { rotation: 0, duration: 0.35, ease: 'power2.inOut' }, f1)
          .to(K.slice(0, -1), { rotation: 0, scale: 0.9, duration: 0.3, ease: 'power2.inOut' }, f1)
          .set(K.slice(0, -1), { autoAlpha: 0 }, f1 + 0.31)
          .to(last, { rotationY: 90, duration: 0.5, ease: 'back.in(1.3)' }, f1 + 0.4)
          .set(last, { autoAlpha: 0 }, f1 + 0.9)
          .fromTo(st, { b: -90 }, { b: 0, duration: 0.65, ease: 'back.out(1.5)', immediateRender: false }, f1 + 0.9)
          .fromTo(st, { o: 0 }, { o: 1, duration: 1, ease: 'power2.inOut', immediateRender: false }, f1 + 1.75)
          .to({}, { duration: 0.55 });
        C.eventCallback('onUpdate', paint);
        ScrollTrigger.addEventListener('refresh', paint);
        paint();
        const indSpot = $('#industries');
        if (indSpot) {
          indSpot.style.top = `calc((100% - 100vh) * ${((f1 + 2.85) / C.duration()).toFixed(4)})`;
        }
      }

      // Manifesto & more industries horizontal scroll
      gsap.fromTo(
        '.big.a',
        { x: () => window.innerWidth * 0.06 },
        {
          x: () => window.innerWidth * 0.94 - ($('.big.a')?.offsetWidth || 0),
          ease: 'none',
          scrollTrigger: { trigger: '#say', start: 'top bottom', end: 'bottom top', scrub: 0.6, invalidateOnRefresh: true }
        }
      );
      gsap.fromTo(
        '.big.b',
        { x: () => window.innerWidth * 0.9 - ($('.big.b')?.offsetWidth || 0) },
        {
          x: () => window.innerWidth * 0.04,
          ease: 'none',
          scrollTrigger: { trigger: '#say', start: 'top bottom', end: 'bottom top', scrub: 0.6, invalidateOnRefresh: true }
        }
      );
      gsap.fromTo(
        '#trk',
        { x: 0 },
        {
          x: () => window.innerWidth - ($('#trk')?.offsetWidth || window.innerWidth),
          ease: 'none',
          scrollTrigger: { trigger: '#more', start: 'top 75%', end: 'bottom 15%', scrub: 0.6, invalidateOnRefresh: true }
        }
      );

      // Two channels phone flip (Phone -> Green Back -> WhatsApp)
      const D = gsap.timeline({
        defaults: { ease: 'power2.inOut' },
        scrollTrigger: { trigger: '#two', start: 'top top', end: 'bottom bottom', scrub: 0.7, invalidateOnRefresh: true }
      });
      D.fromTo('#tp', { '--g': '100%' } as any, { '--g': '0%', duration: 1.5, ease: 'none' } as any, 0.2)
        .fromTo('#tp', { '--g': '100%' } as any, { '--g': '20%', duration: 1.5, ease: 'none', immediateRender: false } as any, 1.8)
        .fromTo('#tp', { rotationY: 0, rotation: -4 }, { rotationY: 180, rotation: 3, duration: 1 }, 0.4)
        .set('#tp .fr .scr:not(.b)', { autoAlpha: 0 }, 1.3)
        .set('#tp .fr .scr.b', { autoAlpha: 1 }, 1.3)
        .to(['.tc.p p', '.tc.p li'], { opacity: 0, y: -24, duration: 0.3, stagger: 0.04, ease: 'power2.in' }, 1.75)
        .to('.tc.p .ch', { yPercent: -115, duration: 0.4, stagger: 0.02, ease: 'power2.in' }, 1.75)
        .fromTo('.tc.w', { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.8 }, 1.9)
        .fromTo('#tp', { rotationY: 180, rotation: 3 }, { rotationY: 360, rotation: -3, duration: 1, immediateRender: false }, 1.9)
        .fromTo('.tc.w .ch', { yPercent: 115 }, { yPercent: 0, duration: 0.45, stagger: 0.025, ease: 'power2.out' }, 2.4)
        .fromTo(['.tc.w p', '.tc.w li'], { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.05, ease: 'power2.out' }, 2.6)
        .to({}, { duration: 0.5 });

      // Section headings rise letter by letter
      $$('#biz .sp,#trust .sp,#calls .sp,#pricing .sp,#demo .sp,footer .sp').forEach((h) => {
        gsap.from($$('.ch', h), {
          yPercent: 115,
          duration: 0.7,
          stagger: 0.028,
          ease: 'power3.out',
          scrollTrigger: { trigger: h, start: 'top 86%', toggleActions: 'play none none reverse' }
        });
      });

      // Preloader -> fold into nav
      const intro = () =>
        gsap
          .timeline()
          .from('#hero .hh .ch', { yPercent: 115, duration: 0.7, stagger: 0.03, ease: 'power3.out' }, 0)
          .from('.side,.tick', { opacity: 0, duration: 0.5 }, 0.6);

      if (html.classList.contains('tk-loading')) {
        const imgs = $$<HTMLImageElement>('img');
        const o = { v: 0 };
        let got = 0;
        const total = Math.max(imgs.length, 1);
        imgs.forEach((im) => {
          const done = () => got++;
          if (im.complete) done();
          else {
            im.onload = done;
            im.onerror = done;
          }
        });
        lenis.stop();
        gsap.set('#nex', { y: '75vh' });
        const t0 = performance.now();
        preloaderTicker = () => {
          const el = performance.now() - t0;
          const cap = Math.min(el / 1200, el > 4000 ? 1 : got / total);
          o.v += (cap * 100 - o.v) * 0.16;
          const pc = $('#pc');
          if (pc) pc.textContent = `${Math.round(o.v)}%`;
          if (o.v > 99.4) {
            if (preloaderTicker) gsap.ticker.remove(preloaderTicker);
            preloaderTicker = null;
            gsap
              .timeline({
                onComplete() {
                  html.classList.remove('tk-loading');
                  gsap.set('#nav,#pc', { clearProps: 'all' });
                  lenis.start();
                  ScrollTrigger.refresh();
                }
              })
              .to('#pc', { scale: 0, duration: 0.25 }, 0.15)
              .to('#nav', { height: 64, duration: 0.85, ease: 'power3.inOut' }, 0.35)
              .to('#nex', { y: 0, duration: 0.9, ease: 'power3.out' }, 0.7)
              .add(intro(), 0.95)
              .to('.nav .l,.nav .r', { autoAlpha: 1, duration: 0.35 }, 1.15);
          }
        };
        gsap.ticker.add(preloaderTicker);
      } else {
        intro();
      }

      document.fonts?.ready.then(() => {
        fit();
        ScrollTrigger.refresh();
      });

      const onResize = () => {
        if (small() && window.innerWidth === lastWidth) return;
        lastWidth = window.innerWidth;
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          fit();
          ScrollTrigger.refresh();
        }, 150);
      };
      window.addEventListener('resize', onResize);

      const onScrollToPhone = () => {
        const target = $('#work');
        if (!target) return;
        if (lenisRef.current) {
          lenisRef.current.scrollTo(target, { duration: 1.4 });
        } else {
          target.scrollIntoView({ behavior: 'smooth' });
        }
      };
      window.addEventListener('talknex:scroll-to-phone', onScrollToPhone);

      return () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('talknex:scroll-to-phone', onScrollToPhone);
        ScrollTrigger.removeEventListener('refresh', paint);
      };
    }, container);

    return () => {
      if (preloaderTicker) gsap.ticker.remove(preloaderTicker);
      if (resizeTimer) clearTimeout(resizeTimer);
      ctx.revert();
      gsap.ticker.remove(rafCb);
      lenis.off('scroll', onLenisScroll);
      lenis.destroy();
      lenisRef.current = null;
      html.classList.remove('tk-mo', 'tk-loading');
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return (
    <div className="tk-home" ref={rootRef}>
      {/* NAV (doubles as preloader) */}
      <header className={`nav${navOpen ? ' open' : ''}`} id="nav">
        <nav className="l" aria-label="Main">
          <a href="#work" onClick={(e) => scrollToSection(e, '#work')}>
            What it does
          </a>
          <a href="#specs" onClick={(e) => scrollToSection(e, '#specs')}>
            How it works
          </a>
          <a href="#industries" onClick={(e) => scrollToSection(e, '#industries')}>
            Industries
          </a>
          <a href="#pricing" onClick={(e) => scrollToSection(e, '#pricing')}>
            Pricing
          </a>
          <Link href="/demo-studio">Demo Studio</Link>
        </nav>

        <a
          className="logo"
          href="#top"
          aria-label="Emperor Nexus home"
          onClick={(e) => scrollToSection(e, '#top')}
        >
          <TalkNexLogoSvg />
          <span>Emperor Nexus</span>
        </a>

        <div className="r">
          <Link href="/login" className="btn-ghost">
            Log in
          </Link>
          <button type="button" className="btn" onClick={() => openDemoModal()}>
            Book a demo
          </button>
          <button
            type="button"
            id="mb"
            aria-label="Menu"
            aria-expanded={navOpen}
            onClick={() => setNavOpen((v) => !v)}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              stroke="#17132A"
              strokeWidth="2.6"
              strokeLinecap="round"
            >
              <path d="M4 8h16M4 16h16" />
            </svg>
          </button>
        </div>

        <div className="pc" id="pc" aria-hidden="true">
          0%
        </div>
      </header>

      <main id="top">
        <div className="cover">
          {/* HERO */}
          <section id="hero">
            <h1 className="sp hh" aria-label="Voice agents that pick up">
              <SplitLines lines={['Voice agents', 'that pick up']} />
            </h1>
            <div className="tick" aria-hidden="true" id="tick">
              {[0, 1, 2].map((rep) => (
                <div key={rep}>
                  {TICK_ITEMS.map((item) => (
                    <React.Fragment key={item}>
                      {item}
                      <b>●</b>
                    </React.Fragment>
                  ))}
                </div>
              ))}
            </div>

            <div className="nex" id="nex">
              <div className="in">
                <div
                  className="phone"
                  id="hp"
                  style={
                    {
                      '--a': HERO_CALL.a,
                      '--s': HERO_CALL.s,
                      '--g': '56%'
                    } as React.CSSProperties
                  }
                >
                  {[-8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map((z) => (
                    <i key={z} className="e" style={{ transform: `translateZ(${z}px)` }} />
                  ))}
                  <div className="fr">
                    <PhoneScreen call={HERO_CALL} />
                    <i className="gl" />
                  </div>
                </div>
              </div>
            </div>

            <p className="side a">
              AI agents for your phone lines and WhatsApp. They answer, sell, book and remind in
              12+ Indian languages.
            </p>
            <div className="side b">
              <Link href="/register" className="btn">
                Start free
              </Link>
              <button type="button" className="btn" onClick={() => openDemoModal()}>
                Book a demo
              </button>
            </div>
            <div className="dim" />
          </section>

          {/* FOUR JOBS + FLIP + SPECS */}
          <section id="work">
            <div id="stage">
              {PANELS.map((panel, idx) => {
                const c = SAMPLE_CALLS[idx];
                return (
                  <article
                    key={panel.word}
                    className="pan"
                    style={
                      {
                        '--c': panel.c,
                        '--w': panel.w,
                        '--t': panel.t
                      } as React.CSSProperties
                    }
                  >
                    <h2 className="word sp" data-fit="" aria-label={panel.word}>
                      <SplitLines lines={[panel.word]} />
                    </h2>
                    <div
                      className="phone"
                      style={
                        {
                          '--k': c.k,
                          '--k2': c.k2,
                          '--s': c.s,
                          '--a': c.a
                        } as React.CSSProperties
                      }
                    >
                      {[-8, -5, -2, 1, 4, 7].map((z) => (
                        <i key={z} className="e" style={{ transform: `translateZ(${z}px)` }} />
                      ))}
                      <div className="fr">
                        <PhoneScreen call={c} isSamplePlaying={playingPanel === idx} />
                        <i className="gl" />
                      </div>
                      {idx === 3 ? <PhoneBack /> : null}
                    </div>
                    <div className="lab">
                      {panel.label[0]}
                      <br />
                      {panel.label[1]}
                    </div>
                    <button
                      type="button"
                      className={`disc${playingPanel === idx ? ' is-speaking' : ''}`}
                      aria-label={`Play the ${c.who} sample call`}
                      onClick={() => playSampleCall(idx)}
                    >
                      {playingPanel === idx ? (
                        <>
                          Playing...
                          <br />
                          Tap to stop
                        </>
                      ) : (
                        <>
                          Play a
                          <br />
                          sample call
                        </>
                      )}
                    </button>
                    <p className="say">{panel.say}</p>
                  </article>
                );
              })}

              <div id="sheet">
                <div className="lead">
                  <h2 className="sp" aria-label="Sounds like a person">
                    <SplitLines lines={['Sounds', 'like a', 'person']} />
                  </h2>
                  <span className="tag">Runs like a system</span>
                  <p>
                    Emperor Nexus takes turns, stops when it is interrupted and switches language
                    mid-sentence. Behind the voice sit the controls a busy team needs.
                  </p>
                </div>

                {FEATURE_STRIPES.map((f) => (
                  <div
                    key={f.title}
                    className="ft"
                    style={
                      {
                        '--c': f.c,
                        '--w': f.w,
                        '--t': f.t
                      } as React.CSSProperties
                    }
                  >
                    <div>
                      <h3>{f.title}</h3>
                      <p>{f.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <i className="spot" id="specs" />
          </section>
        </div>

        {/* MANIFESTO */}
        <section id="say">
          <div className="big a" aria-hidden="true">
            Phones ring. Emperor Nexus talks.
          </div>
          <div className="big b" aria-hidden="true">
            Every caller gets a voice.
          </div>
          <div className="mf">
            <p>
              Busy line, lunch break, closed shop. Emperor Nexus answers when your team can’t, in the
              language your caller speaks.
            </p>
            <p>
              It looks up the order, books the visit, notes the lead, and passes the call to your
              team when a person is needed.
            </p>
          </div>
        </section>

        {/* TWO CHANNELS */}
        <section id="two">
          <div className="tw">
            <div className="tc p">
              <h2 className="sp" aria-label="Phone calls">
                <SplitLines lines={['Phone', 'calls']} />
              </h2>
              <p>Inbound and outbound calls on regular Indian mobile and landline numbers.</p>
              <ul>
                <li>
                  <span>Campaigns</span>
                  <b>CSV upload, retries, callbacks</b>
                </li>
                <li>
                  <span>Calling hours</span>
                  <b>9 am to 9 pm IST</b>
                </li>
                <li>
                  <span>Handover</span>
                  <b>Live transfer to your team</b>
                </li>
              </ul>
            </div>

            <div className="tc w">
              <h2 className="sp" aria-label="WhatsApp calls">
                <SplitLines lines={['WhatsApp', 'calls']} />
              </h2>
              <p>
                Voice calls inside WhatsApp Business, on their own line, separate from your phone
                calls.
              </p>
              <ul>
                <li>
                  <span>Capacity</span>
                  <b>Up to 120 calls at once</b>
                </li>
                <li>
                  <span>Plans</span>
                  <b>Growth and above</b>
                </li>
                <li>
                  <span>Handover</span>
                  <b>Take over in your browser inbox</b>
                </li>
              </ul>
            </div>

            <div
              className="phone tp"
              id="tp"
              aria-hidden="true"
              style={
                {
                  '--k': '#12A866',
                  '--k2': '#08613A',
                  '--a': '#F8B51A',
                  '--s': '#1B1547'
                } as React.CSSProperties
              }
            >
              {[-8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map((z) => (
                <i key={z} className="e" style={{ transform: `translateZ(${z}px)` }} />
              ))}
              <div className="fr">
                <PhoneScreen call={SAMPLE_CALLS[0]} />
                <PhoneScreen
                  call={SAMPLE_CALLS[2]}
                  extraClass="b"
                  styleOverride={{ '--s': '#073D2B', '--a': '#5FE39B' } as React.CSSProperties}
                />
                <i className="gl" />
              </div>
              <PhoneBack />
            </div>
          </div>
        </section>

        {/* SAMPLE CALLS -> INDUSTRIES */}
        <section id="calls">
          <div id="cs">
            <div className="ring" aria-hidden="true">
              <svg viewBox="0 0 2000 2000">
                <defs>
                  <path id="rp" d="M1000 112a888 888 0 1 1-.1 0" />
                </defs>
                <g id="rg">
                  <circle
                    cx="1000"
                    cy="1000"
                    r="920"
                    fill="none"
                    stroke="#F8B51A"
                    strokeWidth="130"
                  />
                  <text
                    fontFamily="var(--big)"
                    fontWeight="900"
                    fontSize="104"
                    fill="#2A1152"
                  >
                    <textPath href="#rp" textLength="5560">
                      ENGLISH • HINDI • GUJARATI • HINGLISH • MARATHI • TAMIL • TELUGU • KANNADA •
                      BENGALI • ENGLISH • HINDI •{' '}
                    </textPath>
                  </text>
                </g>
              </svg>
            </div>

            <div className="ch1">
              <h2 className="sp" aria-label="Hear how a call goes">
                <SplitLines lines={['Hear how', 'a call goes']} />
              </h2>
              <span className="tag">Sample conversations</span>
            </div>

            <div className="deck" id="deck">
              {SAMPLE_DECK.map((c) => (
                <article
                  key={c.title}
                  className="card"
                  style={
                    {
                      '--c': c.c,
                      '--t': c.t,
                      '--g': c.g,
                      '--gt': c.gt
                    } as React.CSSProperties
                  }
                >
                  <header>
                    <i>{c.code}</i>
                    <div>
                      <h3>{c.title}</h3>
                      <b>{c.badge}</b>
                    </div>
                    <span className="d">{c.dur} min</span>
                  </header>
                  {c.lines.map((line, idx) => (
                    <p key={idx}>
                      <b>{line.speaker}:</b> {line.text}
                    </p>
                  ))}
                </article>
              ))}
            </div>

            <div id="flip">
              <div id="exp">
                <h2>15 industries, ready to dial</h2>
                <p className="sub">
                  Start from a template, add your own documents and prices, and go live.
                </p>
                <div className="tiles" id="tiles">
                  {MAIN_TILES.map((tile) => (
                    <Link
                      key={tile.key}
                      href={tile.href}
                      style={{ '--c': tile.c, '--t': tile.t } as React.CSSProperties}
                    >
                      <div>
                        <h3>{tile.title}</h3>
                        <p>{tile.desc}</p>
                      </div>
                      <img src={tile.img} alt={tile.title} />
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <i className="spot" id="industries" />
        </section>

        {/* MORE INDUSTRIES */}
        <section id="more" aria-label="More industries">
          <div className="trk" id="trk">
            {MORE_INDUSTRIES.map((ind) => (
              <Link
                key={ind.title}
                href={ind.href}
                style={{ '--c': ind.c, '--t': ind.t } as React.CSSProperties}
              >
                <h3>{ind.title}</h3>
                <p>{ind.desc}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* BANNER */}
        <section id="biz">
          <div className="bz">
            <h2 className="sp" aria-label="Built for Indian businesses">
              <SplitLines lines={['Built for', 'Indian', 'businesses']} />
            </h2>
            <div>
              <ul>
                <li>Phone and WhatsApp calls answered 24/7</li>
                <li>Hindi, Gujarati and English from day one</li>
                <li>Leads qualified and appointments booked</li>
              </ul>
              <button type="button" className="btn" onClick={() => openDemoModal()}>
                Book a demo
              </button>
            </div>
          </div>
        </section>

        {/* PRICING (100% Live PostgreSQL Plans) */}
        <section id="pricing">
          <div className="ph">
            <h2 className="sp" aria-label="Pay by the minute">
              <SplitLines lines={['Pay by', 'the minute']} />
            </h2>
            <div className="tog" role="group" aria-label="Billing period">
              <button
                type="button"
                id="bm"
                aria-pressed={!yearly}
                onClick={() => setYearly(false)}
              >
                Monthly
              </button>
              <button
                type="button"
                id="by"
                aria-pressed={yearly}
                onClick={() => setYearly(true)}
              >
                Yearly, save 20%
              </button>
            </div>
          </div>

          <div className="plans" id="plans">
            {standardPlans.map((plan) => {
              const meta = PLAN_VISUAL_META[plan.slug] || {
                c: 'var(--peri)',
                t: 'var(--ink)',
                concurrency: '10',
                highlights: []
              };
              const price = yearly ? plan.yearlyPriceInr : plan.monthlyPriceInr;
              const ratePerMin =
                plan.callMinutesIncluded > 0
                  ? `₹${(plan.monthlyPriceInr / plan.callMinutesIncluded).toFixed(2)}`
                  : 'Custom';
              const agentsLabel =
                plan.voiceAgentsLimit >= 100 ? '100+' : String(plan.voiceAgentsLimit);

              return (
                <article
                  key={plan.id}
                  className="pl"
                  style={
                    {
                      '--c': meta.c,
                      '--t': meta.t,
                      ...(plan.isPopular ? { '--b': 'var(--ink)', '--bt': 'var(--cream)' } : {})
                    } as React.CSSProperties
                  }
                >
                  {plan.isPopular ? <span className="tag">Most popular</span> : null}
                  <h3>{plan.name}</h3>
                  <p className="for">{plan.tagline}</p>
                  <div className="p">₹{formatInr(price)}</div>
                  <div className="per">{yearly ? 'per year' : 'per month'}</div>
                  <dl>
                    <div>
                      <dt>Minutes a month</dt>
                      <dd>{formatInr(plan.callMinutesIncluded)}</dd>
                    </div>
                    <div>
                      <dt>Rate per minute</dt>
                      <dd>{ratePerMin}</dd>
                    </div>
                    <div>
                      <dt>Active agents</dt>
                      <dd>{agentsLabel}</dd>
                    </div>
                    <div>
                      <dt>Calls at once</dt>
                      <dd>{meta.concurrency}</dd>
                    </div>
                  </dl>
                  <ul>
                    {meta.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                  <Link
                    href={`/register?plan=${plan.slug}&billing=${yearly ? 'yearly' : 'monthly'}`}
                    className="btn"
                  >
                    Choose {plan.name}
                  </Link>
                </article>
              );
            })}
          </div>

          <div className="ent">
            <h3>Enterprise</h3>
            <p>
              1,00,000+ minutes at ₹1.80 to ₹2.20 a minute, with dedicated SIP trunk pools, custom
              voices and a guaranteed SLA.
            </p>
            <button
              type="button"
              className="btn"
              onClick={() => openDemoModal('Enterprise (1,00,000+ mins)')}
            >
              Talk to us
            </button>
          </div>
          <p className="note">
            Minutes are counted at standard voice rates. Ultra-low latency voices use 1.6 minutes of
            credit per minute, and premium studio voices use 2.5.{' '}
            <Link href="/pricing/compare" style={{ textDecoration: 'underline', fontWeight: 700 }}>
              Compare all features →
            </Link>
          </p>
        </section>

        {/* TRUST */}
        <section id="trust">
          <h2 className="sp" aria-label="Built to be trusted">
            <SplitLines lines={['Built to', 'be trusted']} />
          </h2>
          <div className="tr">
            <div>
              <b>Calling rules built in</b>
              <p>
                Outbound calls stay inside 9 am to 9 pm IST, and DND and opt-out numbers are
                filtered.
              </p>
            </div>
            <div>
              <b>Your data stays yours</b>
              <p>Every organisation’s workspace is kept separate from every other.</p>
            </div>
            <div>
              <b>Roles for your team</b>
              <p>Choose who can see calls, leads and billing, on Business and above.</p>
            </div>
            <div>
              <b>No surprise bills</b>
              <p>Prepaid wallet with Razorpay top-ups, metered by the minute.</p>
            </div>
          </div>
        </section>

        {/* CLOSER */}
        <section id="demo">
          <h2 className="sp" aria-label="Let AI take your next call">
            <SplitLines lines={['Let AI take', 'your next call']} />
          </h2>
          <div className="orb" aria-hidden="true">
            <i style={{ '--q': 12 } as React.CSSProperties} />
            <i style={{ '--q': 19 } as React.CSSProperties} />
            <i style={{ '--q': 26 } as React.CSSProperties} />
            <i style={{ '--q': 33 } as React.CSSProperties} />
          </div>
          <button type="button" className="disc" onClick={() => openDemoModal()}>
            Book a demo
          </button>
        </section>
      </main>

      <footer>
        <a
          className="logo"
          href="#top"
          aria-label="Emperor Nexus, back to top"
          id="fl"
          onClick={(e) => scrollToSection(e, '#top')}
        >
          <TalkNexLogoSvg />
          <span>Emperor Nexus</span>
        </a>
        <h2 className="sp" aria-label="We'll pick up">
          <SplitLines lines={['We’ll pick up']} />
        </h2>
        <div className="fl">
          <nav aria-label="Footer">
            <a href="#work" onClick={(e) => scrollToSection(e, '#work')}>
              What it does
            </a>
            <a href="#specs" onClick={(e) => scrollToSection(e, '#specs')}>
              How it works
            </a>
            <a href="#industries" onClick={(e) => scrollToSection(e, '#industries')}>
              Industries
            </a>
            <a href="#pricing" onClick={(e) => scrollToSection(e, '#pricing')}>
              Pricing
            </a>
            <Link href="/demo-studio">Demo Studio</Link>
            <Link href="/login">Login</Link>
            <Link href="/privacy-policy">Privacy</Link>
            <Link href="/terms-of-service">Terms</Link>
          </nav>
          <p>© 2026 Emperor Nexus by Emperor Smart Solutions</p>
        </div>
      </footer>

      {/* LIVE DEMO BOOKING DIALOG (Wired to POST /api/v1/demo-bookings) */}
      <dialog
        id="dlg"
        ref={dialogRef}
        data-lenis-prevent=""
        aria-labelledby="dh"
        onClose={() => lenisRef.current?.start()}
        onClick={(e) => {
          if (e.target === dialogRef.current) closeDemoModal();
        }}
      >
        <form id="df" onSubmit={handleDemoSubmit}>
          <div className="dlg-head">
            <h2 id="dh">Book a demo</h2>
            <button
              type="button"
              className="dlg-x"
              aria-label="Close dialog"
              onClick={closeDemoModal}
            >
              ×
            </button>
          </div>
          <div className="grid2">
            <label>
              Your name
              <input
                id="f-name"
                required
                minLength={2}
                autoComplete="name"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Aarav Sharma"
              />
            </label>
            <label>
              Work email
              <input
                id="f-email"
                type="email"
                required
                autoComplete="email"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                placeholder="you@company.in"
              />
            </label>
          </div>
          <div className="grid2">
            <label>
              Mobile number
              <input
                id="f-tel"
                type="tel"
                required
                minLength={10}
                autoComplete="tel"
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </label>
            <label>
              Company name
              <input
                id="f-company"
                required
                minLength={2}
                autoComplete="organization"
                value={formCompany}
                onChange={(e) => setFormCompany(e.target.value)}
                placeholder="Your business"
              />
            </label>
          </div>
          <label>
            What should Emperor Nexus handle first?
            <select
              id="f-job"
              value={formIndustry}
              onChange={(e) => setFormIndustry(e.target.value)}
            >
              <option value="Answering inbound calls">Answering inbound calls</option>
              <option value="Outbound sales and lead scoring">
                Outbound sales and lead scoring
              </option>
              <option value="Appointment booking">Appointment booking</option>
              <option value="Payment reminders">Payment reminders</option>
              <option value="Real Estate">Real Estate</option>
              <option value="E-commerce & COD">E-commerce & COD</option>
              <option value="Clinics & Healthcare">Clinics & Healthcare</option>
              <option value="Education & EdTech">Education & EdTech</option>
              <option value="Enterprise (1,00,000+ mins)">Enterprise (1,00,000+ mins)</option>
            </select>
          </label>
          <div className="grid2">
            <label>
              Preferred date
              <input
                id="f-date"
                name="preferredDate"
                type="date"
                required
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
              />
            </label>
            <label>
              Preferred time (IST)
              <select
                id="f-time"
                name="preferredTime"
                value={formTime}
                onChange={(e) => setFormTime(e.target.value)}
              >
                {availableSlotsForDate.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Anything else?
            <textarea
              id="f-note"
              name="requirements"
              rows={1}
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              placeholder="Monthly call volume, languages, CRM..."
            />
          </label>
          <div className="row">
            <button type="submit" className="btn" disabled={submitting}>
              {submitting ? 'Booking...' : 'Request demo'}
            </button>
            <button type="button" className="btn" id="dc" onClick={closeDemoModal}>
              Close
            </button>
          </div>
          {formStatus ? (
            <p
              id="fm"
              role="status"
              style={{ color: formStatus.type === 'err' ? '#9E2A12' : '#08613A' }}
            >
              {formStatus.text}
            </p>
          ) : null}
        </form>
      </dialog>
    </div>
  );
}
