import React from 'react';
import { PhoneCall, MessageCircle, UserCheck, Code2 } from 'lucide-react';
import type { WebsitePageSectionData } from '../../services/api';

interface DualChannelCard {
  step: string;
  icon?: string;
  title: string;
  description: string;
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  phone: PhoneCall,
  whatsapp: MessageCircle,
  chat: MessageCircle,
  code: Code2,
  script: Code2,
  handoff: UserCheck
};

export function DualChannelShowcase({ section }: { section?: WebsitePageSectionData | null }) {
  const content = (section?.content || {}) as Record<string, any>;
  const rawCards: DualChannelCard[] = Array.isArray(content.cards) ? content.cards : [];

  const cards: DualChannelCard[] =
    rawCards.length > 0
      ? rawCards.map((c) => ({
          ...c,
          title: String(c.title || '').replace(/talknex/gi, 'EmperorNexus'),
          description: String(c.description || '').replace(/talknex/gi, 'EmperorNexus')
        }))
      : [
          {
            step: '01 · AI VOICE CALLS',
            icon: 'phone',
            title: 'Inbound & Outbound Phone + WhatsApp Calls',
            description:
              'Reach every buyer in seconds across Indian phone lines and official WhatsApp Calling in Hindi, Gujarati, Hinglish, and English with instant human handoff.'
          },
          {
            step: '02 · AI WEBSITE & WHATSAPP CHAT',
            icon: 'chat',
            title: 'Shared Knowledge Brain & Live Lookups',
            description:
              'Answer product questions, check live order or booking status, and share branded brochures or setup guides automatically on website chat and WhatsApp.'
          },
          {
            step: '03 · COPY-PASTE <SCRIPT> & API',
            icon: 'script',
            title: 'One Line of Code on Any Website',
            description:
              'Drop one lightweight script tag onto Shopify, WordPress, Next.js, or custom HTML to unlock AI Chat, Live Voice, and WhatsApp-verified Call Now.'
          }
        ];

  const eyebrow =
    typeof content.eyebrow === 'string' && content.eyebrow
      ? content.eyebrow.replace(/talknex/gi, 'EmperorNexus')
      : 'Three Core Pillars';
  const heading =
    section?.heading && !section.heading.toLowerCase().includes('talknex')
      ? section.heading
      : 'AI voice calls, AI chat, and';
  const subheading =
    section?.subheading && !section.subheading.toLowerCase().includes('talknex')
      ? section.subheading
      : 'copy-paste website integration.';

  return (
    <section className="py-20 sm:py-24 bg-[#050507] border-b border-white/[0.08]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-14">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B06EFF] mb-3">
            {eyebrow}
          </p>
          <h2 className="font-editorial text-3xl sm:text-5xl text-[#F5F5F7] leading-[1.08]">
            {heading}{' '}
            {subheading ? <span className="text-[#963DFF]">{subheading}</span> : null}
          </h2>
          {content.description ? (
            <p className="text-sm sm:text-base text-[#B4B4C2] mt-4 leading-relaxed">
              {String(content.description).replace(/talknex/gi, 'EmperorNexus')}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {cards.map((item) => {
            const Icon = ICON_MAP[item.icon || 'phone'] || PhoneCall;
            return (
              <div
                key={item.step || item.title}
                className="nexus-card rounded-2xl p-7 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-6">
                    <span className="font-mono text-[10.5px] font-semibold tracking-wider text-[#7E7E92]">
                      {item.step}
                    </span>
                    <div className="w-10 h-10 rounded-xl bg-[#963DFF]/15 border border-[#963DFF]/35 text-[#B06EFF] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <h3 className="text-lg font-bold text-[#F5F5F7] leading-snug mb-3">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#B4B4C2] leading-relaxed">{item.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
