import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { BlogPostModel } from '@talknex/shared';

interface BlogSectionProps {
  initialPosts?: BlogPostModel[];
}

export function BlogSection({ initialPosts = [] }: BlogSectionProps = {}) {
  if (initialPosts.length === 0) {
    return null;
  }

  const posts = initialPosts.slice(0, 3).map((p) => ({
    slug: p.slug,
    category: p.category?.name || 'Insights',
    title: p.title.replace(/talknex/gi, 'EmperorNexus'),
    excerpt: p.excerpt.replace(/talknex/gi, 'EmperorNexus'),
    readingTime: `${p.readingTimeMinutes || 5} min read`
  }));

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#B06EFF] mb-2">
            Journal &amp; Guides
          </p>
          <h2 className="font-display text-[32px] sm:text-[40px] leading-[1.1] text-[#F5F5F7]">
            From the EmperorNexus desk
          </h2>
        </div>
        <Link
          href="/blog"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F5F5F7] hover:text-[#B06EFF] transition-colors"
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
            className="nexus-card rounded-2xl p-6 flex flex-col justify-between group"
          >
            <div>
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#7E7E92] mb-3">
                <span className="text-[#B06EFF]">{post.category}</span>
                <span>{post.readingTime}</span>
              </div>
              <h3 className="text-[17px] font-bold text-[#F5F5F7] group-hover:text-[#B06EFF] transition-colors leading-snug mb-2.5">
                {post.title}
              </h3>
              <p className="text-[13.5px] text-[#B4B4C2] leading-relaxed">{post.excerpt}</p>
            </div>
            <div className="pt-5 mt-5 border-t border-white/[0.08] inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5F5F7] group-hover:text-[#B06EFF]">
              <span>Read article</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
