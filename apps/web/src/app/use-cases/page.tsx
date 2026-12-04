import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { api } from '../../services/api';

export const dynamic = 'force-dynamic';

export default async function UseCasesPage() {
  const [useCases, stats] = await Promise.all([api.getUseCases(), api.getPlatformStats()]);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] pt-28 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            Industry Playbooks
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            Voice workflows built for{' '}
            <span className="italic text-[#D94E28]">Indian industries.</span>
          </h1>
          <p className="text-base text-[#57534E] leading-relaxed">
            Explore {useCases.length} live industry playbooks covering lead qualification, appointment confirmations, COD verification, and customer care across{' '}
            {stats?.activeChannels?.join(' and ') || 'Phone and WhatsApp'}.
          </p>
        </div>

        {useCases.length === 0 ? (
          <div className="p-12 rounded-2xl bg-white border border-[#E6E0D6] text-center text-sm text-[#57534E]">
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
                  className="bg-white border border-[#E6E0D6] hover:border-[#CFC7BA] rounded-2xl p-7 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-paper group"
                >
                  <div className="space-y-4">
                    <span className="inline-block px-3 py-1 rounded-full bg-[#FDF0EC] text-[#BF3F1D] text-[11px] font-bold uppercase tracking-wider">
                      {uc.industry}
                    </span>
                    <h2 className="text-xl font-bold text-[#141311] group-hover:text-[#D94E28] transition-colors leading-snug">
                      {uc.title}
                    </h2>
                    <p className="text-sm text-[#57534E] leading-relaxed">{uc.summary}</p>
                    {benefits.length > 0 && (
                      <ul className="space-y-2 pt-2 border-t border-[#E6E0D6]">
                        {benefits.map((b, i) => (
                          <li key={i} className="flex items-start gap-2 text-xs text-[#3D3A35]">
                            <Check className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />
                            <span>{String(b)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="pt-6 mt-6 border-t border-[#E6E0D6] inline-flex items-center gap-1.5 text-xs font-bold text-[#141311] group-hover:text-[#D94E28]">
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
