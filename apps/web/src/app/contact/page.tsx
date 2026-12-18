'use client';

import React, { useEffect, useState } from 'react';
import { Mail, Phone, MapPin, Building, Send, CheckCircle2, AlertCircle, Sparkles, Clock, ShieldCheck } from 'lucide-react';
import type { WebsiteSettingModel } from '@talknex/shared';
import { api } from '../../services/api';
import { CtaBanner } from '../../components/home/CtaBanner';
import { ScrollReveal } from '../../components/shared/ScrollReveal';

export default function ContactPage() {
  const [settings, setSettings] = useState<WebsiteSettingModel | null>(null);

  useEffect(() => {
    let active = true;
    api.getWebsiteSettings().then((data) => {
      if (active && data) setSettings(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    industry: 'Real Estate',
    message: '',
    consent: true,
    honeypot: ''
  });

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await api.submitContact({
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        company: formData.company,
        industry: formData.industry,
        message: formData.message,
        consent: formData.consent,
        sourcePage: '/contact',
        honeypot: formData.honeypot
      });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed. Please check your details.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#FAF8F5] min-h-screen overflow-x-hidden">
      {/* Dark Hero Header */}
      <section className="relative pt-36 pb-24 bg-[#FAF8F5] text-[#141311] border-b border-[#E6E0D6] overflow-hidden ">

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E6E0D6] shadow-paper text-xs font-semibold text-[#D94E28] mb-6 backdrop-blur-md">
            <Mail className="w-3.5 h-3.5" />
            <span>Direct Enterprise Support & Sales</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-editorial font-normal tracking-tight text-[#141311] mb-6">
            Connect with{' '}
            <span className="italic text-[#D94E28]">
              Emperor Nexus Voice Architects
            </span>
          </h1>

          <p className="text-base sm:text-lg text-[#57534E] max-w-3xl mx-auto leading-relaxed mb-10">
            Have questions about regional Indian language accuracy, high-concurrency SIP trunking, or custom enterprise CRM workflows? Our voice engineers are ready to assist.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-mono text-[#57534E]">
            <div className="px-4 py-2 rounded-xl bg-white border border-[#E6E0D6] shadow-paper backdrop-blur">
              <span className="text-[#D94E28] font-bold">Direct Team</span> Sales &amp; Support
            </div>
            <div className="px-4 py-2 rounded-xl bg-white border border-[#E6E0D6] shadow-paper backdrop-blur">
              <span>Voice Onboarding Specialists</span>
            </div>
            <div className="px-4 py-2 rounded-xl bg-white border border-[#E6E0D6] shadow-paper backdrop-blur">
              <span className="text-[#D94E28] font-bold">Pan-India</span> Deployment Support
            </div>
          </div>
        </div>
      </section>

      {/* Main Split Contact Layout */}
      <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 overflow-x-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Left Column: Direct Office & Corporate Details */}
          <div className="lg:col-span-5">
            <ScrollReveal direction="right" delay={100} className="space-y-6">
              <div className="p-8 sm:p-10 rounded-3xl bg-[#141311] text-white shadow-2xl relative overflow-hidden ">
                <div className="absolute top-0 right-0 w-48 h-48 bg-[#D94E28]/10 rounded-full blur-3xl pointer-events-none"></div>

                <span className="text-xs font-bold uppercase tracking-wider text-[#F07A57] mb-2 block">
                  {settings?.companyName || 'Emperor Smart Solutions'}
                </span>
                <h2 className="text-2xl font-extrabold text-white mb-6">Direct Contact Details</h2>

                <div className="space-y-6 text-xs sm:text-sm">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-[#D94E28] shrink-0 border border-white/10">
                      <Mail className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400 font-medium">Sales &amp; Inquiries</div>
                      <a
                        href={`mailto:${settings?.salesEmail || 'sales@talknex.com'}`}
                        className="font-bold text-white hover:text-[#D94E28] transition-colors"
                      >
                        {settings?.salesEmail || 'Loading...'}
                      </a>
                      <div className="text-xs text-slate-400 font-medium mt-2">Technical Support</div>
                      <a
                        href={`mailto:${settings?.supportEmail || 'support@talknex.com'}`}
                        className="font-bold text-white hover:text-[#D94E28] transition-colors"
                      >
                        {settings?.supportEmail || 'Loading...'}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-[#D94E28] shrink-0 border border-white/10">
                      <Phone className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400 font-medium">Business Helpline</div>
                      <div className="font-bold text-white">{settings?.contactPhone || 'Loading...'}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">Monday – Friday: 9:00 AM – 7:00 PM IST</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-[#D94E28] shrink-0 border border-white/10">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400 font-medium">Office Address</div>
                      <div className="font-semibold text-white">{settings?.companyName || 'Emperor Smart Solutions'}</div>
                      <div className="text-slate-400 text-xs">{settings?.address || 'Loading address...'}</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-white border border-[#E6E0D6] shadow-soft-card">
                <div className="flex items-center gap-2 text-xs font-bold text-[#141311] mb-2">
                  <ShieldCheck className="w-4 h-4 text-[#D94E28]" />
                  <span>Enterprise Data Privacy Guarantee</span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  All communications and audio records are protected with modern encryption in compliance with Indian DPDP regulations.
                </p>
              </div>
            </ScrollReveal>
          </div>

          {/* Right Column: Interactive Form */}
          <div className="lg:col-span-7">
            <ScrollReveal direction="left" delay={200}>
            <div className="p-8 sm:p-12 rounded-3xl bg-white border border-[#E6E0D6] shadow-soft-card">
              {success ? (
                <div className="text-center py-12 space-y-4">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 text-[#D94E28] flex items-center justify-center mx-auto shadow-sm">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <h3 className="text-2xl font-extrabold text-[#141311]">Enquiry Received</h3>
                  <p className="text-sm text-[#57534E] max-w-md mx-auto leading-relaxed">
                    Thank you, <span className="font-semibold text-[#141311]">{formData.name}</span>. Your inquiry has been securely persisted. A senior Emperor Nexus voice architect will contact you within 2 business hours.
                  </p>
                  <button
                    onClick={() => {
                      setSuccess(false);
                      setFormData({
                        name: '',
                        email: '',
                        phone: '',
                        company: '',
                        industry: 'Real Estate',
                        message: '',
                        consent: true,
                        honeypot: ''
                      });
                    }}
                    className="mt-4 px-6 py-2.5 rounded-full bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
                  >
                    Submit Another Inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-[#141311] mb-1">
                      Send Us an Inquiry
                    </h3>
                    <p className="text-xs text-slate-500 mb-6">
                      Fill out the form below and our team will review your inquiry promptly.
                    </p>
                  </div>

                  {error && (
                    <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Honeypot field for bot filtering */}
                  <input
                    type="text"
                    name="honeypot"
                    value={formData.honeypot}
                    onChange={(e) => setFormData({ ...formData, honeypot: e.target.value })}
                    className="hidden"
                    tabIndex={-1}
                    autoComplete="off"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="e.g. Vikram Sharma"
                        className="w-full px-4 py-3 rounded-xl border border-slate-300 text-xs text-[#141311] focus:outline-none focus:border-[#141311] focus:ring-1 focus:ring-[#141311]/10"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Work Email *</label>
                      <input
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="vikram@company.com"
                        className="w-full px-4 py-3 rounded-xl border border-slate-300 text-xs text-[#141311] focus:outline-none focus:border-[#141311] focus:ring-1 focus:ring-[#141311]/10"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number *</label>
                      <input
                        type="tel"
                        required
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="+91 98765 XXXXX"
                        className="w-full px-4 py-3 rounded-xl border border-slate-300 text-xs text-[#141311] focus:outline-none focus:border-[#141311] focus:ring-1 focus:ring-[#141311]/10"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Company / Organization *</label>
                      <input
                        type="text"
                        required
                        value={formData.company}
                        onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                        placeholder="Company Pvt Ltd"
                        className="w-full px-4 py-3 rounded-xl border border-slate-300 text-xs text-[#141311] focus:outline-none focus:border-[#141311] focus:ring-1 focus:ring-[#141311]/10"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Primary Industry Vertical *</label>
                    <select
                      value={formData.industry}
                      onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-xs text-[#141311] focus:outline-none focus:border-[#141311] focus:ring-1 focus:ring-[#141311]/10 bg-white"
                    >
                      <option value="Real Estate">Real Estate & Developers</option>
                      <option value="Healthcare">Healthcare & Clinics</option>
                      <option value="Education">Education & EdTech</option>
                      <option value="E-commerce">E-commerce & Retail</option>
                      <option value="Automotive">Automotive & Dealerships</option>
                      <option value="Manufacturing">Manufacturing & Logistics</option>
                      <option value="Hospitality">Hospitality & Travel</option>
                      <option value="Other">Other Enterprise</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Message or Use Case Details *</label>
                    <textarea
                      required
                      rows={4}
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      placeholder="Tell us about your call volumes, preferred Indian languages, and telephony systems..."
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-xs text-[#141311] focus:outline-none focus:border-[#141311] focus:ring-1 focus:ring-[#141311]/10"
                    />
                  </div>

                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      id="consent"
                      checked={formData.consent}
                      onChange={(e) => setFormData({ ...formData, consent: e.target.checked })}
                      className="mt-1 rounded text-[#D94E28] focus:ring-[#141311]/10"
                    />
                    <label htmlFor="consent" className="text-xs text-slate-500 leading-relaxed">
                      I agree to allow Emperor Smart Solutions / Emperor Nexus to contact me via phone or email regarding this inquiry. We respect your privacy and never sell data.
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !formData.consent}
                    className="w-full py-4 rounded-xl bg-[#D94E28] hover:bg-[#BF3F1D] text-white text-sm font-bold shadow-paper hover:shadow-paper transition-all duration-200 transform hover:-translate-y-0.5 flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading ? (
                      <span>Submitting Inquiry...</span>
                    ) : (
                      <>
                        <span>Submit Enterprise Inquiry</span>
                        <Send className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <CtaBanner />
    </div>
  );
}
