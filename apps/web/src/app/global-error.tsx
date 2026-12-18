'use client';

import React from 'react';

export default function GlobalError({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="bg-[#F5F4F0] text-[#141311] min-h-screen flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full text-center space-y-5 bg-white border border-[#DFD9CE] rounded-3xl p-8 shadow-[0_24px_64px_-20px_rgba(20,19,17,0.26)]">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-red-600">
            Temporary Refresh Required
          </p>
          <h2 className="text-2xl font-bold text-[#141311]">Recovering Workspace</h2>
          <p className="text-sm text-[#4B4742] leading-relaxed">
            The page refreshed during an update. Click below to reload cleanly.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="px-6 py-2.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white font-semibold text-sm transition-all active:scale-[0.98] cursor-pointer"
          >
            Reload Page
          </button>
        </div>
      </body>
    </html>
  );
}
