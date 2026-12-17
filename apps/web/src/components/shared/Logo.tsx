import React from 'react';
import Link from 'next/link';

interface LogoProps {
  variant?: 'light' | 'dark' | 'monochrome';
  showTagline?: boolean;
  className?: string;
  href?: string | null;
}

export function Logo({
  variant = 'light',
  showTagline = false,
  className = '',
  href = '/'
}: LogoProps) {
  const isMonochrome = variant === 'monochrome';
  const isLight = variant === 'light';

  const imgClass = isMonochrome
    ? 'h-7 sm:h-8 w-auto object-contain grayscale brightness-150 contrast-125 opacity-90 group-hover:opacity-100 transition-opacity'
    : 'h-7 sm:h-8 w-auto object-contain';

  const imageNode = (
    <img
      src="/logo.png"
      alt="EmperorNexus"
      width={1820}
      height={520}
      className={imgClass}
    />
  );

  const lockup = (
    <div className="flex flex-col">
      {isLight ? (
        <span className="inline-flex items-center rounded-full bg-[#111114] px-3.5 py-1.5 shadow-[0_2px_10px_rgba(20,19,17,0.12)] border border-[#141311]/10 transition-transform duration-200 group-hover:scale-[1.015]">
          {imageNode}
        </span>
      ) : (
        imageNode
      )}
      {showTagline && (
        <span
          className={`text-[11px] mt-2 font-medium tracking-normal ${
            isLight ? 'text-[#736E66]' : 'text-[#A8A49B]'
          }`}
        >
          AI Voice Calls · AI Chat · Website Script
        </span>
      )}
    </div>
  );

  if (href === null) {
    return <div className={`inline-flex items-center gap-2.5 group ${className}`}>{lockup}</div>;
  }

  return (
    <Link href={href} className={`inline-flex items-center gap-2.5 group ${className}`}>
      {lockup}
    </Link>
  );
}
