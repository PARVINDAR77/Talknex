'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Cookie, Settings2, X } from 'lucide-react';

interface ConsentPreferences {
  version: number;
  essential: true;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

const CONSENT_STORAGE_KEY = 'talknex_cookie_consent_v1';

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [analytics, setAnalytics] = useState(true);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!raw) setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  const persistConsent = (nextAnalytics: boolean, nextMarketing: boolean) => {
    const prefs: ConsentPreferences = {
      version: 1,
      essential: true,
      analytics: nextAnalytics,
      marketing: nextMarketing,
      updatedAt: new Date().toISOString()
    };
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(prefs));
      window.dispatchEvent(new CustomEvent('talknex:cookie-consent', { detail: prefs }));
    } catch {
      // Ignore storage errors
    }
    setShowPrefs(false);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <>
      <div
        role="region"
        aria-label="Cookie and privacy preferences"
        className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-lg z-40 rounded-2xl bg-white border border-[#E6E0D6] text-[#141311] p-4 sm:p-5 shadow-paper-lg"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] text-[#D94E28] flex items-center justify-center shrink-0">
            <Cookie className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-xs sm:text-sm font-bold text-[#141311]">Your privacy &amp; cookie choices</h2>
              <button
                type="button"
                onClick={() => persistConsent(false, false)}
                aria-label="Close and keep essential cookies only"
                className="text-[#78716C] hover:text-[#141311] p-0.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] sm:text-xs text-[#57534E] leading-relaxed">
              We use essential cookies to keep your workspace signed in securely, and optional analytics to improve call quality and speed. Read our{' '}
              <Link href="/privacy-policy" className="text-[#D94E28] underline hover:text-[#BF3F1D]">
                Privacy Policy
              </Link>{' '}
              and{' '}
              <Link href="/cookie-policy" className="text-[#D94E28] underline hover:text-[#BF3F1D]">
                Cookie Policy
              </Link>
              .
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => persistConsent(true, true)}
                className="px-4 py-2 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-semibold transition-colors cursor-pointer"
              >
                Accept All
              </button>
              <button
                type="button"
                onClick={() => persistConsent(false, false)}
                className="px-4 py-2 rounded-full bg-[#F3EFE8] hover:bg-[#E6E0D6] text-[#141311] text-xs font-semibold transition-colors cursor-pointer"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={() => setShowPrefs(true)}
                className="px-3 py-2 rounded-full text-[#57534E] hover:text-[#141311] hover:bg-[#FAF8F5] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Manage Preferences</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {showPrefs && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cookie-prefs-title"
            className="w-full max-w-md rounded-2xl bg-white border border-[#E6E0D6] text-[#141311] p-5 sm:p-6 shadow-paper-lg space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E0D6]">
              <h3 id="cookie-prefs-title" className="text-base font-bold text-[#141311]">
                Manage Cookie Preferences
              </h3>
              <button
                type="button"
                onClick={() => setShowPrefs(false)}
                aria-label="Close preferences"
                className="text-[#78716C] hover:text-[#141311] p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-[#141311]">Essential Session Cookies</div>
                  <p className="text-[11px] text-[#57534E] mt-0.5">
                    Required for secure sign-in, form protection, and workspace navigation.
                  </p>
                </div>
                <span className="text-[10px] font-bold text-[#166534] bg-[#ECFDF3] border border-[#D1FAE5] px-2.5 py-0.5 rounded-full shrink-0">
                  Always On
                </span>
              </div>

              <label className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="font-bold text-[#141311]">Analytics &amp; Performance</div>
                  <p className="text-[11px] text-[#57534E] mt-0.5">
                    Helps us measure page speed and improve voice quality.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#D94E28] cursor-pointer"
                />
              </label>

              <label className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="font-bold text-[#141311]">Marketing &amp; Offers</div>
                  <p className="text-[11px] text-[#57534E] mt-0.5">
                    Measures relevance across partner channels.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={marketing}
                  onChange={(e) => setMarketing(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#D94E28] cursor-pointer"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => persistConsent(false, false)}
                className="px-4 py-2 rounded-full bg-[#F3EFE8] hover:bg-[#E6E0D6] text-[#141311] text-xs font-semibold cursor-pointer"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={() => persistConsent(analytics, marketing)}
                className="px-4 py-2 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-semibold cursor-pointer"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
