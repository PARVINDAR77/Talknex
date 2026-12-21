'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { WebsiteSettingModel } from '@talknex/shared';
import { api, NavigationResponse } from '../../services/api';
import { Header } from './Header';
import { Footer } from './Footer';
import { VoiceCallWidget } from '../voice/VoiceCallWidget';
import { CookieConsentBanner } from './CookieConsentBanner';
import { SmoothScrollProvider } from '../shared/SmoothScrollProvider';

export function ShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith('/admin');
  const isPortal = pathname === '/app' || pathname?.startsWith('/app/');
  const isAuthPage = pathname === '/login' || pathname === '/register';
  const isKineticHome = pathname === '/';
  const isDemoStudio = pathname === '/demo-studio';
  const isEmbedPage = pathname?.startsWith('/embed');

  const [navigation, setNavigation] = useState<NavigationResponse | null>(null);
  const [settings, setSettings] = useState<WebsiteSettingModel | null>(null);

  useEffect(() => {
    if (isAdmin || isPortal || isAuthPage || isKineticHome || isDemoStudio || isEmbedPage) return;
    let active = true;
    Promise.all([api.getNavigation(), api.getWebsiteSettings()]).then(([nav, site]) => {
      if (!active) return;
      if (nav) setNavigation(nav);
      if (site) setSettings(site);
    });
    return () => {
      active = false;
    };
  }, [isAdmin, isPortal, isAuthPage, isKineticHome, isDemoStudio, isEmbedPage]);

  if (isKineticHome) {
    return (
      <>
        {children}
        <VoiceCallWidget />
        <CookieConsentBanner variant="light" />
      </>
    );
  }

  if (isDemoStudio) {
    return (
      <>
        {children}
        <CookieConsentBanner variant="light" />
      </>
    );
  }

  if (isEmbedPage) {
    return <div className="min-h-screen bg-[#F5F4F0] text-[#141311]">{children}</div>;
  }

  if (isAdmin) {
    return <div className="min-h-screen bg-[#FAF8F5] text-[#141311]">{children}</div>;
  }

  if (isPortal) {
    return <div className="min-h-screen bg-[#FAF8F5] text-[#141311]">{children}</div>;
  }

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-[#F5F4F0] text-[#141311]">
        {children}
        <CookieConsentBanner variant="light" />
      </div>
    );
  }

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen flex flex-col bg-[#F5F4F0] text-[#141311]">
        <Header navigation={navigation} />
        <main className="flex-1 overflow-x-clip">{children}</main>
        <Footer navigation={navigation} settings={settings} />
        <VoiceCallWidget />
        <CookieConsentBanner variant="light" />
      </div>
    </SmoothScrollProvider>
  );
}
