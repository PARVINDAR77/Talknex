import React from 'react';
import { FileText } from 'lucide-react';
import { CtaBanner } from '../../components/home/CtaBanner';

export const metadata = {
  title: 'Terms of Service — EmperorNexus',
  description: 'Terms and conditions governing the use of EmperorNexus AI voice calls, AI chat, and website integration APIs.'
};

export default function TermsOfServicePage() {
  return (
    <div className="bg-[#F5F4F0] text-[#141311] min-h-screen">
      <section className="relative pt-36 pb-20 bg-[#F5F4F0] border-b border-[#E4DFD5]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#6D28D9]/25 text-xs font-semibold text-[#6D28D9] mb-4">
            <FileText className="w-3.5 h-3.5" />
            <span>Master Services Agreement</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-editorial font-bold tracking-tight text-[#141311] mb-4">
            Terms of Service
          </h1>
          <p className="text-base text-[#4B4742] max-w-2xl mx-auto leading-relaxed">
            Legal terms governing the use of the EmperorNexus AI Voice, Chat, and Website Script platform.
          </p>
        </div>
      </section>

      <section className="py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-14 rounded-3xl bg-white border border-[#E4DFD5] mb-16">
          <div className="flex items-center justify-between pb-6 mb-6 border-b border-[#E4DFD5] text-xs text-[#736E66]">
            <span>Platform: EmperorNexus (emperornexus.com)</span>
            <span>Effective: December 2026</span>
          </div>

          <div className="max-w-none text-xs sm:text-sm text-[#4B4742] leading-relaxed space-y-6">
            <p>
              By accessing or using the EmperorNexus website, embed scripts, APIs, or workspace services, you agree to be bound by these Terms of Service.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">1. Permitted Business Usage</h2>
            <p>
              EmperorNexus may only be used for legitimate business communications, authorized customer support, and opt-in sales outreach. Unsolicited spam, harassment, or deceptive impersonation is strictly prohibited.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">2. Regulatory &amp; Calling Compliance</h2>
            <p>
              Customers operating phone or WhatsApp campaigns within India must comply with TRAI regulations, DND scrubbing rules, permitted calling windows (9:00 AM to 9:00 PM IST), and Meta WhatsApp Business policies.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">3. Subscriptions &amp; Call Minutes</h2>
            <p>
              Subscription fees and included calling minutes are billed according to your selected plan. Unused minutes do not roll over across billing cycles unless specified in a custom agreement.
            </p>
          </div>
        </div>

        <CtaBanner />
      </section>
    </div>
  );
}
