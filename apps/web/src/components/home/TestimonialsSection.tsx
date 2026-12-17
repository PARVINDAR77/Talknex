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

  if (stories.length === 0) {
    return null;
  }

  return (
    <section className="py-20 sm:py-24 bg-[#F5F4F0] border-b border-[#E4DFD5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-12">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#736E66] mb-3">
            {content.eyebrow || 'Customer Outcomes'}
          </p>
          <h2 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-[1.04]">
            {section?.heading || 'Verified customer stories'}{' '}
            {section?.subheading ? (
              <span className="italic text-[#6D28D9]">{section.subheading}</span>
            ) : null}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {stories.map((story, idx) => (
            <figure
              key={`${story.author}-${idx}`}
              className="editorial-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between"
            >
              <div>
                {story.stat ? (
                  <span className="inline-block px-2.5 py-1 rounded-full bg-[#0F766E]/10 text-[#0F766E] text-[11px] font-semibold mb-5">
                    {story.stat}
                  </span>
                ) : null}
                <blockquote className="text-sm sm:text-[15px] text-[#141311] leading-relaxed">
                  &ldquo;{story.quote}&rdquo;
                </blockquote>
              </div>
              <figcaption className="mt-6 pt-4 border-t border-[#E4DFD5]">
                <div className="text-sm font-bold text-[#141311]">{story.author}</div>
                <div className="text-xs text-[#736E66] mt-0.5">{story.role}</div>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
