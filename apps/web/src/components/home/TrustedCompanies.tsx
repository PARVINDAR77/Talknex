import React from 'react';

const HIGHLIGHTS = [
  { value: '12+', label: 'Indian & regional languages' },
  { value: '24 / 7', label: 'Instant zero-wait pickup' },
  { value: 'Phone + WA', label: 'Unified voice & follow-up' },
  { value: 'TRAI Ready', label: 'DND & calling hours compliant' }
];

export function TrustedCompanies() {
  return (
    <section className="bg-[#F3EFE8] border-b border-[#E6E0D6] py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-0 lg:divide-x lg:divide-[#E6E0D6]">
          {HIGHLIGHTS.map((item, idx) => (
            <div
              key={item.label}
              className={`flex flex-col ${idx > 0 ? 'lg:pl-8' : ''}`}
            >
              <span className="font-mono text-lg sm:text-xl font-semibold text-[#141311] tabular-nums">
                {item.value}
              </span>
              <span className="text-xs sm:text-[13px] text-[#57534E] mt-0.5">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
