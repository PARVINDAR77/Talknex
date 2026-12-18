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
          <img
            src="/images/brand-icon.svg"
            alt=""
            aria-hidden="true"
            className="w-7 h-7 object-contain shrink-0 transition-transform duration-300 group-hover:scale-105"
          />
          <span
            className={`text-[19px] font-extrabold tracking-[-0.03em] leading-none ${
              isDark ? 'text-[#FAF8F5]' : 'text-[#141311]'
            }`}
          >
            Emperor Nexus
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
