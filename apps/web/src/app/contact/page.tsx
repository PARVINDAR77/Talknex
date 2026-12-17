'use client';

import React, { useEffect, useState } from 'react';
import { Mail, Phone, MapPin, Send, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';
import type { WebsiteSettingModel } from '@talknex/shared';
import { api } from '../../services/api';
import { CtaBanner } from '../../components/home/CtaBanner';
import { ScrollReveal } from '../../components/shared/ScrollReveal';

function cleanBrand(val: string | null | undefined, fallback: string): string {
  if (!val) return fallback;
  const lower = val.toLowerCase();
  if (lower.includes('talknex') || lower.includes('emperor smart solutions')) return fallback;
  return val;
}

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

  const salesEmail = cleanBrand(settings?.salesEmail, 'sales@emperornexus.com');
  const supportEmail = cleanBrand(settings?.supportEmail, 'support@emperornexus.com');

  return (
    <div className="bg-[#F5F4F0] text-[#141311] min-h-screen overflow-x-hidden">
      <section className="relative pt-36 pb-20 bg-[#F5F4F0] border-b border-[#E4DFD5]">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#6D28D9]/25 text-xs font-semibold text-[#6D28D9] mb-6">
            <Mail className="w-3.5 h-3.5" />
            <span>Direct Platform Support &amp; Sales</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-editorial font-bold tracking-tight text-[#141311] mb-6">
            Connect with{' '}
            <span className="text-[#6D28D9]">EmperorNexus Specialists</span>
          </h1>

          <p className="text-base sm:text-lg text-[#4B4742] max-w-3xl mx-auto leading-relaxed mb-10">
            Have questions about AI voice calls, AI website &amp; WhatsApp chat, or embedding our 1-line script? Our onboarding team is ready to assist.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-mono text-[#4B4742]">
            <div className="px-4 py-2 rounded-xl bg-white border border-[#DFD9CE]">
              <span className="text-[#6D28D9] font-bold">Direct Team</span> Sales &amp; Support
            </div>
            <div className="px-4 py-2 rounded-xl bg-white border border-[#DFD9CE]">
              <span>Voice &amp; Chat Onboarding</span>
            </div>
            <div className="px-4 py-2 rounded-xl bg-white border border-[#DFD9CE]">
              <span className="text-[#0F766E] font-bold">Pan-India</span> Deployment Support
            </div>
          </div>
        </div>
      </section>

      <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 overflow-x-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5">
            <ScrollReveal direction="right" delay={100} className="space-y-6">
              <div className="p-8 sm:p-10 rounded-3xl bg-white border border-[#DFD9CE] shadow-[0_24px_64px_-20px_rgba(20,19,17,0.26)] relative overflow-hidden">
                <div className="absolute top-0 right-0 w-48 h-48 bg-[#111114]/15 rounded-full blur-3xl pointer-events-none" />

                <span className="text-xs font-bold uppercase tracking-wider text-[#6D28D9] mb-2 block">
                  EmperorNexus
                </span>
                <h2 className="text-2xl font-extrabold text-[#141311] mb-6">Direct Contact Details</h2>

                <div className="space-y-6 text-xs sm:text-sm">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-[#111114]/15 flex items-center justify-center text-[#6D28D9] shrink-0 border border-[#6D28D9]/25">
                      <Mail className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs text-[#736E66] font-medium">Sales &amp; Inquiries</div>
                      <a
                        href={`mailto:${salesEmail}`}
                        className="font-bold text-[#141311] hover:text-[#6D28D9] transition-colors"
                      >
                        {salesEmail}
                      </a>
                      <div className="text-xs text-[#736E66] font-medium mt-2">Support</div>
                      <a
                        href={`mailto:${supportEmail}`}
                        className="font-bold text-[#141311] hover:text-[#6D28D9] transition-colors"
                      >
                        {supportEmail}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-[#0F766E]/10 flex items-center justify-center text-[#0F766E] shrink-0 border border-[#0F766E]/25">
                      <Phone className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs text-[#736E66] font-medium">Business Helpline</div>
                      <div className="font-bold text-[#141311]">{settings?.contactPhone || '+91 63591 20081'}</div>
                      <div className="text-[11px] text-[#736E66] mt-0.5">Monday – Friday: 9:00 AM – 7:00 PM IST</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-[#F5F4F0] flex items-center justify-center text-[#141311] shrink-0 border border-[#DFD9CE]">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs text-[#736E66] font-medium">Region</div>
                      <div className="font-semibold text-[#141311]">EmperorNexus</div>
                      <div className="text-[#736E66] text-xs">{settings?.address || 'India'}</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-white border border-[#E4DFD5]">
                <div className="flex items-center gap-2 text-xs font-bold text-[#141311] mb-2">
                  <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
                  <span>Privacy &amp; Data Protection</span>
                </div>
                <p className="text-xs text-[#4B4742] leading-relaxed">
                  All communications and conversation records are protected with modern encryption in compliance with Indian DPDP regulations.
                </p>
              </div>
            </ScrollReveal>
          </div>

          <div className="lg:col-span-7">
            <ScrollReveal direction="left" delay={200}>
              <div className="p-8 sm:p-12 rounded-3xl bg-white border border-[#DFD9CE] shadow-[0_24px_64px_-20px_rgba(20,19,17,0.26)]">
                {success ? (
                  <div className="text-center py-12 space-y-4">
                    <div className="w-16 h-16 rounded-full bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-9 h-9" />
                    </div>
                    <h3 className="text-2xl font-extrabold text-[#141311]">Enquiry Received</h3>
                    <p className="text-sm text-[#4B4742] max-w-md mx-auto leading-relaxed">
                      Thank you, <span className="font-semibold text-[#141311]">{formData.name}</span>. An EmperorNexus specialist will contact you within 2 business hours.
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
                      className="mt-4 px-6 py-2.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-bold transition-colors cursor-pointer"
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
                      <p className="text-xs text-[#736E66] mb-6">
                        Fill out the form below and our team will review your inquiry promptly.
                      </p>
                    </div>

                    {error && (
                      <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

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
                        <label className="block text-xs font-bold text-[#4B4742] mb-1">Full Name *</label>
                        <input
                          type="text"
                          required
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          placeholder="e.g. Vikram Sharma"
                          className="w-full px-4 py-3 rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] placeholder:text-[#736E66] focus:outline-none focus:border-[#141311]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#4B4742] mb-1">Work Email *</label>
                        <input
                          type="email"
                          required
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          placeholder="vikram@company.com"
                          className="w-full px-4 py-3 rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] placeholder:text-[#736E66] focus:outline-none focus:border-[#141311]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[#4B4742] mb-1">Phone Number *</label>
                        <input
                          type="tel"
                          required
                          value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                          placeholder="+91 98765 XXXXX"
                          className="w-full px-4 py-3 rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] placeholder:text-[#736E66] focus:outline-none focus:border-[#141311]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#4B4742] mb-1">Company / Organization *</label>
                        <input
                          type="text"
                          required
                          value={formData.company}
                          onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                          placeholder="Company Pvt Ltd"
                          className="w-full px-4 py-3 rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] placeholder:text-[#736E66] focus:outline-none focus:border-[#141311]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#4B4742] mb-1">Primary Industry Vertical *</label>
                      <select
                        value={formData.industry}
                        onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                        className="w-full px-4 py-3 rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] focus:outline-none focus:border-[#141311]"
                      >
                        <option value="Real Estate">Real Estate &amp; Developers</option>
                        <option value="Healthcare">Healthcare &amp; Clinics</option>
                        <option value="Education">Education &amp; EdTech</option>
                        <option value="E-commerce">E-commerce &amp; Retail</option>
                        <option value="Automotive">Automotive &amp; Dealerships</option>
                        <option value="Manufacturing">Manufacturing &amp; Logistics</option>
                        <option value="Hospitality">Hospitality &amp; Travel</option>
                        <option value="Other">Other Enterprise</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#4B4742] mb-1">Message or Use Case Details *</label>
                      <textarea
                        required
                        rows={4}
                        value={formData.message}
                        onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                        placeholder="Tell us about your voice calling, website chat, and script integration goals..."
                        className="w-full px-4 py-3 rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] placeholder:text-[#736E66] focus:outline-none focus:border-[#141311]"
                      />
                    </div>

                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        id="consent"
                        checked={formData.consent}
                        onChange={(e) => setFormData({ ...formData, consent: e.target.checked })}
                        className="mt-1 rounded accent-[#963DFF]"
                      />
                      <label htmlFor="consent" className="text-xs text-[#736E66] leading-relaxed">
                        I agree to allow EmperorNexus to contact me via phone, WhatsApp, or email regarding this inquiry.
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || !formData.consent}
                      className="w-full py-4 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-sm font-bold shadow-[0_10px_28px_-10px_rgba(20,19,17,0.35)] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      {loading ? (
                        <span>Submitting Inquiry...</span>
                      ) : (
                        <>
                          <span>Submit Inquiry</span>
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

      <CtaBanner />
    </div>
  );
}
