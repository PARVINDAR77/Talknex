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
import { ScrollReveal } from '../components/shared/ScrollReveal';

export default function HomePage() {
  return (
    <div className="flex flex-col bg-[#FAF8F5] text-[#141311]">
      {/* 1. Editorial Hero + Interactive Dual-Channel Live Voice Console (Immediate LCP) */}
      <Hero />

      {/* 2. Quiet Editorial Capability & Compliance Strip */}
      <TrustedCompanies />

      {/* 3. Unified Phone + WhatsApp Dual-Channel Story */}
      <ScrollReveal>
        <DualChannelShowcase />
      </ScrollReveal>

      {/* 4. Interactive Industry Playbooks */}
      <ScrollReveal>
        <CapabilitiesAndUseCases />
      </ScrollReveal>

      {/* 5. 3-Step Self-Serve Launch Timeline */}
      <ScrollReveal>
        <HowItWorksSection />
      </ScrollReveal>

      {/* 6. Full-Width Transparent Pricing */}
      <ScrollReveal>
        <PricingSection />
      </ScrollReveal>

      {/* 7. Customer Proof & Calm Editorial FAQ */}
      <ScrollReveal>
        <TestimonialsSection />
      </ScrollReveal>
      <ScrollReveal>
        <FaqSection />
      </ScrollReveal>

      {/* 8. Deep Charcoal Editorial Closing CTA */}
      <ScrollReveal>
        <CtaBanner />
      </ScrollReveal>
    </div>
  );
}
