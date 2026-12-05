'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import {
  AuthUser,
  fetchCurrentAdminSession,
  getAdminUser,
  isAdminRole,
  subscribeAdminAuth
} from '../../services/auth';

interface AdminLayoutProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
}

export function AdminLayout({ children, title, subtitle }: AdminLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [adminUser, setAdminUser] = useState<AuthUser | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const isLoginPage = pathname === '/admin/login';

  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSidebarOpen]);

  useEffect(() => {
    if (isLoginPage) {
      setIsChecking(false);
      return;
    }

    let cancelled = false;

    const verifySession = async () => {
      const session = await fetchCurrentAdminSession();
      if (cancelled) return;

      const currentAdmin = getAdminUser();
      if (!session || !currentAdmin || !isAdminRole(currentAdmin)) {
        setAdminUser(null);
        setIsChecking(false);
        router.replace('/admin/login');
        return;
      }

      setAdminUser(currentAdmin);
      setIsChecking(false);
    };

    verifySession();
    const unsubscribe = subscribeAdminAuth(() => {
      const latest = getAdminUser();
      if (!latest) {
        setAdminUser(null);
        router.replace('/admin/login');
      } else {
        setAdminUser(latest);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [pathname, isLoginPage, router]);

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (isChecking) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] text-[#141311] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 border-2 border-[#D94E28] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-[#6B655D]">
            Checking administrator session...
          </p>
        </div>
      </div>
    );
  }

  if (!adminUser) {
    return null;
  }

  return (
    <div className="flex h-screen bg-[#FAF8F5] text-[#141311] font-sans antialiased overflow-hidden">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <AdminHeader
          title={title}
          subtitle={subtitle}
          mobileOpen={mobileSidebarOpen}
          onToggleMobileSidebar={() => setMobileSidebarOpen((v) => !v)}
        />
        <main className="flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7 overflow-y-auto">
          <div className="max-w-[1440px] mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
