'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  Globe,
  HelpCircle,
  Plus,
  RefreshCw,
  Trash2,
  Upload
} from 'lucide-react';
import type { KnowledgeDocumentModel, VoiceAgentModel } from '@talknex/shared';
import { portalApi } from '../../../services/portal';

export default function PortalKnowledgePage() {
  const [docs, setDocs] = useState<KnowledgeDocumentModel[]>([]);
  const [agents, setAgents] = useState<VoiceAgentModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<'file' | 'url' | 'faq'>('file');
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState<KnowledgeDocumentModel | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // File upload state
  const [fileTitle, setFileTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // URL crawl state
  const [urlTitle, setUrlTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');

  // FAQ pairs state
  const [faqTitle, setFaqTitle] = useState('');
  const [faqPairs, setFaqPairs] = useState<Array<{ question: string; answer: string }>>([
    { question: '', answer: '' }
  ]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [docList, agentList] = await Promise.all([
        portalApi.listKnowledge(),
        portalApi.listAgents().catch(() => [])
      ]);
      setDocs(Array.isArray(docList) ? docList : []);
      setAgents(Array.isArray(agentList) ? agentList : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load knowledge documents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUploadFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      showToast('Please select a PDF, DOCX, or TXT file first.');
      return;
    }
    setSubmitting(true);
    try {
      const doc = await portalApi.uploadKnowledgeFile(
        selectedFile,
        fileTitle.trim() || selectedFile.name,
        selectedAgentId || undefined
      );
      setDocs((prev) => [doc, ...prev]);
      setSelectedFile(null);
      setFileTitle('');
      showToast(`Uploaded "${doc.title}" (${doc.chunkCount} chunks indexed).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceUrl.trim()) return;
    setSubmitting(true);
    try {
      const doc = await portalApi.submitKnowledgeUrl({
        title: urlTitle.trim() || sourceUrl.trim(),
        url: sourceUrl.trim(),
        ...(selectedAgentId ? { agentId: selectedAgentId } : {})
      });
      setDocs((prev) => [doc, ...prev]);
      setUrlTitle('');
      setSourceUrl('');
      showToast(`Website content indexed (${doc.chunkCount} chunks).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to fetch website URL.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    const validPairs = faqPairs.filter((p) => p.question.trim() && p.answer.trim());
    if (validPairs.length === 0) {
      showToast('Add at least one question and answer pair.');
      return;
    }
    setSubmitting(true);
    try {
      const content = validPairs.map((p) => `Q: ${p.question.trim()}\nA: ${p.answer.trim()}`).join('\n\n');
      const doc = await portalApi.createKnowledgeFaqOrText({
        title: faqTitle.trim() || 'FAQ Knowledge Pack',
        sourceType: 'FAQ',
        content,
        faqPairs: validPairs,
        ...(selectedAgentId ? { agentId: selectedAgentId } : {})
      });
      setDocs((prev) => [doc, ...prev]);
      setFaqTitle('');
      setFaqPairs([{ question: '', answer: '' }]);
      showToast(`Saved "${doc.title}" (${doc.chunkCount} chunks).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save FAQ pairs.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDoc) return;
    try {
      await portalApi.deleteKnowledge(deletingDoc.id);
      setDocs((prev) => prev.filter((d) => d.id !== deletingDoc.id));
      showToast(`Removed "${deletingDoc.title}" from knowledge base.`);
      setDeletingDoc(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {toast && (
        <div className="p-3.5 rounded-xl bg-[#00f59b] text-[#060b18] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white tracking-tight">Knowledge Base</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Upload brochures, price lists, website URLs, and FAQs so AI agents answer accurately during live calls.
          </p>
        </div>
      </div>

      {/* Ingestion Panel */}
      <div className="bg-[#0a1329]/90 rounded-2xl p-5 border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'file', label: 'Upload PDF / DOCX / TXT', icon: Upload },
              { id: 'url', label: 'Website URL', icon: Globe },
              { id: 'faq', label: 'FAQ Pairs', icon: HelpCircle }
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveMode(tab.id as 'file' | 'url' | 'faq')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    activeMode === tab.id
                      ? 'bg-[#00f59b] text-[#060b18]'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="w-full sm:w-64">
            <select
              aria-label="Scope knowledge to agent"
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:border-[#00f59b] focus:outline-none"
            >
              <option value="">Shared across all agents</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  Agent: {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {activeMode === 'file' && (
          <form onSubmit={handleUploadFile} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
            <div className="md:col-span-4">
              <label htmlFor="kb-file-title" className="block font-bold text-slate-300 mb-1">
                Document Title
              </label>
              <input
                id="kb-file-title"
                type="text"
                value={fileTitle}
                onChange={(e) => setFileTitle(e.target.value)}
                placeholder="e.g. 2026 Price List & Brochure"
                className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
              />
            </div>

            <div className="md:col-span-5">
              <label htmlFor="kb-file-input" className="block font-bold text-slate-300 mb-1">
                Select File (PDF, DOCX, TXT · max 15 MB) *
              </label>
              <input
                id="kb-file-input"
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,text/plain"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2 text-slate-300 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-white/10 file:text-white"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={submitting || !selectedFile}
                className="w-full py-2.5 px-4 rounded-xl bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Indexing...' : 'Upload & Index'}
              </button>
            </div>
          </form>
        )}

        {activeMode === 'url' && (
          <form onSubmit={handleSubmitUrl} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
            <div className="md:col-span-4">
              <label htmlFor="kb-url-title" className="block font-bold text-slate-300 mb-1">
                Source Title
              </label>
              <input
                id="kb-url-title"
                type="text"
                value={urlTitle}
                onChange={(e) => setUrlTitle(e.target.value)}
                placeholder="e.g. Product Pricing Page"
                className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
              />
            </div>

            <div className="md:col-span-5">
              <label htmlFor="kb-url-input" className="block font-bold text-slate-300 mb-1">
                Public HTTPS URL *
              </label>
              <input
                id="kb-url-input"
                type="url"
                required
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://example.com/pricing"
                className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={submitting || !sourceUrl.trim()}
                className="w-full py-2.5 px-4 rounded-xl bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Fetching...' : 'Fetch & Index URL'}
              </button>
            </div>
          </form>
        )}

        {activeMode === 'faq' && (
          <form onSubmit={handleSubmitFaq} className="space-y-3 text-xs">
            <div>
              <label htmlFor="kb-faq-title" className="block font-bold text-slate-300 mb-1">
                FAQ Pack Title *
              </label>
              <input
                id="kb-faq-title"
                type="text"
                required
                value={faqTitle}
                onChange={(e) => setFaqTitle(e.target.value)}
                placeholder="e.g. Payment & Booking FAQs"
                className="w-full sm:w-96 bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              {faqPairs.map((pair, idx) => (
                <div key={idx} className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder={`Question ${idx + 1}`}
                    value={pair.question}
                    onChange={(e) =>
                      setFaqPairs((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, question: e.target.value } : p))
                      )
                    }
                    className="bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder={`Answer ${idx + 1}`}
                    value={pair.answer}
                    onChange={(e) =>
                      setFaqPairs((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, answer: e.target.value } : p))
                      )
                    }
                    className="bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setFaqPairs((prev) => [...prev, { question: '', answer: '' }])}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Row</span>
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Save FAQ Knowledge'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Knowledge Documents Table */}
      <div className="bg-[#0a1329]/90 rounded-2xl border border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Indexed Knowledge Sources</h3>
          <button
            type="button"
            onClick={loadData}
            className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-12 rounded-xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <AlertTriangle className="w-7 h-7 text-rose-400 mx-auto" />
            <p className="text-xs text-slate-400">{error}</p>
            <button
              type="button"
              onClick={loadData}
              className="px-4 py-2 rounded-xl bg-[#00f59b] text-[#060b18] text-xs font-extrabold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : docs.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <BookOpen className="w-9 h-9 text-slate-500 mx-auto" />
            <p className="text-sm font-bold text-white">No knowledge sources uploaded yet</p>
            <p className="text-xs text-slate-400">
              Upload a PDF brochure, add a webpage URL, or enter FAQ pairs above so your agents have grounded answers.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#060b18] border-b border-slate-800 text-slate-400">
                  <th className="py-3 px-4 font-semibold">Document</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold text-right">Chunks</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {docs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-white/5">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-[#00f59b] shrink-0" />
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{doc.title}</div>
                          {doc.sourceUrl && (
                            <div className="text-[10px] text-slate-400 truncate max-w-xs">{doc.sourceUrl}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 border border-white/10 text-slate-300">
                        {doc.sourceType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-white font-bold">
                      {doc.chunkCount}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          doc.status === 'READY'
                            ? 'bg-emerald-500/10 text-[#00f59b] border-emerald-500/30'
                            : doc.status === 'FAILED'
                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                            : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                        }`}
                      >
                        {doc.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setDeletingDoc(doc)}
                        aria-label={`Delete ${doc.title}`}
                        className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {deletingDoc && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#091122] border border-slate-800 p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-extrabold text-white">
              Remove &ldquo;{deletingDoc.title}&rdquo;?
            </h3>
            <p className="text-xs text-slate-400">
              All {deletingDoc.chunkCount} indexed segments from this document will be removed from agent memory.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDeletingDoc(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Remove Document
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
