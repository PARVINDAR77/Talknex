import React from 'react';
import { Lock } from 'lucide-react';
import { CtaBanner } from '../../components/home/CtaBanner';

export const metadata = {
  title: 'Data Protection — EmperorNexus',
  description: 'Speech and chat data protection, Indian DPDP alignment, and data residency controls on EmperorNexus.'
};

export default function DataProtectionPage() {
  return (
    <div className="bg-[#F5F4F0] text-[#141311] min-h-screen">
      <section className="relative pt-36 pb-20 bg-[#F5F4F0] border-b border-[#E4DFD5]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#6D28D9]/25 text-xs font-semibold text-[#6D28D9] mb-4">
            <Lock className="w-3.5 h-3.5" />
            <span>Data Protection &amp; Residency</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-editorial font-bold tracking-tight text-[#141311] mb-4">
            Data Protection Standards
          </h1>
          <p className="text-base text-[#4B4742] max-w-2xl mx-auto leading-relaxed">
            How EmperorNexus safeguards caller voice streams, chat transcripts, and workspace records.
          </p>
        </div>
      </section>

      <section className="py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-14 rounded-3xl bg-white border border-[#E4DFD5] mb-16">
          <div className="flex items-center justify-between pb-6 mb-6 border-b border-[#E4DFD5] text-xs text-[#736E66]">
            <span>Framework: Indian DPDP Act 2023</span>
            <span>Standard: ISO/IEC 27001 Aligned</span>
          </div>

          <div className="max-w-none text-xs sm:text-sm text-[#4B4742] leading-relaxed space-y-6">
            <p>
              EmperorNexus applies strict defense-in-depth safeguards across every voice call, chat interaction, and website embed integration.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">1. Indian Data Residency</h2>
            <p>
              Customer workspace records, call logs, and audio recordings are hosted in regional cloud data centers in India (Mumbai) in alignment with national data protection expectations.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">2. Encryption in Transit &amp; at Rest</h2>
            <p>
              All web, chat, and voice connections are encrypted in transit, and stored recordings, transcripts, and integration credentials are encrypted at rest with managed key rotation.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">3. Workspace Isolation &amp; Audit Logs</h2>
            <p>
              Every workspace operates within strict tenant boundaries. Access to call records, transcripts, and website embed keys is verified and recorded in tamper-evident audit logs.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">4. Website Origin Verification</h2>
            <p>
              Every embedded website script validates the requesting domain against your workspace allowlist before serving AI chat, Call Now, or voice sessions.
            </p>
          </div>
        </div>

        <CtaBanner />
      </section>
    </div>
  );
}
