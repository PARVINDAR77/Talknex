'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Crown
} from 'lucide-react';
import { Logo } from '../../../components/shared/Logo';
import { loginAdmin } from '../../../services/auth';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!email.trim()) {
      setError('Please enter your administrator work email.');
      return;
    }
    if (!password) {
      setError('Please enter your administrator password.');
      return;
    }

    setLoading(true);
    const result = await loginAdmin({ email, password });
    setLoading(false);

    if (!result.success) {
      setError(result.error || 'Access denied. Check your administrator email and password.');
      return;
    }

    setSuccessMsg(`Welcome back, ${result.user?.name}. Opening control plane...`);
    router.push('/admin/overview');
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] flex flex-col justify-between">
      {/* Top Bar */}
      <header className="w-full border-b border-[#E6E2DA] bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Logo variant="light" showTagline={false} />
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#141311] text-[#FAF8F5] text-[11px] font-semibold">
              <Crown className="w-3 h-3 text-[#F49378]" />
              <span>Super Admin Console</span>
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs font-medium">
            <Link href="/login" className="text-[#6B655D] hover:text-[#141311] transition-colors">
              Customer Login
            </Link>
            <Link
              href="/"
              className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] text-[#141311] hover:bg-[#FAF8F5] transition-colors"
            >
              Back to Website
            </Link>
          </div>
        </div>
      </header>

      {/* Main Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl border border-[#E6E2DA] shadow-sm overflow-hidden">
            {/* Charcoal Executive Crown Header */}
            <div className="bg-[#141311] px-7 py-6 text-[#FAF8F5]">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[#F49378] mb-2">
                <ShieldCheck className="w-4 h-4" />
                <span>Restricted Platform Area</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight">Super Admin Sign In</h1>
              <p className="text-xs text-[#A9A299] mt-1.5 leading-relaxed">
                Manage customer workspaces, subscriptions, telecom lines, pricing, and platform health.
              </p>
            </div>

            <div className="p-7">
              {error && (
                <div
                  role="alert"
                  className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              {successMsg && (
                <div
                  role="status"
                  className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  <span className="leading-relaxed">{successMsg}</span>
                </div>
              )}

              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div>
                  <label htmlFor="admin-email" className="block text-xs font-semibold text-[#141311] mb-1.5">
                    Administrator Email <span className="text-[#D94E28]">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8A837A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@talknex.com"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DED9CE] text-sm text-[#141311] placeholder:text-[#9A9389] focus:outline-none focus:bg-white focus:border-[#D94E28] focus:ring-2 focus:ring-[#D94E28]/15 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-password" className="block text-xs font-semibold text-[#141311] mb-1.5">
                    Password <span className="text-[#D94E28]">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#8A837A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter administrator password"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DED9CE] text-sm text-[#141311] placeholder:text-[#9A9389] focus:outline-none focus:bg-white focus:border-[#D94E28] focus:ring-2 focus:ring-[#D94E28]/15 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#6B655D] hover:text-[#141311] transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-[#6B655D] pt-1">
                  <span>Keep you signed in securely</span>
                  <span className="font-medium text-[#141311]">Activity Logged</span>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 rounded-xl bg-[#D94E28] hover:bg-[#BF411F] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <span>Signing in...</span>
                  ) : (
                    <>
                      <span>Sign In to Admin Console</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-[#EFECE6] text-center text-xs text-[#6B655D]">
                Looking for your business workspace?{' '}
                <Link href="/login" className="text-[#D94E28] font-semibold hover:underline">
                  Open Customer Portal
                </Link>
              </div>
            </div>
          </div>

          <p className="mt-5 text-center text-[11px] text-[#7A736A]">
            &copy; {new Date().getFullYear()} Emperor Smart Solutions Pvt Ltd · All administrative actions are recorded.
          </p>
        </div>
      </main>
    </div>
  );
}
