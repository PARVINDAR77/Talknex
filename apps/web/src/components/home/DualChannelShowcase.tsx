import React from 'react';
import { PhoneCall, MessageCircle, UserCheck } from 'lucide-react';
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
  handoff: UserCheck
};

export function DualChannelShowcase({ section }: { section?: WebsitePageSectionData | null }) {
  const content = (section?.content || {}) as Record<string, any>;
  const cards: DualChannelCard[] = Array.isArray(content.cards) ? content.cards : [];

  if (!section && cards.length === 0) return null;

  return (
    <section className="py-20 sm:py-24 bg-[#FAF8F5] border-b border-[#E6E0D6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-14">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28] mb-3">
            {content.eyebrow || 'Dual-Channel Reach'}
          </p>
          <h2 className="font-editorial text-3xl sm:text-5xl text-[#141311] leading-[1.08]">
            {section?.heading || 'Phone calling and WhatsApp voice,'}{' '}
            {section?.subheading ? <span className="italic">{section.subheading}</span> : null}
          </h2>
          {content.description ? (
            <p className="text-sm sm:text-base text-[#57534E] mt-4 leading-relaxed">
              {content.description}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {cards.map((item) => {
            const Icon = ICON_MAP[item.icon || 'phone'] || PhoneCall;
            return (
              <div
                key={item.step || item.title}
                className="bg-white border border-[#E6E0D6] rounded-2xl p-7 flex flex-col justify-between hover:border-[#CFC7BA] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-6">
                    <span className="font-mono text-[10.5px] font-semibold tracking-wider text-[#78716C]">
                      {item.step}
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] text-[#D94E28] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <h3 className="text-lg font-bold text-[#141311] leading-snug mb-3">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#57534E] leading-relaxed">{item.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
