'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertCircle, RotateCcw, Home } from 'lucide-react';

export default function ErrorBoundary({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Emperor Nexus App Router caught error:', error);
  }, [error]);

  return (
    <div className="bg-[#FAF8F5] min-h-screen text-[#141311] flex items-center justify-center px-4 pt-20">
      <div className="max-w-lg w-full text-center py-20 space-y-6">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-50 border border-red-200 text-xs font-semibold text-[#B91C1C]">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>Temporary Connection Interruption</span>
        </div>

        <h1 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-tight">
          Something went wrong.
        </h1>

        <p className="text-sm sm:text-base text-[#57534E] leading-relaxed max-w-md mx-auto">
          We encountered an unexpected issue while loading this page. Click below to retry cleanly.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="px-6 py-3 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-semibold transition-all active:scale-[0.98] inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Try Again</span>
          </button>

          <Link
            href="/"
            className="px-6 py-3 rounded-full bg-white hover:bg-[#F3EFE8] border border-[#E6E0D6] hover:border-[#CFC7BA] text-[#141311] text-xs font-semibold transition-all active:scale-[0.98] inline-flex items-center gap-2"
          >
            <Home className="w-4 h-4 text-[#D94E28]" />
            <span>Back to Homepage</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
