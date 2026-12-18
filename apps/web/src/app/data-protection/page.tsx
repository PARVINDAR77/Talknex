import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Lock, Database, Server } from 'lucide-react';
import { CtaBanner } from '../../components/home/CtaBanner';

export const metadata = {
  title: 'Data Protection & Sovereignty — Emperor Nexus Enterprise Security',
  description: 'Enterprise speech data encryption, DPDP compliance, and Indian data localization architecture.'
};

export default function DataProtectionPage() {
  return (
    <div className="bg-[#FAF8F5] min-h-screen">
      {/* Dark Hero Header */}
      <section className="relative pt-36 pb-20 bg-[#FAF8F5] text-[#141311] border-b border-[#E6E0D6] overflow-hidden ">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#E6E0D6] shadow-paper text-xs font-semibold text-[#D94E28] mb-4 backdrop-blur-md">
            <Lock className="w-3.5 h-3.5" />
            <span>Enterprise Security & Data Sovereignty</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-editorial font-normal tracking-tight text-[#141311] mb-4">
            Data Protection Architecture
          </h1>
          <p className="text-base text-[#57534E] max-w-2xl mx-auto leading-relaxed">
            How Emperor Nexus secures caller voice streams, database records, and CRM credentials with enterprise-grade encryption.
          </p>
        </div>
      </section>

      {/* Main Content Card */}
      <section className="py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-14 rounded-3xl bg-white border border-[#E6E0D6] shadow-soft-card mb-16">
          <div className="flex items-center justify-between pb-6 mb-6 border-b border-slate-100 text-xs text-slate-500">
            <span>Framework: Indian DPDP Act 2023</span>
            <span>Security Standard: ISO/IEC 27001 Aligned</span>
          </div>

          <div className="prose prose-slate max-w-none text-xs sm:text-sm text-slate-700 leading-relaxed space-y-6">
            <p>
              At Emperor Smart Solutions, enterprise security is a core architectural pillar. We implement strict defense-in-depth security across every layer of the Emperor Nexus speech and telephony pipeline.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">1. Indian Data Localization & Sovereignty</h2>
            <p>
              All customer database records, call logs, audio recordings, and CRM webhooks are hosted exclusively in Tier-4 data centers within the Republic of India (Mumbai and Bengaluru regions) in adherence to national data sovereignty guidelines.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">2. End-to-End Encryption</h2>
            <p>
              - <strong>In Transit:</strong> All web and voice connections are protected with modern transport encryption across every network hop.
              <br />
              - <strong>At Rest:</strong> Customer records, audio storage volumes, and workspace files are encrypted at rest with managed key rotation.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">3. Access Controls &amp; Audit Logs</h2>
            <p>
              Every access to customer call audio, transcript exports, or lead fields is verified by workspace permissions and recorded in tamper-evident audit logs for compliance review.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">4. Zero Audio Retention Option</h2>
            <p>
              For financial, healthcare, or sensitive enterprise deployments, Emperor Nexus supports a strict &ldquo;Zero Retention&rdquo; mode where audio streams are processed in RAM and discarded immediately upon call completion without touching persistent disk.
            </p>
          </div>
        </div>

        <CtaBanner />
      </section>
    </div>
  );
}
