'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Globe,
  Plus,
  RefreshCw,
  Trash2,
  CheckCircle2,
  Sparkles,
  Pencil,
  Layers,
  Navigation,
  Plug
} from 'lucide-react';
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

type CmsTab = 'PAGES' | 'NAVIGATION' | 'INTEGRATIONS' | 'USE_CASES' | 'BLOG' | 'FAQS';

export default function AdminCmsPage() {
  const [tab, setTab] = useState<CmsTab>('PAGES');
  const [pages, setPages] = useState<any[]>([]);
  const [navItems, setNavItems] = useState<any[]>([]);
  const [integrations, setIntegrations] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [faqs, setFaqs] = useState<any[]>([]);
  const [useCases, setUseCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modals
  const [editingSection, setEditingSection] = useState<{
    pageId: string;
    pageSlug: string;
    section: any;
  } | null>(null);
  const [sectionForm, setSectionForm] = useState({
    heading: '',
    subheading: '',
    isActive: true,
    contentJson: '{}'
  });

  const [navModal, setNavModal] = useState(false);
  const [navForm, setNavForm] = useState({
    label: '',
    href: '/',
    menuLocation: 'HEADER',
    orderIndex: 1
  });

  const [integModal, setIntegModal] = useState(false);
  const [integForm, setIntegForm] = useState({
    slug: '',
    name: '',
    category: 'CRM',
    description: '',
    connectionGuide: '',
    capabilitiesText: ''
  });

  const [blogModal, setBlogModal] = useState(false);
  const [blogForm, setBlogForm] = useState({
    title: '',
    excerpt: '',
    content: '',
    readingTimeMinutes: 5,
    status: 'PUBLISHED' as 'DRAFT' | 'PUBLISHED'
  });

  const [faqModal, setFaqModal] = useState(false);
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
      const [pg, nav, integ, b, f, u] = await Promise.all([
        adminApi.listCmsPages(),
        adminApi.listCmsNavigation(),
        adminApi.listCmsIntegrations(),
        adminApi.listCmsBlog(),
        adminApi.listCmsFaqs(),
        adminApi.listCmsUseCases()
      ]);
      setPages(pg || []);
      setNavItems(nav || []);
      setIntegrations(integ || []);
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

  const openSectionEditor = (page: any, section: any) => {
    setEditingSection({ pageId: page.id, pageSlug: page.slug, section });
    setSectionForm({
      heading: section.heading || '',
      subheading: section.subheading || '',
      isActive: section.isActive !== false,
      contentJson: JSON.stringify(section.content || {}, null, 2)
    });
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSection) return;
    let parsedContent: Record<string, unknown>;
    try {
      parsedContent = JSON.parse(sectionForm.contentJson);
    } catch {
      setError('Section content must be valid JSON.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await adminApi.updateCmsPageSection(editingSection.pageId, editingSection.section.id, {
        heading: sectionForm.heading,
        subheading: sectionForm.subheading,
        isActive: sectionForm.isActive,
        content: parsedContent
      });
      setEditingSection(null);
      notify(`Updated "${editingSection.pageSlug}" section and refreshed live site cache.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save page section.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNav = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.createCmsNavigation(navForm);
      setNavModal(false);
      setNavForm({ label: '', href: '/', menuLocation: 'HEADER', orderIndex: 1 });
      notify('Navigation link added.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create navigation link.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.createCmsIntegration({
        slug: integForm.slug,
        name: integForm.name,
        category: integForm.category,
        description: integForm.description,
        connectionGuide: integForm.connectionGuide,
        capabilities: integForm.capabilitiesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      });
      setIntegModal(false);
      setIntegForm({
        slug: '',
        name: '',
        category: 'CRM',
        description: '',
        connectionGuide: '',
        capabilitiesText: ''
      });
      notify('Integration added to live catalog.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add integration.');
    } finally {
      setSaving(false);
    }
  };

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
      subtitle="Control every public page, section, navigation menu, integration, use case, blog article, and FAQ live."
    >
      <div className="space-y-5 pb-8">
        {toast && (
          <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-4 py-3 text-xs font-semibold text-[#166534] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {toast}
          </div>
        )}
        {error && <AdminErrorBanner message={error} onRetry={loadAll} />}

        <div className="bg-white rounded-2xl border border-[#E6E2DA] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]">
            {[
              { key: 'PAGES', label: `Pages (${pages.length})` },
              { key: 'NAVIGATION', label: `Menus (${navItems.length})` },
              { key: 'INTEGRATIONS', label: `Integrations (${integrations.length})` },
              { key: 'USE_CASES', label: `Use Cases (${useCases.length})` },
              { key: 'BLOG', label: `Blog (${posts.length})` },
              { key: 'FAQS', label: `FAQs (${faqs.length})` }
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key as CmsTab)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  tab === t.key ? 'bg-[#141311] text-white' : 'text-[#57534E] hover:text-[#141311]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRevalidate}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-xs font-semibold text-[#141311] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D94E28]" />
              Refresh Site Cache
            </button>
            {tab === 'NAVIGATION' && (
              <button
                type="button"
                onClick={() => setNavModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Link
              </button>
            )}
            {tab === 'INTEGRATIONS' && (
              <button
                type="button"
                onClick={() => setIntegModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Integration
              </button>
            )}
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
          <AdminSkeletonRows rows={5} />
        ) : tab === 'PAGES' ? (
          pages.length === 0 ? (
            <AdminEmptyState
              icon={Layers}
              title="No CMS pages seeded"
              description="Run database seed to initialize dynamic website pages and sections."
            />
          ) : (
            <div className="space-y-4">
              {pages.map((pg) => (
                <div key={pg.id} className="bg-white rounded-2xl border border-[#E6E2DA] overflow-hidden">
                  <div className="px-5 py-4 bg-[#FAF8F5] border-b border-[#E6E2DA] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-[#141311]">{pg.title}</h3>
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white border border-[#E6E2DA] text-[#57534E]">
                          /{pg.slug}
                        </span>
                        <StatusPill status={pg.status} />
                      </div>
                      {pg.description ? (
                        <p className="text-xs text-[#57534E] mt-0.5">{pg.description}</p>
                      ) : null}
                    </div>
                  </div>

                  <div className="divide-y divide-[#EFECE6]">
                    {(pg.sections || []).map((sec: any) => (
                      <div
                        key={sec.id}
                        className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#FDF0EC] text-[#BF3F1D]">
                              {sec.sectionKey}
                            </span>
                            <span className="text-xs font-semibold text-[#141311] truncate">
                              {sec.heading} {sec.subheading || ''}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openSectionEditor(pg, sec)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-xs font-semibold text-[#141311] cursor-pointer shrink-0 w-fit"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[#D94E28]" />
                          Edit Section
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : tab === 'NAVIGATION' ? (
          navItems.length === 0 ? (
            <AdminEmptyState
              icon={Navigation}
              title="No navigation links"
              description="Add links for the Header or Footer menus."
            />
          ) : (
            <div className="bg-white rounded-2xl border border-[#E6E2DA] divide-y divide-[#EFECE6]">
              {navItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#141311]">{item.label}</span>
                      <span className="font-mono text-[11px] text-[#57534E]">{item.href}</span>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E6E2DA] text-[#57534E]">
                        {item.menuLocation}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.updateCmsNavigation(item.id, { isActive: !item.isActive });
                        notify('Navigation item updated.');
                        await loadAll();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white font-semibold cursor-pointer"
                    >
                      {item.isActive ? 'Hide' : 'Show'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.deleteCmsNavigation(item.id);
                        notify('Navigation item removed.');
                        await loadAll();
                      }}
                      className="p-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : tab === 'INTEGRATIONS' ? (
          integrations.length === 0 ? (
            <AdminEmptyState
              icon={Plug}
              title="No integrations configured"
              description="Add CRM, calendar, or messaging integrations to the public directory."
            />
          ) : (
            <div className="bg-white rounded-2xl border border-[#E6E2DA] divide-y divide-[#EFECE6]">
              {integrations.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#141311]">{item.name}</span>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E6E2DA] text-[#57534E]">
                        {item.category}
                      </span>
                      <StatusPill status={item.status} />
                    </div>
                    <p className="text-xs text-[#57534E] mt-1">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminApi.deleteCmsIntegration(item.id);
                      notify('Integration removed.');
                      await loadAll();
                    }}
                    className="p-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] cursor-pointer shrink-0 w-fit"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )
        ) : tab === 'BLOG' ? (
          posts.length === 0 ? (
            <AdminEmptyState
              icon={Globe}
              title="No blog articles yet"
              description="Write and publish articles directly to the Emperor Nexus resources blog."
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
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#D94E28]">
                      {f.category}
                    </span>
                    {f.isFeatured && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E6E2DA] text-[#57534E]">
                        Featured
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-[#141311] mt-1">{f.question}</h3>
                  <p className="text-xs text-[#57534E] mt-1 leading-relaxed">{f.answer}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminApi.deleteFaq(f.id);
                    notify('FAQ entry removed.');
                    await loadAll();
                  }}
                  aria-label={`Delete FAQ ${f.question}`}
                  className="p-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E6E2DA] divide-y divide-[#EFECE6]">
            {useCases.map((u) => (
              <div
                key={u.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[#141311]">{u.title}</h3>
                    <StatusPill status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                  <p className="text-xs text-[#57534E] mt-1">{u.summary}</p>
                  <p className="text-[11px] text-[#78716C] mt-1">
                    Industry: {u.industry} · /use-cases/{u.slug}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminApi.updateUseCase(u.id, { isActive: !u.isActive });
                    notify(`${u.title} ${u.isActive ? 'hidden from' : 'restored to'} live site.`);
                    await loadAll();
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-xs font-semibold text-[#141311] cursor-pointer shrink-0 w-fit"
                >
                  {u.isActive ? 'Hide on Site' : 'Show on Site'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Page Section Modal */}
      <AdminModal
        open={Boolean(editingSection)}
        onClose={() => setEditingSection(null)}
        title={`Edit Section: /${editingSection?.pageSlug || ''} · ${editingSection?.section?.sectionKey || ''}`}
      >
        <form onSubmit={handleSaveSection} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Heading</label>
            <input
              type="text"
              required
              value={sectionForm.heading}
              onChange={(e) => setSectionForm({ ...sectionForm, heading: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">
              Subheading / Italic Accent
            </label>
            <input
              type="text"
              value={sectionForm.subheading}
              onChange={(e) => setSectionForm({ ...sectionForm, subheading: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">
              Structured Content (JSON)
            </label>
            <textarea
              rows={10}
              required
              value={sectionForm.contentJson}
              onChange={(e) => setSectionForm({ ...sectionForm, contentJson: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] font-mono text-xs"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#141311]">
            <input
              type="checkbox"
              checked={sectionForm.isActive}
              onChange={(e) => setSectionForm({ ...sectionForm, isActive: e.target.checked })}
            />
            Visible on public website
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingSection(null)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#D94E28] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save & Publish Live'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Add Navigation Link Modal */}
      <AdminModal open={navModal} onClose={() => setNavModal(false)} title="Add Navigation Link">
        <form onSubmit={handleCreateNav} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Label</label>
            <input
              type="text"
              required
              value={navForm.label}
              onChange={(e) => setNavForm({ ...navForm, label: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Path / URL</label>
            <input
              type="text"
              required
              value={navForm.href}
              onChange={(e) => setNavForm({ ...navForm, href: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#141311] mb-1">Menu Area</label>
              <select
                value={navForm.menuLocation}
                onChange={(e) => setNavForm({ ...navForm, menuLocation: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
              >
                <option value="HEADER">HEADER</option>
                <option value="FOOTER_PRODUCT">FOOTER_PRODUCT</option>
                <option value="FOOTER_USE_CASES">FOOTER_USE_CASES</option>
                <option value="FOOTER_RESOURCES">FOOTER_RESOURCES</option>
                <option value="FOOTER_COMPANY">FOOTER_COMPANY</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#141311] mb-1">Order</label>
              <input
                type="number"
                min={0}
                value={navForm.orderIndex}
                onChange={(e) => setNavForm({ ...navForm, orderIndex: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNavModal(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#D94E28] text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Adding...' : 'Add Link'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Add Integration Modal */}
      <AdminModal open={integModal} onClose={() => setIntegModal(false)} title="Add Catalog Integration">
        <form onSubmit={handleCreateIntegration} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#141311] mb-1">Name</label>
              <input
                type="text"
                required
                value={integForm.name}
                onChange={(e) => setIntegForm({ ...integForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#141311] mb-1">Slug</label>
              <input
                type="text"
                required
                value={integForm.slug}
                onChange={(e) => setIntegForm({ ...integForm, slug: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Category</label>
            <input
              type="text"
              required
              value={integForm.category}
              onChange={(e) => setIntegForm({ ...integForm, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Description</label>
            <textarea
              rows={2}
              required
              value={integForm.description}
              onChange={(e) => setIntegForm({ ...integForm, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">
              Capabilities (comma-separated)
            </label>
            <input
              type="text"
              value={integForm.capabilitiesText}
              onChange={(e) => setIntegForm({ ...integForm, capabilitiesText: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Setup Guide</label>
            <textarea
              rows={2}
              required
              value={integForm.connectionGuide}
              onChange={(e) => setIntegForm({ ...integForm, connectionGuide: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIntegModal(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#D94E28] text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Adding...' : 'Add Integration'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* New Blog Post Modal */}
      <AdminModal open={blogModal} onClose={() => setBlogModal(false)} title="Publish Blog Article">
        <form onSubmit={handleCreateBlog} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Title</label>
            <input
              type="text"
              required
              minLength={3}
              value={blogForm.title}
              onChange={(e) => setBlogForm({ ...blogForm, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Excerpt</label>
            <textarea
              rows={2}
              required
              minLength={10}
              value={blogForm.excerpt}
              onChange={(e) => setBlogForm({ ...blogForm, excerpt: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Article Body</label>
            <textarea
              rows={5}
              required
              minLength={20}
              value={blogForm.content}
              onChange={(e) => setBlogForm({ ...blogForm, content: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBlogModal(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#D94E28] text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Publishing...' : 'Publish Article'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* New FAQ Modal */}
      <AdminModal open={faqModal} onClose={() => setFaqModal(false)} title="Add Frequently Asked Question">
        <form onSubmit={handleCreateFaq} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Category</label>
            <input
              type="text"
              required
              value={faqForm.category}
              onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Question</label>
            <input
              type="text"
              required
              minLength={5}
              value={faqForm.question}
              onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141311] mb-1">Answer</label>
            <textarea
              rows={4}
              required
              minLength={5}
              value={faqForm.answer}
              onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFaqModal(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#D94E28] text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Add FAQ'}
            </button>
          </div>
        </form>
      </AdminModal>
    </AdminLayout>
  );
}
