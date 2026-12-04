import React from 'react';

const STORIES = [
  {
    quote:
      'Every Facebook and MagicBricks lead now gets a polite Gujarati or Hindi call in under 20 seconds. Our site-visit bookings jumped in the very first week without hiring a single extra telecaller.',
    author: 'Rohan Desai',
    role: 'Sales Director, Skyline Realty Ahmedabad',
    stat: '3.1× site visits'
  },
  {
    quote:
      'We used to lose lakhs every month to fake Cash-on-Delivery orders. TalkNex calls shoppers right after checkout and sends a WhatsApp confirmation — our return rate dropped sharply.',
    author: 'Meera Nair',
    role: 'Operations Head, LoomCraft D2C',
    stat: '36% lower RTO'
  },
  {
    quote:
      'Patients call our clinic at 8 AM and 10 PM expecting an answer. TalkNex handles bookings smoothly and sends appointment passes on WhatsApp so our front desk can focus on walk-in patients.',
    author: 'Dr. Siddharth Kulkarni',
    role: 'Founder, CarePlus Multi-Specialty Clinics',
    stat: 'Zero missed calls'
  }
];

export function TestimonialsSection() {
  return (
    <section className="py-20 sm:py-24 bg-[#FAF8F5] border-b border-[#E6E0D6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-12">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28] mb-3">
            Customer Outcomes
          </p>
          <h2 className="font-editorial text-3xl sm:text-5xl text-[#141311] leading-[1.08]">
            Trusted by revenue teams{' '}
            <span className="italic">across India</span>.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {STORIES.map((story) => (
            <figure
              key={story.author}
              className="bg-white border border-[#E6E0D6] rounded-2xl p-6 sm:p-7 flex flex-col justify-between"
            >
              <div>
                <span className="inline-block px-2.5 py-1 rounded-full bg-[#ECFDF3] text-[#166534] text-[11px] font-semibold mb-5">
                  {story.stat}
                </span>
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
