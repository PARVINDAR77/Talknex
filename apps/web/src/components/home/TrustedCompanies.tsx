import React from 'react';
import type { PublicPlatformStats } from '../../services/api';

interface TrustedCompaniesProps {
  stats?: PublicPlatformStats | null;
}

export function TrustedCompanies({ stats }: TrustedCompaniesProps) {
  if (!stats) return null;

  const items: Array<{ value: string; label: string }> = [
    {
      value:
        stats.supportedLanguagesCount > 0
          ? `${stats.supportedLanguagesCount} Languages`
          : 'Multilingual',
      label: 'Configured Indian & regional voices'
    },
    {
      value:
        stats.activeChannels.length > 0
          ? `${stats.activeChannels.length} Channels`
          : 'Voice · Chat · Script',
      label: stats.activeChannels.join(' · ') || 'Unified voice, chat & website script'
    },
    {
      value:
        stats.activeIntegrationsCount > 0
          ? `${stats.activeIntegrationsCount} Native`
          : 'Open Integrations',
      label: 'CRM, WhatsApp & website connectors'
    },
    stats.measuredAvgLatencyMs
      ? {
          value: `${stats.measuredAvgLatencyMs} ms`,
          label: `Measured avg reply (${stats.totalCallsHandled.toLocaleString('en-IN')} calls)`
        }
      : {
          value:
            stats.totalSipChannels > 0
              ? `${stats.totalSipChannels} Lines`
              : `${stats.activeUseCasesCount} Playbooks`,
          label:
            stats.totalSipChannels > 0
              ? 'Active concurrent calling capacity'
              : 'Configured industry playbooks'
        }
  ];

  return (
    <section className="bg-white border-b border-[#E4DFD5] py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-0 lg:divide-x lg:divide-[#E4DFD5]">
          {items.map((item, idx) => (
            <div key={item.label} className={`flex flex-col ${idx > 0 ? 'lg:pl-8' : ''}`}>
              <span className="font-mono text-lg sm:text-xl font-semibold text-[#141311] tabular-nums">
                {item.value}
              </span>
              <span className="text-xs sm:text-[13px] text-[#736E66] mt-0.5">{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
