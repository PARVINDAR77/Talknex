import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { BlogPostModel } from '@talknex/shared';

interface BlogSectionProps {
  initialPosts?: BlogPostModel[];
}

const DEFAULT_POSTS = [
  {
    slug: 'what-are-ai-voice-agents-and-how-do-they-work',
    category: 'Playbooks',
    title: 'How Sub-Second Voice Agents Qualify Leads Faster Than Call Centers',
    excerpt:
      'Why calling new property and retail inquiries within 15 seconds lifts conversion rates across Hindi, Gujarati, and English buyers.',
    readingTime: '6 min read'
  },
  {
    slug: '10-real-business-use-cases-for-ai-voice-calling-in-india',
    category: 'Use Cases',
    title: '10 High-ROI Voice Calling Workflows for Growing Indian Teams',
    excerpt:
      'From COD order confirmations to weekend site-visit bookings and clinic reminders, see what teams automate first.',
    readingTime: '8 min read'
  },
  {
    slug: 'ai-calling-in-india-compliance-trai-rules-and-best-practices',
    category: 'Compliance',
    title: 'Indian Business Calling Rules: DND, Calling Hours & Best Practices',
    excerpt:
      'A practical guide to keeping outbound customer calls respectful, lawful, and high-trust across India.',
    readingTime: '7 min read'
  }
];

export function BlogSection({ initialPosts }: BlogSectionProps = {}) {
  const posts =
    initialPosts && initialPosts.length > 0
      ? initialPosts.slice(0, 3).map((p) => ({
          slug: p.slug,
          category: p.category?.name || 'Insights',
          title: p.title,
          excerpt: p.excerpt,
          readingTime: `${p.readingTimeMinutes || 5} min read`
        }))
      : DEFAULT_POSTS;

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#D94E28] mb-2">
            Journal &amp; Guides
          </p>
          <h2 className="font-display text-[32px] sm:text-[40px] leading-[1.1] text-[#141311]">
            From the TalkNex desk
          </h2>
        </div>
        <Link
          href="/blog"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#141311] hover:text-[#D94E28] transition-colors"
        >
          <span>All articles</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {posts.map((post) => (
          <Link
            key={post.slug}
            href={`/blog/${post.slug}`}
            className="editorial-card rounded-2xl p-6 flex flex-col justify-between group"
          >
            <div>
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#78716C] mb-3">
                <span className="text-[#D94E28]">{post.category}</span>
                <span>{post.readingTime}</span>
              </div>
              <h3 className="text-[17px] font-bold text-[#141311] group-hover:text-[#D94E28] transition-colors leading-snug mb-2.5">
                {post.title}
              </h3>
              <p className="text-[13.5px] text-[#57534E] leading-relaxed">
                {post.excerpt}
              </p>
            </div>
            <div className="pt-5 mt-5 border-t border-[#E6E0D6] inline-flex items-center gap-1.5 text-xs font-semibold text-[#141311] group-hover:text-[#D94E28]">
              <span>Read article</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
