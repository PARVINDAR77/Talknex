import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export function CtaBanner() {
  return (
    <section className="py-20 sm:py-24 bg-[#141311] text-[#FAF8F5]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D94E28]">
          Ready When You Are
        </p>
        <h2 className="font-editorial text-4xl sm:text-6xl leading-[1.05] tracking-[-0.02em]">
          Put a calm, tireless voice team{' '}
          <span className="italic text-[#D94E28]">on every call.</span>
        </h2>
        <p className="text-sm sm:text-base text-[#CFC7BA] max-w-xl mx-auto leading-relaxed">
          Upload your brochure, test your agent live in the browser, and start calling leads across India in minutes.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
          <Link
            href="/register"
            className="group inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#FAF8F5] hover:bg-white text-[#141311] text-sm font-semibold transition-all active:scale-[0.98]"
          >
            <span>Start free workspace</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
          <Link
            href="/book-demo"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full border border-white/20 hover:border-white/40 hover:bg-white/5 text-[#FAF8F5] text-sm font-semibold transition-all active:scale-[0.98]"
          >
            <span>Book a live walkthrough</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
