'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Header } from './Header';
import { Footer } from './Footer';
import { VoiceCallWidget } from '../voice/VoiceCallWidget';
import { CookieConsentBanner } from './CookieConsentBanner';

export function ShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith('/admin');
  const isPortal = pathname === '/app' || pathname?.startsWith('/app/');
  const isAuthPage = pathname === '/login' || pathname === '/register';

  if (isAdmin) {
    return <div className="min-h-screen bg-[#FAF8F5] text-[#141311]">{children}</div>;
  }

  if (isPortal) {
    return <div className="min-h-screen bg-[#FAF8F5] text-[#141311]">{children}</div>;
  }

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] text-[#141311]">
        {children}
        <CookieConsentBanner />
      </div>
    );
  }

  return (
    <>
      <Header />
      <main className="flex-1 overflow-x-clip">{children}</main>
      <Footer />
      <VoiceCallWidget />
      <CookieConsentBanner />
    </>
  );
}
