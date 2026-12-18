import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { api } from '../../../services/api';

export const dynamic = 'force-dynamic';

export default async function UseCaseDetailPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const useCase = await api.getUseCaseBySlug(slug);

  if (!useCase) {
    notFound();
  }

  const benefits = Array.isArray(useCase.benefits) ? useCase.benefits : [];
  const dialogue = Array.isArray(useCase.sampleDialogue) ? useCase.sampleDialogue : [];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] pt-28 pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <Link
          href="/use-cases"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#57534E] hover:text-[#141311]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All industry playbooks</span>
        </Link>

        <div className="space-y-4">
          <span className="inline-block px-3 py-1 rounded-full bg-[#FDF0EC] text-[#BF3F1D] text-[11px] font-bold uppercase tracking-wider">
            {useCase.industry}
          </span>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">{useCase.title}</h1>
          <p className="text-base sm:text-lg text-[#57534E] leading-relaxed max-w-3xl">
            {useCase.summary}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-2xl bg-white border border-[#E6E0D6] space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
              Operational Challenge
            </div>
            <p className="text-sm text-[#3D3A35] leading-relaxed">{useCase.problemStatement}</p>
          </div>
          <div className="p-6 rounded-2xl bg-white border border-[#E6E0D6] space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#D94E28]">
              Emperor Nexus Workflow
            </div>
            <p className="text-sm text-[#141311] leading-relaxed">{useCase.solutionOverview}</p>
          </div>
        </div>

        {benefits.length > 0 && (
          <div className="p-7 rounded-2xl bg-white border border-[#E6E0D6] space-y-4">
            <h2 className="text-lg font-bold text-[#141311]">Key Workflow Capabilities</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {benefits.map((b, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-[#3D3A35]">
                  <span className="w-5 h-5 rounded-full bg-[#ECFDF3] text-[#166534] flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>{String(b)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {dialogue.length > 0 && (
          <div className="p-7 rounded-2xl bg-white border border-[#E6E0D6] space-y-4">
            <h2 className="text-lg font-bold text-[#141311]">Sample Playbook Dialogue</h2>
            <div className="space-y-3">
              {dialogue.map((turn: any, idx: number) => {
                const isAgent =
                  String(turn.speaker || '').toLowerCase().includes('ai') ||
                  String(turn.speaker || '').toLowerCase().includes('agent');
                return (
                  <div
                    key={idx}
                    className={`p-4 rounded-xl text-sm leading-relaxed ${
                      isAgent
                        ? 'bg-[#FAF8F5] border border-[#E6E0D6]'
                        : 'bg-[#F3EFE8] border border-[#E6E0D6]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#78716C] mb-1">
                      <span className={isAgent ? 'text-[#D94E28]' : 'text-[#141311]'}>
                        {turn.speaker}
                      </span>
                      <span>
                        {turn.language || ''} {turn.time ? `· ${turn.time}` : ''}
                      </span>
                    </div>
                    <p className="text-[#141311]">{turn.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="p-8 rounded-2xl bg-[#141311] text-[#FAF8F5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">
              Launch this {useCase.industry} workflow
            </h2>
            <p className="text-sm text-[#CFC7BA] mt-1">
              Create your workspace or schedule a live walkthrough tailored to your team.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#FAF8F5] text-[#141311] text-sm font-semibold"
            >
              <span>Start free</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/book-demo"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-white/20 text-[#FAF8F5] text-sm font-semibold"
            >
              <span>Book demo</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
