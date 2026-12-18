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
import { loginUser, registerUser } from '../../services/auth';

function sanitizeNextPath(nextParam: string | null): string | null {
  if (!nextParam) return null;
  const trimmed = nextParam.trim();
  // Reject non-relative paths, protocol-relative //, backslashes (/\evil.com), and control chars
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, 'https://placeholder.local');
    if (parsed.origin !== 'https://placeholder.local') return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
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

function TalkNexBrandMark() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2.5 text-[#17132A] hover:opacity-85 transition-opacity"
      style={{
        fontFamily: 'var(--font-inter-ui), Inter, Arial, sans-serif',
        fontWeight: 700,
        fontSize: '25px',
        letterSpacing: '-0.02em',
        lineHeight: 1
      }}
    >
      <img
        src="/images/brand-icon.svg"
        alt=""
        aria-hidden="true"
        className="w-8 h-8 object-contain shrink-0"
      />
      <span>Emperor Nexus</span>
    </Link>
  );
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialTab = searchParams.get('tab') === 'register' ? 'register' : 'signin';
  const [activeTab, setActiveTab] = useState<'signin' | 'register'>(initialTab);
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const sessionExpired = searchParams.get('reason') === 'expired';
  const selectedPlan = searchParams.get('plan');
  const selectedBilling = searchParams.get('billing');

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
      setError('Please agree to the Emperor Nexus Terms of Service and Privacy Policy to continue.');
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
    const target = nextPath && nextPath.startsWith('/app') ? nextPath : '/app';
    router.push(target);
  };

  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, text: '', color: 'bg-[#17132A]/15' };
    if (pass.length < 8) return { score: 1, text: 'Too short (min 8 chars)', color: 'bg-[#EE4B2B]' };
    const hasNumbers = /\d/.test(pass);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(pass);
    const hasUpper = /[A-Z]/.test(pass);
    if (pass.length >= 10 && hasNumbers && hasSpecial && hasUpper) {
      return { score: 3, text: 'Strong', color: 'bg-[#0C8F57]' };
    }
    return { score: 2, text: 'Good', color: 'bg-[#F8B51A]' };
  };

  const regStrength = getPasswordStrength(regPassword);

  const inputClass =
    'w-full px-3.5 py-2.5 min-h-[46px] rounded-[6px] bg-white border-2 border-[#17132A] text-[16px] text-[#17132A] placeholder:text-[#17132A]/45 focus:outline-none focus:ring-2 focus:ring-[#F8B51A] focus:border-[#3D22D6] transition-colors';

  return (
    <div
      className="min-h-screen bg-[#8E82F0] text-[#17132A] flex flex-col relative overflow-x-clip"
      style={{
        fontFamily: 'var(--font-barlow-semi), var(--font-baloo-bhai), "Arial Narrow", sans-serif'
      }}
    >
      {/* Subtle decorative rings matching homepage */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -right-[22vw] -bottom-[28vh] w-[72vmax] h-[72vmax] rounded-full border-[3px] border-[#F3EEE4]/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -right-[14vw] -bottom-[18vh] w-[54vmax] h-[54vmax] rounded-full border-[3px] border-[#F8B51A]/35"
      />

      {/* Floating Cream Top Bar (exact match to homepage .nav) */}
      <header className="sticky top-[10px] z-40 mx-[10px] mt-[10px] h-[64px] bg-[#F3EEE4] rounded-[6px] px-4 sm:px-6 flex items-center justify-between shadow-[0_6px_24px_-12px_rgba(23,19,42,0.35)]">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="text-[16px] font-semibold text-[#17132A] hover:text-[#EE4B2B] transition-colors"
          >
            &larr; Back to website
          </Link>
        </div>

        <div className="hidden sm:block absolute left-1/2 -translate-x-1/2">
          <TalkNexBrandMark />
        </div>
        <div className="sm:hidden">
          <TalkNexBrandMark />
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/demo-studio"
            className="hidden md:inline-flex items-center px-3.5 h-[44px] rounded-[6px] text-[16px] font-semibold text-[#17132A] hover:text-[#EE4B2B] transition-colors"
          >
            Demo Studio
          </Link>
          <Link
            href="/book-demo"
            className="inline-flex items-center justify-center px-4 sm:px-5 h-[48px] rounded-[6px] bg-[#17132A] hover:bg-[#EE4B2B] text-[#F3EEE4] hover:text-white text-[16px] font-bold transition-colors"
          >
            Book a demo
          </Link>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-10 py-10 sm:py-14">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Bold Editorial Pitch */}
          <div className="hidden lg:flex lg:col-span-6 flex-col items-start">
            <span className="inline-block bg-[#2A1152] text-[#F3EEE4] font-semibold text-[18px] px-4 py-1.5 -rotate-3 mb-5">
              Emperor Nexus Client Workspace
            </span>

            <h1
              className="uppercase text-[#F3EEE4] leading-[0.86] tracking-[0.005em] mb-6"
              style={{
                fontFamily: 'var(--font-passion-one), var(--font-baloo-bhai), Impact, sans-serif',
                fontWeight: 900,
                fontSize: 'clamp(58px, 6.2vw, 92px)'
              }}
            >
              One workspace
              <br />
              <span className="text-[#17132A]">for every call</span>
            </h1>

            <p className="text-[20px] leading-[1.4] font-medium text-[#17132A] max-w-[490px] mb-8">
              Upload your company documents, launch Hindi, Gujarati and English calling campaigns
              across phone and WhatsApp, and track ready-to-close leads in real time.
            </p>

            {/* Colour-blocked highlight cards matching homepage palette */}
            <div className="w-full max-w-[500px] space-y-3">
              {[
                {
                  bg: 'bg-[#F8B51A]',
                  text: 'text-[#17132A]',
                  iconBg: 'bg-[#17132A] text-[#F8B51A]',
                  line: 'Train voice agents on PDFs, websites and FAQs in minutes'
                },
                {
                  bg: 'bg-[#EE4B2B]',
                  text: 'text-[#17132A]',
                  iconBg: 'bg-[#17132A] text-[#F3EEE4]',
                  line: 'Automatic lead scoring with full call recordings & transcripts'
                },
                {
                  bg: 'bg-[#3D22D6]',
                  text: 'text-[#F3EEE4]',
                  iconBg: 'bg-[#F8B51A] text-[#17132A]',
                  line: 'WhatsApp voice calls, live API lookups & instant human handover'
                }
              ].map((item) => (
                <div
                  key={item.line}
                  className={`${item.bg} ${item.text} rounded-[10px] px-4 py-3.5 flex items-center gap-3.5 font-semibold text-[17px] leading-[1.3]`}
                >
                  <span
                    className={`${item.iconBg} w-7 h-7 rounded-full flex items-center justify-center shrink-0`}
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>
                  <span>{item.line}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Auth Card (Cream + Ink Print-Bold Frame) */}
          <div className="lg:col-span-6 w-full max-w-[480px] mx-auto">
            <div className="bg-[#F3EEE4] border-2 border-[#17132A] rounded-[12px] p-6 sm:p-8 shadow-[8px_8px_0_#17132A]">
              {/* Selected plan pill if coming from Pricing */}
              {selectedPlan && activeTab === 'register' && (
                <div className="mb-4 inline-flex items-center gap-2 bg-[#F8B51A] border-2 border-[#17132A] text-[#17132A] px-3 py-1 rounded-[6px] text-[14px] font-bold uppercase tracking-wide">
                  <span>
                    Selected plan: {selectedPlan}
                    {selectedBilling ? ` (${selectedBilling})` : ''}
                  </span>
                </div>
              )}

              {/* Tabs (matching homepage .tog pricing toggle) */}
              <div
                className="flex p-[5px] rounded-[8px] bg-[#17132A] mb-6"
                role="tablist"
                aria-label="Authentication mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'signin'}
                  onClick={() => handleTabSwitch('signin')}
                  className={`flex-1 min-h-[44px] rounded-[5px] text-[17px] font-bold transition-colors cursor-pointer ${
                    activeTab === 'signin'
                      ? 'bg-[#F8B51A] text-[#17132A]'
                      : 'text-[#F3EEE4] hover:text-[#F8B51A]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'register'}
                  onClick={() => handleTabSwitch('register')}
                  className={`flex-1 min-h-[44px] rounded-[5px] text-[17px] font-bold transition-colors cursor-pointer ${
                    activeTab === 'register'
                      ? 'bg-[#F8B51A] text-[#17132A]'
                      : 'text-[#F3EEE4] hover:text-[#F8B51A]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {error && (
                <div className="mb-5 p-3.5 rounded-[8px] bg-[#EE4B2B]/15 border-2 border-[#EE4B2B] text-[#17132A] text-[15px] font-semibold flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-[#EE4B2B] shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="mb-5 p-3.5 rounded-[8px] bg-[#0C8F57]/15 border-2 border-[#0C8F57] text-[#17132A] text-[15px] font-semibold flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#0C8F57] shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {activeTab === 'signin' ? (
                <form onSubmit={handleSignIn} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-[16px] font-bold text-[#17132A] mb-1.5"
                    >
                      Work Email
                    </label>
                    <input
                      id="login-email"
                      name="email"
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
                      <label
                        htmlFor="login-password"
                        className="block text-[16px] font-bold text-[#17132A]"
                      >
                        Password
                      </label>
                      <Link
                        href="/contact?subject=Password+Reset"
                        className="text-[14px] font-semibold text-[#2A1152] hover:text-[#EE4B2B] underline"
                      >
                        Need help signing in?
                      </Link>
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        name="password"
                        type={showLoginPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        required
                        className={`${inputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#17132A]/70 hover:text-[#17132A] cursor-pointer"
                      >
                        {showLoginPassword ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <Eye className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[52px] rounded-[6px] bg-[#17132A] hover:bg-[#EE4B2B] disabled:opacity-60 text-[#F3EEE4] hover:text-white text-[18px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer mt-2"
                  >
                    <span>{loading ? 'Signing in...' : 'Sign in to workspace'}</span>
                    {!loading && <ArrowRight className="w-5 h-5" />}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="block text-[15px] font-bold text-[#17132A] mb-1"
                    >
                      Full Name
                    </label>
                    <input
                      id="reg-name"
                      name="name"
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Aarav Mehta"
                      required
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-[15px] font-bold text-[#17132A] mb-1"
                    >
                      Work Email
                    </label>
                    <input
                      id="reg-email"
                      name="email"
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
                      <label
                        htmlFor="reg-company"
                        className="block text-[15px] font-bold text-[#17132A] mb-1"
                      >
                        Company Name
                      </label>
                      <input
                        id="reg-company"
                        name="company"
                        type="text"
                        value={regCompany}
                        onChange={(e) => setRegCompany(e.target.value)}
                        placeholder="Skyline Realty"
                        required
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-industry"
                        className="block text-[15px] font-bold text-[#17132A] mb-1"
                      >
                        Industry
                      </label>
                      <select
                        id="reg-industry"
                        name="industry"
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
                    <label
                      htmlFor="reg-password"
                      className="block text-[15px] font-bold text-[#17132A] mb-1"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        name="password"
                        type={showRegPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        required
                        className={`${inputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((prev) => !prev)}
                        aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#17132A]/70 hover:text-[#17132A] cursor-pointer"
                      >
                        {showRegPassword ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <Eye className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                    {regPassword && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-[#17132A]/15 overflow-hidden">
                          <div
                            className={`h-full ${regStrength.color} transition-all`}
                            style={{ width: `${(regStrength.score / 3) * 100}%` }}
                          />
                        </div>
                        <span className="text-[13px] font-semibold text-[#17132A]">
                          {regStrength.text}
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-confirm"
                      className="block text-[15px] font-bold text-[#17132A] mb-1"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-confirm"
                        name="confirmPassword"
                        type={showRegConfirmPassword ? 'text' : 'password'}
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        required
                        className={`${inputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                        aria-label={
                          showRegConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#17132A]/70 hover:text-[#17132A] cursor-pointer"
                      >
                        {showRegConfirmPassword ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <Eye className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 text-[14px] font-medium text-[#17132A] pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => setAgreeTerms(e.target.checked)}
                      className="mt-1 rounded accent-[#3D22D6] cursor-pointer"
                    />
                    <span>
                      I agree to the{' '}
                      <Link
                        href="/terms-of-service"
                        className="font-bold underline hover:text-[#EE4B2B]"
                      >
                        Terms of Service
                      </Link>{' '}
                      and{' '}
                      <Link
                        href="/privacy-policy"
                        className="font-bold underline hover:text-[#EE4B2B]"
                      >
                        Privacy Policy
                      </Link>
                      .
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[52px] rounded-[6px] bg-[#17132A] hover:bg-[#EE4B2B] disabled:opacity-60 text-[#F3EEE4] hover:text-white text-[18px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>{loading ? 'Creating workspace...' : 'Create free workspace'}</span>
                    {!loading && <ArrowRight className="w-5 h-5" />}
                  </button>
                </form>
              )}

              <div className="mt-6 pt-4 border-t-2 border-[#17132A]/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-[14px] font-semibold text-[#17132A]/80">
                <span>
                  Need a live walkthrough?{' '}
                  <Link
                    href="/book-demo"
                    className="text-[#17132A] font-bold underline hover:text-[#EE4B2B]"
                  >
                    Book a demo
                  </Link>
                </span>
                <Link
                  href="/admin/login"
                  className="text-[#2A1152] hover:text-[#EE4B2B] font-bold"
                >
                  Super Admin Console &rarr;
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
        <div className="min-h-screen bg-[#8E82F0] flex items-center justify-center">
          <div className="w-9 h-9 border-[3px] border-[#F3EEE4] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
