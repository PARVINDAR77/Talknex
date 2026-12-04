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
      <body className="bg-[#FAF8F5] text-[#141311] min-h-screen flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full text-center space-y-5 bg-white border border-[#E6E0D6] rounded-3xl p-8 shadow-paper">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B91C1C]">
            Temporary Refresh Required
          </p>
          <h2 className="text-2xl font-bold text-[#141311]">Recovering Workspace</h2>
          <p className="text-sm text-[#57534E] leading-relaxed">
            The page refreshed during an update. Click below to reload cleanly.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="px-6 py-2.5 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] font-semibold text-sm transition-all active:scale-[0.98] cursor-pointer"
          >
            Reload Page
          </button>
        </div>
      </body>
    </html>
  );
}
