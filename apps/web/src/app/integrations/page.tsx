import React from 'react';
import Link from 'next/link';
import { api } from '../../services/api';
import { LayoutGrid, CheckCircle2, ArrowRight, Code2 } from 'lucide-react';
import { CtaBanner } from '../../components/home/CtaBanner';
import { ScrollReveal } from '../../components/shared/ScrollReveal';

export const metadata = {
  title: 'Integrations & Website Script — EmperorNexus',
  description:
    'Connect EmperorNexus with your website via a 1-line script, CRM webhooks, WhatsApp Business Calling, and cloud phone systems.'
};

export const dynamic = 'force-dynamic';

function cleanCopy(val: string | null | undefined): string {
  return String(val || '')
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

export default async function IntegrationsDirectoryPage() {
  let integrations: any[] = [];
  try {
    const res = await api.getIntegrations();
    integrations = Array.isArray(res) ? res : [];
  } catch {
    integrations = [];
  }

  return (
    <div className="bg-[#F5F4F0] text-[#141311] min-h-screen">
      <section className="relative pt-36 pb-20 bg-[#F5F4F0] border-b border-[#E4DFD5]">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#6D28D9]/25 text-xs font-semibold text-[#6D28D9] mb-6">
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Website Script, API &amp; Ecosystem Connectors</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-editorial font-bold tracking-tight text-[#141311] mb-6">
            Website Script &amp;{' '}
            <span className="text-[#6D28D9]">Integrations</span>
          </h1>

          <p className="text-base sm:text-lg text-[#4B4742] max-w-3xl mx-auto leading-relaxed mb-10">
            Embed EmperorNexus on any website with one &lt;script&gt; tag, and connect CRMs, Indian phone lines, WhatsApp APIs, and custom business endpoints.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/#website-script"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold shadow-[0_10px_28px_-10px_rgba(20,19,17,0.35)]"
            >
              <Code2 className="w-4 h-4" />
              <span>View 1-Line Website Script</span>
            </Link>
            <Link
              href="/app/integrations"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white border border-[#D6D0C4] hover:border-[#141311]/50 text-[#141311] text-xs font-semibold"
            >
              <span>Open Portal Script Generator</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>

      <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mb-20">
          {integrations.map((item, idx) => (
            <ScrollReveal key={item.slug} delay={idx * 70} direction="up">
              <Link
                href={`/integrations/${item.slug}`}
                className="p-8 rounded-3xl bg-white border border-[#E4DFD5] hover:border-[#141311]/50 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between group h-full"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#F5F4F0] border border-[#DFD9CE] text-[#4B4742]">
                      {item.category}
                    </span>
                    <span className="text-[10px] font-bold text-[#0F766E] bg-[#0F766E]/10 px-2 py-0.5 rounded-full border border-[#0F766E]/25">
                      {item.status}
                    </span>
                  </div>

                  <h2 className="text-xl font-bold text-[#141311] mb-2 group-hover:text-[#6D28D9] transition-colors">
                    {cleanCopy(item.name)}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#4B4742] leading-relaxed mb-6 font-normal">
                    {cleanCopy(item.description)}
                  </p>

                  {item.capabilities && (
                    <div className="space-y-2 mb-6">
                      {item.capabilities.slice(0, 3).map((cap: string, ci: number) => (
                        <div key={ci} className="flex items-center gap-2 text-xs text-[#4B4742]">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                          <span>{cleanCopy(cap)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-[#E4DFD5] flex items-center justify-between text-xs font-bold text-[#6D28D9]">
                  <span>View Integration Specs</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            </ScrollReveal>
          ))}
        </div>
      </section>

      <CtaBanner />
    </div>
  );
}
