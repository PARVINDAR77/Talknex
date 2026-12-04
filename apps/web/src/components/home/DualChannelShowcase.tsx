import React from 'react';
import { PhoneCall, MessageCircle, UserCheck } from 'lucide-react';

const CHANNELS = [
  {
    step: '01 · OUTBOUND & INBOUND PHONE',
    icon: PhoneCall,
    title: 'Instant phone calling on every Indian mobile',
    description:
      'Reach every new lead within seconds of an ad click or form submission. TalkNex speaks naturally, pauses politely when callers interrupt, and handles thousands of calls in parallel.'
  },
  {
    step: '02 · WHATSAPP VOICE & FOLLOW-UP',
    icon: MessageCircle,
    title: 'Smart WhatsApp fallback when calls go missed',
    description:
      'If a buyer is busy or misses the phone call, TalkNex automatically sends a branded WhatsApp message letting them tap to speak free on WhatsApp — and drops brochures or booking links in the same chat.'
  },
  {
    step: '03 · QUALIFIED LEAD HANDOFF',
    icon: UserCheck,
    title: 'Hot buyers delivered directly to your team',
    description:
      'Every completed conversation is scored as Hot, Warm, or Cold with extracted budget, timeline, and recording — pushed straight into your CRM or transferred live to a human closer.'
  }
];

export function DualChannelShowcase() {
  return (
    <section className="py-20 sm:py-24 bg-[#FAF8F5] border-b border-[#E6E0D6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-14">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28] mb-3">
            Dual-Channel Reach
          </p>
          <h2 className="font-editorial text-3xl sm:text-5xl text-[#141311] leading-[1.08]">
            Phone calling and WhatsApp voice,{' '}
            <span className="italic">working as one team</span>.
          </h2>
          <p className="text-sm sm:text-base text-[#57534E] mt-4 leading-relaxed">
            Most platforms stop at a single missed phone ring. TalkNex combines Indian phone lines and WhatsApp Business calling under one shared agent memory so fewer leads ever slip away.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {CHANNELS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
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
                  <p className="text-sm text-[#57534E] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
