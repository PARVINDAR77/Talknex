import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { api } from '../../services/api';

export const dynamic = 'force-dynamic';

function cleanCopy(val: string | null | undefined): string {
  return String(val || '')
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

export default async function UseCasesPage() {
  const [useCases, stats] = await Promise.all([api.getUseCases(), api.getPlatformStats()]);

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] pt-28 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D28D9]">
            Industry Playbooks
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            Voice &amp; chat workflows built for{' '}
            <span className="text-[#6D28D9]">modern industries.</span>
          </h1>
          <p className="text-base text-[#4B4742] leading-relaxed">
            Explore {useCases.length} live industry playbooks covering lead qualification, appointment confirmations, COD verification, and customer care across{' '}
            {stats?.activeChannels?.join(' and ') || 'Phone, WhatsApp, and Website'}.
          </p>
        </div>

        {useCases.length === 0 ? (
          <div className="p-12 rounded-2xl bg-white border border-[#E4DFD5] text-center text-sm text-[#4B4742]">
            No active industry playbooks are published right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {useCases.map((uc) => {
              const benefits = Array.isArray(uc.benefits) ? uc.benefits.slice(0, 3) : [];
              return (
                <Link
                  key={uc.id || uc.slug}
                  href={`/use-cases/${uc.slug}`}
                  className="bg-white border border-[#E4DFD5] hover:border-[#141311]/50 rounded-2xl p-7 flex flex-col justify-between transition-all hover:-translate-y-0.5 group"
                >
                  <div className="space-y-4">
                    <span className="inline-block px-3 py-1 rounded-full bg-[#111114]/15 border border-[#6D28D9]/25 text-[#6D28D9] text-[11px] font-bold uppercase tracking-wider">
                      {uc.industry}
                    </span>
                    <h2 className="text-xl font-bold text-[#141311] group-hover:text-[#6D28D9] transition-colors leading-snug">
                      {cleanCopy(uc.title)}
                    </h2>
                    <p className="text-sm text-[#4B4742] leading-relaxed">{cleanCopy(uc.summary)}</p>
                    {benefits.length > 0 && (
                      <ul className="space-y-2 pt-2 border-t border-[#E4DFD5]">
                        {benefits.map((b, i) => (
                          <li key={i} className="flex items-start gap-2 text-xs text-[#4B4742]">
                            <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0 mt-0.5" />
                            <span>{cleanCopy(String(b))}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="pt-6 mt-6 border-t border-[#E4DFD5] inline-flex items-center gap-1.5 text-xs font-bold text-[#141311] group-hover:text-[#6D28D9]">
                    <span>Read playbook</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
