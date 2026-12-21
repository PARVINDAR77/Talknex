import React from 'react';
import Link from 'next/link';
import { LiveVoiceStudioClient } from './LiveVoiceStudioClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Live Voice Studio — Talk to 16 Industry AI Voice Agents | Emperor Nexus',
  description:
    'Pick any of 16 industry AI voice assistants — Emperor Nexus Flagship, Real Estate, Schools, Banking, Healthcare, E-commerce, and more — and talk right from your browser.'
};

export default function DemoStudioPage() {
  return (
    <div className="min-h-screen bg-[#8B82F6] text-[#17132A] font-[family-name:var(--font-inter-ui)] selection:bg-[#F8B51A] selection:text-[#17132A]">
      {/* Matching Emperor Nexus Floating Pill Header */}
      <header className="sticky top-0 z-40 px-4 sm:px-6 pt-4 pb-2">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between gap-3 bg-[#FBF7EC] text-[#17132A] px-4 sm:px-5 py-2.5 rounded-2xl border-2 border-[#17132A] shadow-[0_6px_0_#17132A]">
            <Link href="/" className="inline-flex items-center gap-2.5 group shrink-0">
              <img
                src="/images/brand-icon.svg"
                alt=""
                aria-hidden="true"
                className="w-8 h-8 object-contain shrink-0 transition-transform duration-200 group-hover:scale-105"
              />
              <span className="font-[family-name:var(--font-barlow-semi)] font-bold text-lg sm:text-xl tracking-tight text-[#17132A] leading-none">
                Emperor Nexus
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#17132A]/80">
              <Link href="/#work" className="hover:text-[#3D22D6] transition-colors">
                How it works
              </Link>
              <Link href="/#biz" className="hover:text-[#3D22D6] transition-colors">
                Industries
              </Link>
              <Link href="/#pricing" className="hover:text-[#3D22D6] transition-colors">
                Pricing
              </Link>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#17132A] text-[#F8B51A] text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-[#0C8F57] animate-pulse" />
                Live Studio
              </span>
            </nav>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <Link
                href="/login"
                className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-[#17132A] hover:bg-[#17132A]/8 transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="px-4 py-2 rounded-xl bg-[#17132A] hover:bg-[#3D22D6] text-[#FBF7EC] text-xs sm:text-sm font-bold transition-colors"
              >
                Start free
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-20">
        <div className="max-w-3xl space-y-3 mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#17132A] text-[#F8B51A] font-[family-name:var(--font-barlow-semi)] text-xs font-bold uppercase tracking-[0.12em]">
            <span className="w-2 h-2 rounded-full bg-[#EE4B2B]" />
            Live Interactive Voice Studio
          </div>
          <h1 className="font-[family-name:var(--font-passion-one)] uppercase text-5xl sm:text-6xl lg:text-7xl text-[#FBF7EC] leading-[0.94] tracking-[-0.01em] drop-shadow-[0_3px_0_#17132A]">
            Talk live with{' '}
            <span className="text-[#F8B51A]">trained AI assistants.</span>
          </h1>
          <p className="text-sm sm:text-base font-medium text-[#17132A]/90 bg-[#FBF7EC]/85 backdrop-blur-sm border-2 border-[#17132A]/15 rounded-2xl px-4 py-3 leading-relaxed max-w-2xl">
            Choose an industry below, click <strong className="text-[#17132A]">Start Live Voice Call</strong>, and speak naturally in Hindi, Gujarati, Hinglish, or English. Each assistant is trained on real business brochures, pricing sheets, and policies.
          </p>
        </div>

        <LiveVoiceStudioClient />
      </main>
    </div>
  );
}
