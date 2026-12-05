'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Check
} from 'lucide-react';
import { Logo } from '../../components/shared/Logo';
import { loginUser, registerUser } from '../../services/auth';

function sanitizeNextPath(nextParam: string | null): string | null {
  if (!nextParam) return null;
  if (!nextParam.startsWith('/') || nextParam.startsWith('//')) return null;
  return nextParam;
}

const INDUSTRIES = [
  'Real Estate',
  'E-commerce & D2C',
  'Healthcare & Clinics',
  'Education & EdTech',
  'Automotive',
  'Financial Services',
  'Hospitality',
  'Other'
];

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialTab = searchParams.get('tab') === 'register' ? 'register' : 'signin';
  const [activeTab, setActiveTab] = useState<'signin' | 'register'>(initialTab);
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const sessionExpired = searchParams.get('reason') === 'expired';

  // Sign In state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Register state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regCompany, setRegCompany] = useState('');
  const [regIndustry, setRegIndustry] = useState('Real Estate');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);

  // UI feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    sessionExpired ? 'Your session expired. Please sign in again.' : null
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'register') setActiveTab('register');
    else if (tabParam === 'signin') setActiveTab('signin');
  }, [searchParams]);

  const handleTabSwitch = (tab: 'signin' | 'register') => {
    setActiveTab(tab);
    setError(null);
    setSuccessMsg(null);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!loginEmail.trim()) {
      setError('Please enter your work or personal email address.');
      return;
    }
    if (!loginPassword) {
      setError('Please enter your account password.');
      return;
    }

    setLoading(true);
    const result = await loginUser({ email: loginEmail, password: loginPassword });
    setLoading(false);

    if (!result.success) {
      setError(result.error || 'Invalid email or password.');
      return;
    }

    setSuccessMsg(`Welcome back, ${result.user?.name || 'User'}. Opening your workspace...`);
    const target = nextPath && nextPath.startsWith('/app') ? nextPath : '/app';
    router.push(target);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!regName.trim() || regName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!regEmail.trim()) {
      setError('Please enter a valid business or personal email.');
      return;
    }
    if (!regCompany.trim() || regCompany.trim().length < 2) {
      setError('Please enter your company or workspace name.');
      return;
    }
    if (!regPassword || regPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('Passwords do not match. Please verify both password fields.');
      return;
    }
    if (!agreeTerms) {
      setError('Please agree to the TalkNex Terms of Service and Privacy Policy to continue.');
      return;
    }

    setLoading(true);
    const result = await registerUser({
      name: regName,
      email: regEmail,
      organizationName: regCompany,
      industry: regIndustry,
      password: regPassword
    });
    setLoading(false);

    if (!result.success) {
      setError(result.error || 'Unable to create workspace. Please review your details.');
      return;
    }

    setSuccessMsg(`Workspace created for ${result.user?.name}. Opening your workspace...`);
    router.push(nextPath || '/app');
  };

  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, text: '', color: 'bg-[#E6E0D6]' };
    if (pass.length < 8) return { score: 1, text: 'Too short (min 8 chars)', color: 'bg-[#B91C1C]' };
    const hasNumbers = /\d/.test(pass);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(pass);
    const hasUpper = /[A-Z]/.test(pass);
    if (pass.length >= 10 && hasNumbers && hasSpecial && hasUpper) {
      return { score: 3, text: 'Strong', color: 'bg-[#166534]' };
    }
    return { score: 2, text: 'Good', color: 'bg-[#B45309]' };
  };

  const regStrength = getPasswordStrength(regPassword);

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] text-sm text-[#141311] placeholder:text-[#78716C] focus:outline-none focus:bg-white focus:border-[#141311] transition-colors';

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] flex flex-col">
      {/* Calm Header */}
      <header className="w-full border-b border-[#E6E0D6] bg-[#FAF8F5]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between">
          <Logo variant="light" />
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="text-xs sm:text-sm font-medium text-[#57534E] hover:text-[#141311] transition-colors"
            >
              &larr; Back to website
            </Link>
            <Link
              href="/book-demo"
              className="hidden sm:inline-flex items-center px-4 py-2 rounded-full bg-white border border-[#E6E0D6] hover:border-[#CFC7BA] text-xs font-semibold text-[#141311] transition-colors"
            >
              Book a walkthrough
            </Link>
          </div>
        </div>
      </header>

      {/* Main Editorial Split */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Editorial Pitch (Desktop) */}
          <div className="hidden lg:flex lg:col-span-6 flex-col space-y-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
              TalkNex Client Workspace
            </p>
            <h1 className="font-editorial text-5xl text-[#141311] leading-[1.06]">
              One calm workspace for{' '}
              <span className="italic text-[#D94E28]">every call and lead.</span>
            </h1>
            <p className="text-base text-[#57534E] leading-relaxed">
              Upload your company brochures, launch Hindi, Gujarati, and English calling campaigns across phone and WhatsApp, and track ready-to-close buyers in real time.
            </p>

            <div className="pt-4 border-t border-[#E6E0D6] space-y-3 text-sm text-[#3D3A35]">
              {[
                'Train voice agents on your PDFs, website, and FAQs in minutes',
                'Automatic Hot, Warm, and Cold lead scoring with full call recordings',
                'Instant WhatsApp brochure follow-ups and live human call handoff'
              ].map((line) => (
                <div key={line} className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#ECFDF3] text-[#166534] flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>{line}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Form Card */}
          <div className="lg:col-span-6 w-full max-w-md mx-auto">
            <div className="bg-white border border-[#E6E0D6] rounded-[24px] p-6 sm:p-8 shadow-paper-lg">
              {/* Tabs */}
              <div className="flex p-1 rounded-full bg-[#F3EFE8] border border-[#E6E0D6] mb-6">
                <button
                  type="button"
                  onClick={() => handleTabSwitch('signin')}
                  className={`flex-1 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    activeTab === 'signin'
                      ? 'bg-[#141311] text-[#FAF8F5]'
                      : 'text-[#57534E] hover:text-[#141311]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => handleTabSwitch('register')}
                  className={`flex-1 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    activeTab === 'register'
                      ? 'bg-[#141311] text-[#FAF8F5]'
                      : 'text-[#57534E] hover:text-[#141311]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {error && (
                <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-[#B91C1C] text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="mb-5 p-3.5 rounded-xl bg-[#ECFDF3] border border-[#D1FAE5] text-[#166534] text-xs flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {activeTab === 'signin' ? (
                <form onSubmit={handleSignIn} className="space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-semibold text-[#141311] mb-1.5">
                      Work Email
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="login-password" className="block text-xs font-semibold text-[#141311]">
                        Password
                      </label>
                      <Link href="/contact?subject=Password+Reset" className="text-[11px] text-[#78716C] hover:text-[#D94E28]">
                        Need help signing in?
                      </Link>
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        required
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#141311] cursor-pointer"
                      >
                        {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-full bg-[#141311] hover:bg-[#24221F] disabled:opacity-60 text-[#FAF8F5] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer mt-2"
                  >
                    <span>{loading ? 'Signing in...' : 'Sign in to workspace'}</span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div>
                    <label htmlFor="reg-name" className="block text-xs font-semibold text-[#141311] mb-1">
                      Full Name
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Aarav Mehta"
                      required
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-semibold text-[#141311] mb-1">
                      Work Email
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="aarav@company.com"
                      required
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reg-company" className="block text-xs font-semibold text-[#141311] mb-1">
                        Company Name
                      </label>
                      <input
                        id="reg-company"
                        type="text"
                        value={regCompany}
                        onChange={(e) => setRegCompany(e.target.value)}
                        placeholder="Skyline Realty"
                        required
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-industry" className="block text-xs font-semibold text-[#141311] mb-1">
                        Industry
                      </label>
                      <select
                        id="reg-industry"
                        value={regIndustry}
                        onChange={(e) => setRegIndustry(e.target.value)}
                        className={inputClass}
                      >
                        {INDUSTRIES.map((ind) => (
                          <option key={ind} value={ind}>
                            {ind}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-password" className="block text-xs font-semibold text-[#141311] mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showRegPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        required
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((prev) => !prev)}
                        aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#141311] cursor-pointer"
                      >
                        {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {regPassword && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="flex-1 h-1 rounded-full bg-[#F3EFE8] overflow-hidden">
                          <div
                            className={`h-full ${regStrength.color} transition-all`}
                            style={{ width: `${(regStrength.score / 3) * 100}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-[#78716C]">{regStrength.text}</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="reg-confirm" className="block text-xs font-semibold text-[#141311] mb-1">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-confirm"
                        type={showRegConfirmPassword ? 'text' : 'password'}
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        required
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                        aria-label={showRegConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#141311] cursor-pointer"
                      >
                        {showRegConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-[#57534E] pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => setAgreeTerms(e.target.checked)}
                      className="mt-0.5 rounded accent-[#D94E28] cursor-pointer"
                    />
                    <span>
                      I agree to the{' '}
                      <Link href="/terms-of-service" className="text-[#141311] underline hover:text-[#D94E28]">
                        Terms of Service
                      </Link>{' '}
                      and{' '}
                      <Link href="/privacy-policy" className="text-[#141311] underline hover:text-[#D94E28]">
                        Privacy Policy
                      </Link>
                      .
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-full bg-[#141311] hover:bg-[#24221F] disabled:opacity-60 text-[#FAF8F5] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>{loading ? 'Creating workspace...' : 'Create free workspace'}</span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>
              )}

              <div className="mt-6 pt-5 border-t border-[#E6E0D6] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#78716C]">
                <span>
                  Need a live walkthrough?{' '}
                  <Link href="/book-demo" className="text-[#141311] font-semibold hover:text-[#D94E28]">
                    Book a demo
                  </Link>
                </span>
                <Link href="/admin/login" className="text-[#78716C] hover:text-[#141311] font-medium">
                  Super Admin Console →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-[#D94E28] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
