import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { api } from '../../../services/api';

export const dynamic = 'force-dynamic';

function cleanCopy(val: string | null | undefined): string {
  return String(val || '')
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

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
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] pt-28 pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <Link
          href="/use-cases"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B4742] hover:text-[#141311]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All industry playbooks</span>
        </Link>

        <div className="space-y-4">
          <span className="inline-block px-3 py-1 rounded-full bg-[#111114]/15 border border-[#6D28D9]/25 text-[#6D28D9] text-[11px] font-bold uppercase tracking-wider">
            {useCase.industry}
          </span>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {cleanCopy(useCase.title)}
          </h1>
          <p className="text-base sm:text-lg text-[#4B4742] leading-relaxed max-w-3xl">
            {cleanCopy(useCase.summary)}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-2xl bg-white border border-[#E4DFD5] space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#736E66]">
              Operational Challenge
            </div>
            <p className="text-sm text-[#4B4742] leading-relaxed">
              {cleanCopy(useCase.problemStatement)}
            </p>
          </div>
          <div className="p-6 rounded-2xl bg-white border border-[#6D28D9]/25 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
              EmperorNexus Workflow
            </div>
            <p className="text-sm text-[#141311] leading-relaxed">
              {cleanCopy(useCase.solutionOverview)}
            </p>
          </div>
        </div>

        {benefits.length > 0 && (
          <div className="p-7 rounded-2xl bg-white border border-[#E4DFD5] space-y-4">
            <h2 className="text-lg font-bold text-[#141311]">Key Workflow Capabilities</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {benefits.map((b, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-[#4B4742]">
                  <span className="w-5 h-5 rounded-full bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>{cleanCopy(String(b))}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {dialogue.length > 0 && (
          <div className="p-7 rounded-2xl bg-white border border-[#E4DFD5] space-y-4">
            <h2 className="text-lg font-bold text-[#141311]">Sample Playbook Dialogue</h2>
            <div className="space-y-3">
              {dialogue.map((turn: any, idx: number) => {
                const lower = String(turn.speaker || '').toLowerCase();
                const isAgent =
                  lower.includes('ai') ||
                  lower.includes('agent') ||
                  lower.includes('talknex') ||
                  lower.includes('emperornexus');
                return (
                  <div
                    key={idx}
                    className={`p-4 rounded-xl text-sm leading-relaxed ${
                      isAgent
                        ? 'bg-[#F5F4F0] border border-[#E4DFD5]'
                        : 'bg-[#FAF9F6] border border-[#E4DFD5]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#736E66] mb-1">
                      <span className={isAgent ? 'text-[#6D28D9]' : 'text-[#0F766E]'}>
                        {cleanCopy(turn.speaker)}
                      </span>
                      <span>
                        {turn.language || ''} {turn.time ? `· ${turn.time}` : ''}
                      </span>
                    </div>
                    <p className="text-[#141311]">{cleanCopy(turn.text)}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="p-8 rounded-2xl bg-white border border-[#6D28D9]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl text-[#141311]">
              Launch this {useCase.industry} workflow
            </h2>
            <p className="text-sm text-[#4B4742] mt-1">
              Create your workspace or schedule a live walkthrough tailored to your team.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-sm font-semibold"
            >
              <span>Start free</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/book-demo"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#F5F4F0] border border-[#D6D0C4] text-[#141311] text-sm font-semibold"
            >
              <span>Book demo</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
