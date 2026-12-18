import React from 'react';
import Link from 'next/link';
import { api } from '../../services/api';
import { Calendar, Clock, ArrowRight, BookOpen } from 'lucide-react';
import { CtaBanner } from '../../components/home/CtaBanner';
import { ScrollReveal } from '../../components/shared/ScrollReveal';

export const metadata = {
  title: 'Blog & Articles — EmperorNexus',
  description: 'Read insights on AI voice calling, website chat automation, and conversational customer workflows.'
};

function cleanCopy(val: string | null | undefined): string {
  return String(val || '')
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

function formatDate(dateStr: string | Date | undefined) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  } catch {
    return String(dateStr);
  }
}

export const dynamic = 'force-dynamic';

export default async function BlogIndexPage() {
  let posts: any[] = [];
  try {
    const res = await api.getBlogPosts(1, 12);
    posts = Array.isArray(res?.posts) ? res.posts : [];
  } catch {
    posts = [];
  }
  const featured = posts[0];
  const regularPosts = posts.slice(1);

  return (
    <div className="bg-[#F5F4F0] text-[#141311] min-h-screen">
      <section className="relative pt-36 pb-20 bg-[#F5F4F0] border-b border-[#E4DFD5]">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#6D28D9]/25 text-xs font-semibold text-[#6D28D9] mb-6">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Voice &amp; Chat Automation Insights</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-editorial font-bold tracking-tight text-[#141311] mb-6">
            Insights, Guides &amp;{' '}
            <span className="text-[#6D28D9]">Best Practices</span>
          </h1>

          <p className="text-base sm:text-lg text-[#4B4742] max-w-3xl mx-auto leading-relaxed mb-10">
            Playbooks, regulatory advisories, and conversion strategies published by the EmperorNexus team.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
            <span className="px-3.5 py-1.5 rounded-full bg-[#111114] text-white font-semibold">All Topics</span>
            <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#DFD9CE] text-[#4B4742]">AI Voice &amp; Chat</span>
            <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#DFD9CE] text-[#4B4742]">Website Integration</span>
            <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#DFD9CE] text-[#4B4742]">Sales &amp; Support</span>
          </div>
        </div>
      </section>

      <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {featured && (
          <ScrollReveal direction="up" delay={50} className="mb-16">
            <Link
              href={`/blog/${featured.slug}`}
              className="p-8 sm:p-10 rounded-3xl bg-white border border-[#DFD9CE] hover:border-[#141311]/50 transition-all duration-300 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center group block"
            >
              <div className="lg:col-span-7 h-72 sm:h-96 rounded-2xl overflow-hidden bg-[#F5F4F0] relative">
                {featured.coverImageUrl ? (
                  <img
                    src={featured.coverImageUrl}
                    alt={cleanCopy(featured.title)}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full bg-[#F5F4F0] flex items-center justify-center text-[#141311] text-sm font-bold">
                    Featured EmperorNexus Article
                  </div>
                )}
                {featured.category && (
                  <div className="absolute top-4 left-4 px-3 py-1 rounded-full bg-[#F5F4F0]/85 backdrop-blur-md text-[#6D28D9] text-xs font-bold border border-[#6D28D9]/25">
                    {featured.category.name}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3 text-xs text-[#736E66] mb-3">
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{formatDate(featured.publishedAt)}</span>
                    </div>
                    <span>•</span>
                    <div className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{featured.readingTimeMinutes} min read</span>
                    </div>
                  </div>

                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#6D28D9] mb-2 block">
                    Featured Publication
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[#141311] mb-4 group-hover:text-[#6D28D9] transition-colors leading-tight">
                    {cleanCopy(featured.title)}
                  </h2>
                  <p className="text-sm text-[#4B4742] leading-relaxed mb-6">
                    {cleanCopy(featured.excerpt)}
                  </p>
                </div>

                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#6D28D9] group-hover:underline">
                  <span>Read Full Article</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </Link>
          </ScrollReveal>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mb-20">
          {regularPosts.map((post, idx) => (
            <ScrollReveal key={post.slug} delay={idx * 70} direction="up">
              <Link
                href={`/blog/${post.slug}`}
                className="rounded-3xl bg-white border border-[#E4DFD5] overflow-hidden hover:border-[#141311]/50 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between group h-full"
              >
                <div>
                  <div className="h-52 w-full bg-[#F5F4F0] overflow-hidden relative">
                    {post.coverImageUrl ? (
                      <img
                        src={post.coverImageUrl}
                        alt={cleanCopy(post.title)}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full bg-[#F5F4F0] flex items-center justify-center text-[#141311] text-xs font-bold">
                        EmperorNexus
                      </div>
                    )}
                    {post.category && (
                      <div className="absolute top-4 left-4 px-3 py-1 rounded-full bg-[#F5F4F0]/85 backdrop-blur-md text-[#6D28D9] text-[10px] font-bold border border-[#6D28D9]/25">
                        {post.category.name}
                      </div>
                    )}
                  </div>

                  <div className="p-6">
                    <div className="flex items-center gap-3 text-[11px] text-[#736E66] mb-3">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        <span>{formatDate(post.publishedAt)}</span>
                      </div>
                      <span>•</span>
                      <div className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{post.readingTimeMinutes} min read</span>
                      </div>
                    </div>

                    <h3 className="text-base font-bold text-[#141311] group-hover:text-[#6D28D9] transition-colors line-clamp-2 leading-snug mb-3">
                      {cleanCopy(post.title)}
                    </h3>

                    <p className="text-xs text-[#4B4742] leading-relaxed line-clamp-3">
                      {cleanCopy(post.excerpt)}
                    </p>
                  </div>
                </div>

                <div className="px-6 pb-6 pt-3 border-t border-[#E4DFD5] flex items-center justify-between text-xs font-bold text-[#6D28D9]">
                  <span>Read Article</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            </ScrollReveal>
          ))}
        </div>
      </section>

      <CtaBanner />
    </div>
  );
}
