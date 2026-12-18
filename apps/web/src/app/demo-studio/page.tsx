import React from 'react';
import { LiveVoiceStudioClient } from './LiveVoiceStudioClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Live Voice Studio — Talk to 15 Industry AI Voice Agents | Emperor Nexus',
  description:
    'Pick any of 15 Indian industry voice assistants — Real Estate, Schools, Banking, Healthcare, E-commerce, Hotels, and more — and hold a real conversation right from your browser.'
};

export default function DemoStudioPage() {
  return (
    <div className="bg-[#FAF8F5] min-h-screen text-[#141311] pt-28 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl space-y-3 mb-10">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            Live Interactive Voice Studio
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-[1.06]">
            Talk live with{' '}
            <span className="italic text-[#D94E28]">15 trained business assistants.</span>
          </h1>
          <p className="text-sm sm:text-base text-[#57534E] leading-relaxed">
            Choose an industry below, click Start Live Voice Call, and speak naturally in Hindi, Gujarati, Hinglish, or English. Each assistant is trained on real business brochures, pricing sheets, and policies.
          </p>
        </div>

        <LiveVoiceStudioClient />
      </div>
    </div>
  );
}

