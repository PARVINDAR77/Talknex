import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { api } from '../../../services/api';
import { Check, ArrowRight, ArrowLeft, Code2 } from 'lucide-react';
import { CtaBanner } from '../../../components/home/CtaBanner';
import { ScrollReveal } from '../../../components/shared/ScrollReveal';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = 'force-dynamic';

function cleanCopy(val: string | null | undefined): string {
  return String(val || '')
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const integration = await api.getIntegrationBySlug(slug);
  return {
    title: `${cleanCopy(integration?.name) || 'Integration'} — EmperorNexus Connectors`,
    description: cleanCopy(integration?.description) || 'Connect EmperorNexus with your business software.'
  };
}

export default async function IntegrationDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const integration = await api.getIntegrationBySlug(slug);

  if (!integration) {
    notFound();
  }

  return (
    <div className="bg-[#F5F4F0] text-[#141311] min-h-screen">
      <section className="relative pt-36 pb-20 bg-[#F5F4F0] border-b border-[#E4DFD5]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <Link
            href="/integrations"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D28D9] mb-6 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to All Integrations</span>
          </Link>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#6D28D9]/25 text-xs font-semibold text-[#6D28D9] mb-4">
            <span>{integration.category}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-editorial font-bold tracking-tight text-[#141311] mb-4">
            {cleanCopy(integration.name)} Integration
          </h1>
          <p className="text-base text-[#4B4742] max-w-2xl mx-auto leading-relaxed">
            {cleanCopy(integration.description)}
          </p>
        </div>
      </section>

      <section className="py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <ScrollReveal direction="up" delay={100}>
          <div className="p-8 sm:p-12 rounded-3xl bg-white border border-[#E4DFD5] mb-12">
            <div className="mb-10">
              <h2 className="text-xl font-bold text-[#141311] mb-4">Core Capabilities</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {integration.capabilities?.map((cap, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 p-3.5 rounded-xl bg-[#F5F4F0] border border-[#E4DFD5] text-xs sm:text-sm font-medium text-[#141311]"
                  >
                    <div className="w-5 h-5 rounded-full bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </div>
                    <span>{cleanCopy(cap)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-6 sm:p-8 rounded-2xl bg-[#F5F4F0] text-[#141311] border border-[#DFD9CE] mb-8">
              <div className="flex items-center gap-2 text-xs font-mono text-[#6D28D9] font-bold mb-3">
                <Code2 className="w-4 h-4" />
                <span>CONFIGURATION WORKFLOW</span>
              </div>
              <p className="text-xs sm:text-sm text-[#4B4742] leading-relaxed font-mono">
                {cleanCopy(integration.connectionGuide)}
              </p>
            </div>

            <Link
              href="/book-demo"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs sm:text-sm font-bold shadow-[0_10px_28px_-10px_rgba(20,19,17,0.35)]"
            >
              <span>Request {cleanCopy(integration.name)} Guided Setup</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </ScrollReveal>

        <CtaBanner />
      </section>
    </div>
  );
}
