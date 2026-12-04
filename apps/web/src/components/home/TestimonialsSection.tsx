import React from 'react';
import type { WebsitePageSectionData } from '../../services/api';

interface TestimonialItem {
  quote: string;
  author: string;
  role: string;
  stat?: string;
}

export function TestimonialsSection({ section }: { section?: WebsitePageSectionData | null }) {
  const content = (section?.content || {}) as Record<string, any>;
  const stories: TestimonialItem[] = Array.isArray(content.items)
    ? content.items.filter((item: any) => item && item.quote && item.author)
    : [];

  // Show ONLY verified customer stories published in Super Admin CMS (zero fabricated testimonials)
  if (stories.length === 0) {
    return null;
  }

  return (
    <section className="py-20 sm:py-24 bg-[#FAF8F5] border-b border-[#E6E0D6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-12">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28] mb-3">
            {content.eyebrow || 'Customer Outcomes'}
          </p>
          <h2 className="font-editorial text-3xl sm:text-5xl text-[#141311] leading-[1.08]">
            {section?.heading || 'Verified customer stories'}{' '}
            {section?.subheading ? <span className="italic">{section.subheading}</span> : null}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {stories.map((story, idx) => (
            <figure
              key={`${story.author}-${idx}`}
              className="bg-white border border-[#E6E0D6] rounded-2xl p-6 sm:p-7 flex flex-col justify-between"
            >
              <div>
                {story.stat ? (
                  <span className="inline-block px-2.5 py-1 rounded-full bg-[#ECFDF3] text-[#166534] text-[11px] font-semibold mb-5">
                    {story.stat}
                  </span>
                ) : null}
                <blockquote className="text-sm sm:text-[15px] text-[#141311] leading-relaxed">
                  &ldquo;{story.quote}&rdquo;
                </blockquote>
              </div>
              <figcaption className="mt-6 pt-4 border-t border-[#E6E0D6]">
                <div className="text-sm font-bold text-[#141311]">{story.author}</div>
                <div className="text-xs text-[#78716C] mt-0.5">{story.role}</div>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
