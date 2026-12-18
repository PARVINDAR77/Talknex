import React from 'react';
import Link from 'next/link';
import { Home, PhoneCall } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="bg-[#FAF8F5] min-h-screen text-[#141311] flex items-center justify-center px-4 pt-20">
      <div className="max-w-lg w-full text-center py-20 space-y-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D94E28]">
          Error 404 · Page Not Found
        </p>

        <h1 className="font-editorial text-7xl sm:text-8xl text-[#141311] leading-none">
          404
        </h1>

        <h2 className="font-editorial text-2xl sm:text-3xl text-[#141311]">
          This line is disconnected.
        </h2>

        <p className="text-sm sm:text-base text-[#57534E] leading-relaxed max-w-md mx-auto">
          The page or voice agent route you are looking for has been moved, updated, or does not exist on Emperor Nexus.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="px-6 py-3 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-semibold transition-all active:scale-[0.98] inline-flex items-center gap-2"
          >
            <Home className="w-4 h-4" />
            <span>Return to Homepage</span>
          </Link>

          <Link
            href="/product"
            className="px-6 py-3 rounded-full bg-white hover:bg-[#F3EFE8] border border-[#E6E0D6] hover:border-[#CFC7BA] text-[#141311] text-xs font-semibold transition-all active:scale-[0.98] inline-flex items-center gap-2"
          >
            <PhoneCall className="w-4 h-4 text-[#D94E28]" />
            <span>Explore Platform</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
