import React from 'react';
import { LiveVoiceStudioClient } from './LiveVoiceStudioClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Live Voice Studio — Talk to 15 Industry AI Voice Agents | EmperorNexus',
  description:
    'Pick any of 15 industry AI voice assistants — EmperorNexus Flagship, Real Estate, Schools, Banking, Healthcare, E-commerce, and more — and talk right from your browser.'
};

export default function DemoStudioPage() {
  return (
    <div className="bg-[#F5F4F0] bg-gallery-grid min-h-screen text-[#141311] pt-28 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl space-y-3 mb-10">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#736E66]">
            Live Interactive Voice Studio
          </p>
          <h1 className="font-editorial text-5xl sm:text-6xl text-[#141311] leading-[1.03]">
            Talk live with{' '}
            <span className="italic text-[#6D28D9]">trained business AI assistants.</span>
          </h1>
          <p className="text-sm sm:text-base text-[#4B4742] leading-relaxed">
            Choose an industry below, click Start Live Voice Call, and speak naturally in Hindi, Gujarati, Hinglish, or English. Each assistant is trained on real business brochures, pricing sheets, and policies.
          </p>
        </div>

        <LiveVoiceStudioClient />
      </div>
    </div>
  );
}
