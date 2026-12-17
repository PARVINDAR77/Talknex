import React from 'react';
import { Shield } from 'lucide-react';
import { CtaBanner } from '../../components/home/CtaBanner';

export const metadata = {
  title: 'Privacy Policy — EmperorNexus',
  description: 'Data protection policies, caller privacy, and information handling standards for EmperorNexus.'
};

export default function PrivacyPolicyPage() {
  return (
    <div className="bg-[#F5F4F0] text-[#141311] min-h-screen">
      <section className="relative pt-36 pb-20 bg-[#F5F4F0] border-b border-[#E4DFD5]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#6D28D9]/25 text-xs font-semibold text-[#6D28D9] mb-4">
            <Shield className="w-3.5 h-3.5" />
            <span>Privacy &amp; Trust</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-editorial font-bold tracking-tight text-[#141311] mb-4">
            Privacy Policy
          </h1>
          <p className="text-base text-[#4B4742] max-w-2xl mx-auto leading-relaxed">
            How EmperorNexus collects, protects, and handles personal data and call recordings.
          </p>
        </div>
      </section>

      <section className="py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-14 rounded-3xl bg-white border border-[#E4DFD5] mb-16">
          <div className="flex items-center justify-between pb-6 mb-6 border-b border-[#E4DFD5] text-xs text-[#736E66]">
            <span>Effective: December 2026</span>
            <span>Platform: emperornexus.com</span>
          </div>

          <div className="max-w-none text-xs sm:text-sm text-[#4B4742] leading-relaxed space-y-6">
            <p>
              EmperorNexus (&ldquo;we&rdquo;, &ldquo;us&rdquo;) operates the unified AI voice calling, AI chat, and website integration platform at emperornexus.com. This Privacy Policy outlines how we collect, use, and protect personal information and conversation records.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">1. Information We Collect</h2>
            <p>
              When visitors interact with EmperorNexus, we collect contact details (such as name, business email, phone number, company name, and inquiry topics) submitted via forms, Call Now requests, or workspace registration.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">2. Permission-First Calling &amp; Call Records</h2>
            <p>
              Website Call Now requests send a WhatsApp permission greeting first and initiate voice calls only after explicit user confirmation. Calls and chat transcripts are processed for customer support, lead qualification, and workspace analytics in compliance with applicable laws.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">3. Data Security &amp; Access Controls</h2>
            <p>
              All customer records and conversation logs are protected in transit and at rest with modern encryption and strict workspace isolation.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">4. Contact Our Privacy Team</h2>
            <p>
              For inquiries regarding your personal data or deletion requests, please contact{' '}
              <a href="mailto:privacy@emperornexus.com" className="text-[#6D28D9] font-semibold underline">
                privacy@emperornexus.com
              </a>.
            </p>
          </div>
        </div>

        <CtaBanner />
      </section>
    </div>
  );
}
