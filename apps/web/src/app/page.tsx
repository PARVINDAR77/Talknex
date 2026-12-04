import React from 'react';
import { api, findSection } from '../services/api';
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

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [homePage, platformStats, useCases, plans, faqs] = await Promise.all([
    api.getPageBySlug('home'),
    api.getPlatformStats(),
    api.getUseCases(),
    api.getPricingPlans(),
    api.getFaqs()
  ]);

  const heroSection = findSection(homePage, 'hero');
  const dualChannelSection = findSection(homePage, 'dual-channel');
  const howItWorksSection = findSection(homePage, 'how-it-works');
  const testimonialsSection = findSection(homePage, 'testimonials');
  const ctaSection = findSection(homePage, 'cta');

  return (
    <div className="flex flex-col bg-[#FAF8F5] text-[#141311]">
      {/* 1. Editorial Hero + Interactive Dual-Channel Live Voice Console (100% API-Driven) */}
      <Hero section={heroSection} stats={platformStats} useCases={useCases} />

      {/* 2. Live Database Capability & Telemetry Strip */}
      <TrustedCompanies stats={platformStats} />

      {/* 3. Unified Phone + WhatsApp Dual-Channel Story (CMS Driven) */}
      <ScrollReveal>
        <DualChannelShowcase section={dualChannelSection} />
      </ScrollReveal>

      {/* 4. Interactive Industry Playbooks (Live UseCase Table) */}
      <ScrollReveal>
        <CapabilitiesAndUseCases useCases={useCases} />
      </ScrollReveal>

      {/* 5. 3-Step Self-Serve Launch Timeline (CMS Driven) */}
      <ScrollReveal>
        <HowItWorksSection section={howItWorksSection} />
      </ScrollReveal>

      {/* 6. Full-Width Transparent Pricing (Live PricingPlan Table) */}
      <ScrollReveal>
        <PricingSection initialPlans={plans} />
      </ScrollReveal>

      {/* 7. Verified Customer Outcomes (Shown only when published in CMS) & Live FAQ */}
      <ScrollReveal>
        <TestimonialsSection section={testimonialsSection} />
      </ScrollReveal>
      <ScrollReveal>
        <FaqSection initialFaqs={faqs} />
      </ScrollReveal>

      {/* 8. Deep Charcoal Editorial Closing CTA (CMS Driven) */}
      <ScrollReveal>
        <CtaBanner section={ctaSection} />
      </ScrollReveal>
    </div>
  );
}
