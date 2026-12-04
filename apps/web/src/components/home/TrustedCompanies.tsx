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
          ? String(stats.supportedLanguagesCount)
          : 'Multilingual',
      label: 'Configured Indian & regional languages'
    },
    {
      value:
        stats.activeChannels.length > 0
          ? `${stats.activeChannels.length} Channels`
          : 'Phone + WA',
      label: stats.activeChannels.join(' · ') || 'Unified voice & follow-up'
    },
    {
      value:
        stats.activeIntegrationsCount > 0
          ? `${stats.activeIntegrationsCount} Native`
          : 'Open Webhooks',
      label: 'CRM, calendar & messaging integrations'
    },
    stats.measuredAvgLatencyMs
      ? {
          value: `${stats.measuredAvgLatencyMs} ms`,
          label: `Measured avg latency (${stats.totalCallsHandled.toLocaleString('en-IN')} calls)`
        }
      : {
          value:
            stats.totalSipChannels > 0
              ? `${stats.totalSipChannels} Lines`
              : `${stats.activeUseCasesCount} Playbooks`,
          label:
            stats.totalSipChannels > 0
              ? 'Active concurrent SIP capacity'
              : 'Configured industry call playbooks'
        }
  ];

  return (
    <section className="bg-[#F3EFE8] border-b border-[#E6E0D6] py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-0 lg:divide-x lg:divide-[#E6E0D6]">
          {items.map((item, idx) => (
            <div key={item.label} className={`flex flex-col ${idx > 0 ? 'lg:pl-8' : ''}`}>
              <span className="font-mono text-lg sm:text-xl font-semibold text-[#141311] tabular-nums">
                {item.value}
              </span>
              <span className="text-xs sm:text-[13px] text-[#57534E] mt-0.5">{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
