import React from 'react';
import Link from 'next/link';

interface LogoProps {
  variant?: 'light' | 'dark';
  showTagline?: boolean;
  className?: string;
}

export function Logo({ variant = 'light', showTagline = false, className = '' }: LogoProps) {
  const isDark = variant === 'dark';

  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 group ${className}`}>
      <div className="flex flex-col">
        <div className="flex items-center gap-2">
          <span
            className={`text-[19px] font-extrabold tracking-[-0.03em] leading-none ${
              isDark ? 'text-[#FAF8F5]' : 'text-[#141311]'
            }`}
          >
            TalkNex
          </span>
          {/* Minimal 5-bar Acoustic Signature Mark */}
          <span className="inline-flex items-center gap-[2.5px] h-5" aria-hidden="true">
            <span className="w-[2.5px] h-2 rounded-full bg-[#D94E28]/65 transition-transform duration-300 group-hover:scale-y-125" />
            <span className="w-[2.5px] h-4 rounded-full bg-[#D94E28] transition-transform duration-300 group-hover:scale-y-75" />
            <span className="w-[2.5px] h-5 rounded-full bg-[#D94E28] transition-transform duration-300 group-hover:scale-y-110" />
            <span className="w-[2.5px] h-3.5 rounded-full bg-[#D94E28]/80 transition-transform duration-300 group-hover:scale-y-125" />
            <span className="w-[2.5px] h-2 rounded-full bg-[#D94E28]/55 transition-transform duration-300 group-hover:scale-y-125" />
          </span>
        </div>
        {showTagline && (
          <span
            className={`text-[11px] mt-1 font-medium tracking-normal ${
              isDark ? 'text-[#A8A095]' : 'text-[#78716C]'
            }`}
          >
            Phone &amp; WhatsApp Voice Agents
          </span>
        )}
      </div>
    </Link>
  );
}
