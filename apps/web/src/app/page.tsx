import React from 'react';
import { Hero } from '../components/home/Hero';
import { TrustedCompanies } from '../components/home/TrustedCompanies';
import { DualChannelShowcase } from '../components/home/DualChannelShowcase';
import { CapabilitiesAndUseCases } from '../components/home/CapabilitiesAndUseCases';
import { HowItWorksSection } from '../components/home/HowItWorksSection';
import { PricingSection } from '../components/home/PricingSection';
import { TestimonialsSection } from '../components/home/TestimonialsSection';
import { FaqSection } from '../components/home/FaqSection';
import { CtaBanner } from '../components/home/CtaBanner';

export default function HomePage() {
  return (
    <div className="flex flex-col bg-[#FAF8F5] text-[#141311]">
      {/* 1. Editorial Hero + Interactive Dual-Channel Live Voice Console */}
      <Hero />

      {/* 2. Quiet Editorial Capability & Compliance Strip */}
      <TrustedCompanies />

      {/* 3. Unified Phone + WhatsApp Dual-Channel Story */}
      <DualChannelShowcase />

      {/* 4. Interactive Industry Playbooks */}
      <CapabilitiesAndUseCases />

      {/* 5. 3-Step Self-Serve Launch Timeline */}
      <HowItWorksSection />

      {/* 6. Full-Width Transparent Pricing */}
      <PricingSection />

      {/* 7. Customer Proof & Calm Editorial FAQ */}
      <TestimonialsSection />
      <FaqSection />

      {/* 8. Deep Charcoal Editorial Closing CTA */}
      <CtaBanner />
    </div>
  );
}
