import React from 'react';
import { api, findSection } from '../services/api';
import { Hero } from '../components/home/Hero';
import { TrustedCompanies } from '../components/home/TrustedCompanies';
import { RevenueLeakCalculator } from '../components/home/RevenueLeakCalculator';
import { ScrollyPipelineSection } from '../components/home/ScrollyPipelineSection';
import { CallNowSection } from '../components/home/CallNowSection';
import { EmbedShowcaseSection } from '../components/home/EmbedShowcaseSection';
import { CapabilitiesAndUseCases } from '../components/home/CapabilitiesAndUseCases';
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
  const howItWorksSection = findSection(homePage, 'how-it-works');
  const testimonialsSection = findSection(homePage, 'testimonials');
  const ctaSection = findSection(homePage, 'cta');

  return (
    <div className="flex flex-col bg-[#F5F4F0] text-[#141311]">
      {/* Chapter 1: Warm Gallery Stone Editorial Hero + 3D Interactive Acoustic Stage */}
      <Hero section={heroSection} stats={platformStats} useCases={useCases} />

      {/* Live API Capability & Telemetry Strip */}
      <TrustedCompanies stats={platformStats} />

      {/* Chapter 2: Interactive Cost-of-Inaction ROI Calculator (Loss Aversion / PAS) */}
      <ScrollReveal>
        <RevenueLeakCalculator />
      </ScrollReveal>

      {/* Chapter 3: GSAP ScrollTrigger 4-Stage Pipeline & Editorial Architecture */}
      <ScrollyPipelineSection section={howItWorksSection} />

      {/* Chapter 4: Consent-First WhatsApp Call Now Live Interactive Form */}
      <ScrollReveal>
        <CallNowSection />
      </ScrollReveal>

      {/* Chapter 5a: 1-Line Copy-Paste Script, Developer Endpoints & Branded Assets */}
      <ScrollReveal>
        <EmbedShowcaseSection />
      </ScrollReveal>

      {/* Live Industry Playbooks */}
      <ScrollReveal>
        <CapabilitiesAndUseCases useCases={useCases} />
      </ScrollReveal>

      {/* Chapter 5b: Anchored Transparent Pricing */}
      <ScrollReveal>
        <PricingSection initialPlans={plans} />
      </ScrollReveal>

      {/* Verified Outcomes (CMS-driven) & FAQ */}
      <ScrollReveal>
        <TestimonialsSection section={testimonialsSection} />
      </ScrollReveal>
      <ScrollReveal>
        <FaqSection initialFaqs={faqs} />
      </ScrollReveal>

      {/* Editorial Obsidian Close */}
      <ScrollReveal>
        <CtaBanner section={ctaSection} />
      </ScrollReveal>
    </div>
  );
}
