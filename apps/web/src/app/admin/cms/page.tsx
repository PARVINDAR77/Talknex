'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Globe, Plus, RefreshCw, Trash2, CheckCircle2, Sparkles } from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminModal,
  AdminSkeletonRows,
  StatusPill,
  formatShortDate
} from '../../../components/admin/AdminPrimitives';
import { adminApi } from '../../../services/admin';

type CmsTab = 'BLOG' | 'FAQS' | 'USE_CASES';

export default function AdminCmsPage() {
  const [tab, setTab] = useState<CmsTab>('BLOG');
  const [posts, setPosts] = useState<any[]>([]);
  const [faqs, setFaqs] = useState<any[]>([]);
  const [useCases, setUseCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [blogModal, setBlogModal] = useState(false);
  const [faqModal, setFaqModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [blogForm, setBlogForm] = useState({
    title: '',
    excerpt: '',
    content: '',
    readingTimeMinutes: 5,
    status: 'PUBLISHED' as 'DRAFT' | 'PUBLISHED'
  });

  const [faqForm, setFaqForm] = useState({
    question: '',
    answer: '',
    category: 'General',
    isFeatured: true
  });

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [b, f, u] = await Promise.all([
        adminApi.listCmsBlog(),
        adminApi.listCmsFaqs(),
        adminApi.listCmsUseCases()
      ]);
      setPosts(b || []);
      setFaqs(f || []);
      setUseCases(u || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load website content.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.createBlogPost(blogForm);
      setBlogModal(false);
      setBlogForm({ title: '', excerpt: '', content: '', readingTimeMinutes: 5, status: 'PUBLISHED' });
      notify('Article published to the live website.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create article.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.createFaq(faqForm);
      setFaqModal(false);
      setFaqForm({ question: '', answer: '', category: 'General', isFeatured: true });
      notify('FAQ entry added to the public site.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create FAQ.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevalidate = async () => {
    try {
      await adminApi.revalidateCms();
      notify('Public website content cache refreshed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh cache.');
    }
  };

  return (
    <AdminLayout
      title="Website CMS"
      subtitle="Publish blog articles, update FAQs, and manage industry use cases shown on the public marketing site."
    >
      <div className="space-y-5 pb-8">
        {toast && (
          <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-4 py-3 text-xs font-semibold text-[#166534] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {toast}
          </div>
        )}
        {error && <AdminErrorBanner message={error} onRetry={loadAll} />}

        <div className="bg-white rounded-2xl border border-[#E6E2DA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]">
            {[
              { key: 'BLOG', label: `Blog Articles (${posts.length})` },
              { key: 'FAQS', label: `FAQs (${faqs.length})` },
              { key: 'USE_CASES', label: `Use Cases (${useCases.length})` }
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key as CmsTab)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  tab === t.key ? 'bg-[#141311] text-white' : 'text-[#57534E]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRevalidate}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-xs font-semibold text-[#141311] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D94E28]" />
              Refresh Site Cache
            </button>
            {tab === 'BLOG' && (
              <button
                type="button"
                onClick={() => setBlogModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                New Article
              </button>
            )}
            {tab === 'FAQS' && (
              <button
                type="button"
                onClick={() => setFaqModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add FAQ
              </button>
            )}
            <button
              type="button"
              onClick={loadAll}
              className="p-2 rounded-xl border border-[#E6E2DA] bg-white text-[#57534E] cursor-pointer"
              aria-label="Reload content"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loading ? (
          <AdminSkeletonRows rows={4} />
        ) : tab === 'BLOG' ? (
          posts.length === 0 ? (
            <AdminEmptyState
              icon={Globe}
              title="No blog articles yet"
              description="Write and publish articles directly to the TalkNex resources blog."
            />
          ) : (
            <div className="bg-white rounded-2xl border border-[#E6E2DA] divide-y divide-[#EFECE6]">
              {posts.map((p) => (
                <div
                  key={p.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#141311] truncate">{p.title}</h3>
                      <StatusPill status={p.status} />
                    </div>
                    <p className="text-xs text-[#57534E] mt-1 line-clamp-1">{p.excerpt}</p>
                    <p className="text-[11px] text-[#78716C] mt-1">
                      /{p.slug} · {p.readingTimeMinutes} min read · {formatShortDate(p.publishedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        const next = p.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
                        await adminApi.updateBlogPost(p.id, { status: next });
                        notify(`Article marked ${next.toLowerCase()}.`);
                        await loadAll();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] font-semibold text-[#141311] cursor-pointer"
                    >
                      {p.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.deleteBlogPost(p.id);
                        notify('Article deleted.');
                        await loadAll();
                      }}
                      aria-label={`Delete ${p.title}`}
                      className="p-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : tab === 'FAQS' ? (
          <div className="bg-white rounded-2xl border border-[#E6E2DA] divide-y divide-[#EFECE6]">
            {faqs.map((f) => (
              <div key={f.id} className="p-4 sm:p-5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E6E2DA] text-[10px] font-bold text-[#57534E]">
                      {f.category}
                    </span>
                    {f.isFeatured && (
                      <span className="text-[10px] font-bold text-[#D94E28]">Featured</span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-[#141311] mt-1">{f.question}</h3>
                  <p className="text-xs text-[#57534E] mt-1 leading-relaxed">{f.answer}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminApi.deleteFaq(f.id);
                    notify('FAQ removed.');
                    await loadAll();
                  }}
                  aria-label="Delete FAQ"
                  className="p-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {useCases.map((u) => (
              <div key={u.id} className="bg-white rounded-2xl border border-[#E6E2DA] p-5 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#D94E28]">
                        {u.industry}
                      </span>
                      <h3 className="text-sm font-bold text-[#141311] mt-0.5">{u.title}</h3>
                    </div>
                    <StatusPill status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                  <p className="text-xs text-[#57534E] mt-2 leading-relaxed">{u.summary}</p>
                </div>
                <div className="pt-2 border-t border-[#EFECE6] flex justify-end">
                  <button
                    type="button"
                    onClick={async () => {
                      await adminApi.updateUseCase(u.id, { isActive: !u.isActive });
                      notify(`${u.industry} use case ${!u.isActive ? 'shown' : 'hidden'} on site.`);
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-xs font-semibold text-[#141311] cursor-pointer"
                  >
                    {u.isActive ? 'Hide from Site' : 'Show on Site'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Article Modal */}
      <AdminModal open={blogModal} onClose={() => setBlogModal(false)} title="Publish Blog Article">
        <form onSubmit={handleCreateBlog} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Article Title *</label>
            <input
              required
              value={blogForm.title}
              onChange={(e) => setBlogForm({ ...blogForm, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Short Excerpt *</label>
            <input
              required
              value={blogForm.excerpt}
              onChange={(e) => setBlogForm({ ...blogForm, excerpt: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Content *</label>
            <textarea
              required
              rows={5}
              value={blogForm.content}
              onChange={(e) => setBlogForm({ ...blogForm, content: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBlogModal(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] text-[#57534E] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#D94E28] text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Publishing...' : 'Publish Article'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Create FAQ Modal */}
      <AdminModal open={faqModal} onClose={() => setFaqModal(false)} title="Add Public FAQ">
        <form onSubmit={handleCreateFaq} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Question *</label>
            <input
              required
              value={faqForm.question}
              onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Answer *</label>
            <textarea
              required
              rows={4}
              value={faqForm.answer}
              onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Category</label>
              <select
                value={faqForm.category}
                onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:outline-none"
              >
                <option value="General">General</option>
                <option value="Technical">Technical</option>
                <option value="Compliance">Compliance</option>
                <option value="Billing">Billing</option>
              </select>
            </div>
            <label className="inline-flex items-center gap-2 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={faqForm.isFeatured}
                onChange={(e) => setFaqForm({ ...faqForm, isFeatured: e.target.checked })}
                className="accent-[#D94E28]"
              />
              <span className="font-semibold text-[#141311]">Show on Homepage</span>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFaqModal(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] text-[#57534E] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#D94E28] text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save FAQ'}
            </button>
          </div>
        </form>
      </AdminModal>
    </AdminLayout>
  );
}
