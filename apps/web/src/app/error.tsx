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
    console.error('EmperorNexus App Router caught error:', error);
  }, [error]);

  return (
    <div className="bg-[#F5F4F0] min-h-screen text-[#141311] flex items-center justify-center px-4 pt-20">
      <div className="max-w-lg w-full text-center py-20 space-y-6">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-500/10 border border-red-500/30 text-xs font-semibold text-red-600">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>Temporary Connection Interruption</span>
        </div>

        <h1 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-tight">
          Something went wrong.
        </h1>

        <p className="text-sm sm:text-base text-[#4B4742] leading-relaxed max-w-md mx-auto">
          We encountered an unexpected issue while loading this page. Click below to retry cleanly.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="px-6 py-3 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-all active:scale-[0.98] inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Try Again</span>
          </button>

          <Link
            href="/"
            className="px-6 py-3 rounded-full bg-white hover:bg-[#FAF9F6] border border-[#DFD9CE] text-[#141311] text-xs font-semibold transition-all active:scale-[0.98] inline-flex items-center gap-2"
          >
            <Home className="w-4 h-4 text-[#6D28D9]" />
            <span>Back to Homepage</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
