import React from 'react';
import Link from 'next/link';
import { Home, PhoneCall } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="bg-[#F5F4F0] min-h-screen text-[#141311] flex items-center justify-center px-4 pt-20">
      <div className="max-w-lg w-full text-center py-20 space-y-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#6D28D9]">
          Error 404 · Page Not Found
        </p>

        <h1 className="font-editorial text-7xl sm:text-8xl text-[#141311] leading-none">
          404
        </h1>

        <h2 className="font-editorial text-2xl sm:text-3xl text-[#141311]">
          This route is disconnected.
        </h2>

        <p className="text-sm sm:text-base text-[#4B4742] leading-relaxed max-w-md mx-auto">
          The page or voice agent route you are looking for has been moved, updated, or does not exist on EmperorNexus.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="px-6 py-3 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-all active:scale-[0.98] inline-flex items-center gap-2"
          >
            <Home className="w-4 h-4" />
            <span>Return to Homepage</span>
          </Link>

          <Link
            href="/product"
            className="px-6 py-3 rounded-full bg-white hover:bg-[#FAF9F6] border border-[#DFD9CE] text-[#141311] text-xs font-semibold transition-all active:scale-[0.98] inline-flex items-center gap-2"
          >
            <PhoneCall className="w-4 h-4 text-[#6D28D9]" />
            <span>Explore Platform</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
