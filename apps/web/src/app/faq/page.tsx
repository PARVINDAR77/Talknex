import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { api } from '../../services/api';
import { FaqExplorerClient } from '../../components/faq/FaqExplorerClient';

export const dynamic = 'force-dynamic';

export default async function FaqPage() {
  const faqs = await api.getFaqs();

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] pt-28 pb-24">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            Frequently Asked Questions
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl text-[#141311] leading-[1.05]">
            Clear answers about{' '}
            <span className="italic text-[#D94E28]">voice automation.</span>
          </h1>
          <p className="text-base text-[#57534E] max-w-2xl leading-relaxed">
            Browse verified answers on Indian language support, phone and WhatsApp calling setup, TRAI compliance, and workspace billing.
          </p>
        </div>

        <FaqExplorerClient faqs={faqs} />

        <div className="p-8 rounded-2xl bg-[#141311] text-[#FAF8F5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">Still have a specific question?</h2>
            <p className="text-sm text-[#CFC7BA] mt-1">
              Talk to our solutions team or test the live voice assistant right on this page.
            </p>
          </div>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#FAF8F5] text-[#141311] text-sm font-semibold shrink-0 w-fit"
          >
            <span>Contact our team</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
