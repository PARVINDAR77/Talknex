import { NextRequest, NextResponse } from 'next/server';
import { checkVoiceApiRateLimit } from '../../../../services/voice-rate-limit';

const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const GROQ_MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
const INTERNAL_API =
  process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const MAX_MESSAGES = 10;
const MAX_CHARS_PER_MESSAGE = 1000;
const MAX_CHAT_BODY_BYTES = 32_768;

interface LiveCatalogSnapshot {
  fetchedAt: number;
  brandName: string;
  supportEmail: string;
  plansSummary: string;
  faqsSummary: string;
}

let cachedCatalog: LiveCatalogSnapshot | null = null;
const CATALOG_TTL_MS = 60_000;

async function fetchLiveCatalog(): Promise<LiveCatalogSnapshot> {
  const now = Date.now();
  if (cachedCatalog && now - cachedCatalog.fetchedAt < CATALOG_TTL_MS) {
    return cachedCatalog;
  }

  const safeGet = async (path: string) => {
    try {
      const res = await fetch(`${INTERNAL_API}/api/v1${path}`, {
        signal: AbortSignal.timeout(2500),
        cache: 'no-store'
      });
      if (!res.ok) return null;
      const json = await res.json();
      return json?.data ?? json;
    } catch {
      return null;
    }
  };

  const [settings, plans, faqs] = await Promise.all([
    safeGet('/website-settings'),
    safeGet('/pricing/plans'),
    safeGet('/faqs')
  ]);

  const rawBrand = settings?.brandName || 'EmperorNexus';
  const brandName = rawBrand.toLowerCase().includes('talknex') ? 'EmperorNexus' : rawBrand;
  const rawEmail = settings?.supportEmail || 'support@emperornexus.com';
  const supportEmail = rawEmail.toLowerCase().includes('talknex')
    ? 'support@emperornexus.com'
    : rawEmail;

  const planLines = Array.isArray(plans)
    ? plans
        .filter((p: any) => p.isActive !== false)
        .map((p: any) =>
          p.monthlyPriceInr > 0
            ? `${p.name}: ₹${Number(p.monthlyPriceInr).toLocaleString('en-IN')}/month (${p.callMinutesIncluded} mins, ${p.voiceAgentsLimit} agents)`
            : `${p.name}: Custom enterprise pricing (${p.tagline})`
        )
    : [];

  const faqLines = Array.isArray(faqs)
    ? faqs.slice(0, 6).map((f: any) => `Q: ${f.question} A: ${f.answer}`)
    : [];

  cachedCatalog = {
    fetchedAt: now,
    brandName,
    supportEmail,
    plansSummary:
      planLines.length > 0 ? planLines.join('; ') : 'Visit emperornexus.com/pricing for current plans.',
    faqsSummary: faqLines.join(' | ')
  };
  return cachedCatalog;
}

function buildSystemPrompt(catalog: LiveCatalogSnapshot): string {
  return `You are the live AI Voice & Platform Representative for ${catalog.brandName} (https://emperornexus.com).
You are speaking live with a prospective customer on the website.

STRICT RULES:
1. Discuss ONLY ${catalog.brandName} solutions: AI voice calls (Phone & WhatsApp), AI website & WhatsApp chat, 1-line website script & API integration, pricing, and business use cases. Politely decline off-topic questions.
2. Mirror the caller's language (Gujarati, Hindi/Hinglish, or Indian English) naturally.
3. Quote ONLY the live verified data below — never invent unverified percentages or claims.
4. Keep every spoken answer concise (1 to 3 short natural sentences) with zero markdown formatting.

LIVE VERIFIED PLATFORM DATA:
- Platform: ${catalog.brandName} (https://emperornexus.com · Support: ${catalog.supportEmail})
- Live Pricing Plans: ${catalog.plansSummary}
- Key FAQs: ${catalog.faqsSummary || 'Phone & WhatsApp AI voice calls, AI website chat, and 1-line copy-paste script integration with Hindi, Gujarati, and English support.'}`;
}

function isOutOfDomainQuery(text: string): boolean {
  const lower = (text || '').toLowerCase();
  const offTopicTriggers = [
    'weather', 'mausam', 'cricket', 'ipl', 'score', 'movie', 'politics', 'election',
    'recipe', 'biryani', 'pizza', 'write code', 'python', 'javascript', 'bitcoin', 'crypto'
  ];
  return offTopicTriggers.some((t) => lower.includes(t));
}

export async function POST(req: NextRequest) {
  const rate = await checkVoiceApiRateLimit(req);
  if (!rate.allowed) {
    return NextResponse.json(
      { answer: '', error: 'Too many requests. Please wait a moment and try again.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(rate.retryAfterSec),
          'X-RateLimit-Limit': String(rate.limit),
          'X-RateLimit-Remaining': '0'
        }
      }
    );
  }

  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > MAX_CHAT_BODY_BYTES) {
    return NextResponse.json({ answer: '', error: 'Payload too large.' }, { status: 413 });
  }

  try {
    const rawText = await req.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_CHAT_BODY_BYTES) {
      return NextResponse.json({ answer: '', error: 'Payload too large.' }, { status: 413 });
    }

    const body = JSON.parse(rawText || '{}');
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const messages = rawMessages
      .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-MAX_MESSAGES)
      .map((m: any) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content.trim().slice(0, MAX_CHARS_PER_MESSAGE)
      }))
      .filter((m: any) => m.content.length > 0);

    if (messages.length === 0) {
      return NextResponse.json({ answer: '', error: 'No message provided.' }, { status: 400 });
    }

    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
    const catalog = await fetchLiveCatalog();

    if (isOutOfDomainQuery(lastUserMessage)) {
      return NextResponse.json({
        answer: `I am trained specifically to help with ${catalog.brandName} AI voice calls, AI chat, and website script integrations. How can I assist you today?`,
        model: 'guardrail'
      });
    }

    if (!GROQ_API_KEY) {
      return NextResponse.json({
        answer: `${catalog.brandName} unifies AI voice calls, AI chat, and a copy-paste website script. Plans start with ${catalog.plansSummary}. You can also request an instant Call Now callback on WhatsApp or email ${catalog.supportEmail}.`,
        model: 'live-catalog'
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages: [{ role: 'system', content: buildSystemPrompt(catalog) }, ...messages],
          temperature: 0.4,
          max_tokens: 220
        }),
        signal: controller.signal
      });
      clearTimeout(timeout);

      const data = await groqRes.json().catch(() => ({}));
      const content = data?.choices?.[0]?.message?.content?.trim();
      if (!groqRes.ok || !content) {
        return NextResponse.json(
          {
            answer: `Our live voice model is momentarily busy. Here are our current plans: ${catalog.plansSummary}.`,
            model: 'live-catalog'
          },
          { status: 200 }
        );
      }

      return NextResponse.json(
        { answer: content, model: GROQ_MODEL },
        {
          headers: {
            'X-RateLimit-Limit': String(rate.limit),
            'X-RateLimit-Remaining': String(rate.remaining)
          }
        }
      );
    } catch {
      clearTimeout(timeout);
      return NextResponse.json(
        {
          answer: `Our live voice model timed out. You can review our active plans (${catalog.plansSummary}) or schedule a live demo with our team.`,
          model: 'live-catalog'
        },
        { status: 200 }
      );
    }
  } catch {
    return NextResponse.json({ answer: '', error: 'Invalid request payload.' }, { status: 400 });
  }
}
