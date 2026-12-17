import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { api } from '../../../services/api';
import { Calendar, Clock, ArrowLeft } from 'lucide-react';
import { CtaBanner } from '../../../components/home/CtaBanner';
import { ScrollReveal } from '../../../components/shared/ScrollReveal';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = 'force-dynamic';

function cleanCopy(val: string | null | undefined): string {
  return String(val || '')
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const post = await api.getBlogPostBySlug(slug);
  return {
    title: `${cleanCopy(post?.title) || 'Article'} — EmperorNexus Blog`,
    description: cleanCopy(post?.excerpt) || 'Conversational AI and voice automation insights.'
  };
}

function formatDate(dateStr: string | Date | undefined) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  } catch {
    return String(dateStr);
  }
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await api.getBlogPostBySlug(slug);

  if (!post) {
    notFound();
  }

  return (
    <div className="bg-[#F5F4F0] text-[#141311] min-h-screen">
      <section className="relative pt-36 pb-20 bg-[#F5F4F0] border-b border-[#E4DFD5]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D28D9] mb-6 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to All Articles</span>
          </Link>

          <div className="flex items-center justify-center gap-3 text-xs text-[#736E66] mb-4">
            <span className="px-3 py-1 rounded-full bg-white border border-[#6D28D9]/25 text-[#6D28D9] font-bold text-[10px]">
              {post.category?.name || 'Platform'}
            </span>
            <div className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>{formatDate(post.publishedAt)}</span>
            </div>
            <span>•</span>
            <div className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>{post.readingTimeMinutes} min read</span>
            </div>
          </div>

          <h1 className="text-3xl sm:text-5xl font-editorial font-bold tracking-tight text-[#141311] mb-6 leading-tight">
            {cleanCopy(post.title)}
          </h1>

          <p className="text-base text-[#4B4742] max-w-2xl mx-auto leading-relaxed">
            {cleanCopy(post.excerpt)}
          </p>
        </div>
      </section>

      <section className="py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <ScrollReveal direction="up" delay={100}>
          <article className="p-8 sm:p-14 rounded-3xl bg-white border border-[#E4DFD5] mb-16">
            {post.author && (
              <div className="flex items-center gap-3.5 pb-8 mb-8 border-b border-[#E4DFD5]">
                <div className="w-12 h-12 rounded-full bg-[#111114] text-white font-bold text-sm flex items-center justify-center">
                  {post.author.name.substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="text-sm font-bold text-[#141311]">{post.author.name}</div>
                  <div className="text-xs text-[#736E66]">
                    {cleanCopy(post.author.title)} • EmperorNexus Editorial
                  </div>
                </div>
              </div>
            )}

            {post.coverImageUrl && (
              <div className="w-full h-80 sm:h-96 rounded-2xl overflow-hidden mb-10 bg-[#F5F4F0]">
                <img
                  src={post.coverImageUrl}
                  alt={cleanCopy(post.title)}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="max-w-none text-sm sm:text-base leading-relaxed text-[#4B4742] space-y-6">
              {cleanCopy(post.content)
                .split('\n\n')
                .map((paragraph, idx) => {
                  if (paragraph.startsWith('## ')) {
                    return (
                      <h2 key={idx} className="text-2xl font-extrabold text-[#141311] pt-6 pb-2">
                        {paragraph.replace('## ', '')}
                      </h2>
                    );
                  }
                  if (paragraph.startsWith('### ')) {
                    return (
                      <h3 key={idx} className="text-xl font-bold text-[#141311] pt-4 pb-1">
                        {paragraph.replace('### ', '')}
                      </h3>
                    );
                  }
                  if (paragraph.startsWith('- ')) {
                    const items = paragraph.split('\n').map((li) => li.replace('- ', ''));
                    return (
                      <ul key={idx} className="space-y-2 list-disc pl-5 text-[#4B4742]">
                        {items.map((item, ii) => (
                          <li key={ii}>{item}</li>
                        ))}
                      </ul>
                    );
                  }
                  return (
                    <p key={idx} className="text-[#4B4742] leading-relaxed">
                      {paragraph}
                    </p>
                  );
                })}
            </div>
          </article>
        </ScrollReveal>

        <CtaBanner />
      </section>
    </div>
  );
}
