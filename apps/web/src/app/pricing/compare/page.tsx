import React from 'react';
import Link from 'next/link';
import { Check, Minus, ArrowRight } from 'lucide-react';
import { api } from '../../../services/api';

export const dynamic = 'force-dynamic';

export default async function PricingComparePage() {
  const { plans, categories } = await api.getPricingComparison();

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] pt-28 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            Side-by-Side Comparison
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            Compare every plan{' '}
            <span className="italic text-[#D94E28]">in full detail.</span>
          </h1>
          <p className="text-base text-[#57534E] leading-relaxed">
            Live plan allowances, voice agents, channels, and support tiers directly from our active pricing catalog.
          </p>
        </div>

        {plans.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white border border-[#E6E0D6] text-center space-y-4">
            <p className="text-sm text-[#57534E]">
              Pricing comparison data is currently being refreshed.
            </p>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#141311] text-[#FAF8F5] text-sm font-semibold"
            >
              <span>View Pricing</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="bg-white border border-[#E6E0D6] rounded-2xl overflow-x-auto shadow-paper">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#E6E0D6] bg-[#FAF8F5]">
                  <th className="p-5 text-xs font-bold uppercase tracking-wider text-[#78716C] w-[28%]">
                    Capability
                  </th>
                  {plans.map((p) => (
                    <th key={p.id || p.slug} className="p-5 align-bottom">
                      <div className="text-base font-bold text-[#141311]">{p.name}</div>
                      <div className="font-mono text-sm font-semibold text-[#D94E28] mt-1">
                        {p.monthlyPriceInr > 0
                          ? `₹${p.monthlyPriceInr.toLocaleString('en-IN')}/mo`
                          : 'Custom'}
                      </div>
                      <Link
                        href={p.ctaHref || `/register?plan=${p.slug}`}
                        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#141311] hover:text-[#D94E28]"
                      >
                        <span>{p.ctaText || 'Get Started'}</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D6]">
                {categories.map((cat) => (
                  <React.Fragment key={cat.category}>
                    <tr className="bg-[#F3EFE8]/70">
                      <td
                        colSpan={plans.length + 1}
                        className="px-5 py-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[#141311]"
                      >
                        {cat.category}
                      </td>
                    </tr>
                    {cat.features.map((feat) => (
                      <tr key={feat.id} className="hover:bg-[#FAF8F5]/60">
                        <td className="p-5">
                          <div className="text-sm font-semibold text-[#141311]">{feat.name}</div>
                          {feat.description ? (
                            <div className="text-xs text-[#78716C] mt-0.5">{feat.description}</div>
                          ) : null}
                        </td>
                        {plans.map((p) => {
                          const match = feat.planValues.find((v) => v.planSlug === p.slug);
                          return (
                            <td key={p.slug} className="p-5 text-sm text-[#3D3A35]">
                              {match?.valueText ? (
                                <span className="font-medium text-[#141311]">{match.valueText}</span>
                              ) : match?.isIncluded ? (
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#ECFDF3] text-[#166534]">
                                  <Check className="w-3.5 h-3.5" />
                                </span>
                              ) : (
                                <Minus className="w-4 h-4 text-[#CFC7BA]" />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
