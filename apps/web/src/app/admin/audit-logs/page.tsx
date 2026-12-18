'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Search, RefreshCw, Download, Eye } from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminDrawer,
  AdminEmptyState,
  AdminErrorBanner,
  AdminPaginationBar,
  AdminSkeletonRows,
  formatDateTime
} from '../../../components/admin/AdminPrimitives';
import { adminApi } from '../../../services/admin';

const ENTITY_FILTERS = [
  'ALL',
  'Organization',
  'User',
  'Subscription',
  'Transaction',
  'Campaign',
  'SipTrunkPool',
  'VoiceAgent'
];

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [entityType, setEntityType] = useState('ALL');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<any | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listAuditLogs({
        search: search.trim() || undefined,
        entityType: entityType !== 'ALL' ? entityType : undefined,
        page,
        limit: 20
      });
      setLogs(res.data || []);
      setTotal(res.pagination?.total ?? 0);
      setTotalPages(res.pagination?.totalPages ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit trail.');
    } finally {
      setLoading(false);
    }
  }, [search, entityType, page]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleExportCsv = () => {
    const header = ['Timestamp', 'Action', 'Entity', 'Entity ID', 'Actor Email'];
    const rows = logs.map((l) => [
      new Date(l.createdAt).toISOString(),
      l.action,
      l.entityType,
      l.entityId,
      l.actorEmail || 'system'
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `emperornexus-audit-logs-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminLayout
      title="Audit Logs"
      subtitle="Immutable trail of workspace provisioning, wallet credits, plan edits, and security events."
    >
      <div className="space-y-5 pb-8">
        {error && <AdminErrorBanner message={error} onRetry={loadLogs} />}

        <div className="bg-white rounded-2xl border border-[#E6E2DA] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search action or actor email..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] text-xs focus:outline-none focus:bg-white focus:border-[#963DFF]"
              />
            </div>

            <select
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] text-xs font-semibold text-[#141311] focus:outline-none cursor-pointer"
            >
              {ENTITY_FILTERS.map((ef) => (
                <option key={ef} value={ef}>
                  {ef === 'ALL' ? 'All Entities' : ef}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={logs.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-xs font-semibold text-[#141311] disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={loadLogs}
              className="p-2 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-[#57534E] cursor-pointer"
              aria-label="Refresh audit logs"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loading ? (
          <AdminSkeletonRows rows={6} />
        ) : logs.length === 0 ? (
          <AdminEmptyState
            icon={ShieldCheck}
            title="No audit records found"
            description="Administrative and workspace actions are logged here automatically with actor attribution."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-[#E6E2DA] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                    <th className="py-3.5 px-5 font-semibold">Timestamp</th>
                    <th className="py-3.5 px-4 font-semibold">Action</th>
                    <th className="py-3.5 px-4 font-semibold">Entity</th>
                    <th className="py-3.5 px-4 font-semibold">Actor</th>
                    <th className="py-3.5 px-5 font-semibold text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {logs.map((l) => (
                    <tr key={l.id} className="hover:bg-[#FAF8F5]">
                      <td className="py-3 px-5 text-[#57534E] whitespace-nowrap">
                        {formatDateTime(l.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#141311] capitalize">
                        {String(l.action || '').replace(/_/g, ' ').toLowerCase()}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E6E2DA] text-[11px] font-medium text-[#141311]">
                          {l.entityType}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#57534E]">
                        {l.actorEmail || l.actorName || 'System'}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelected(l)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-[#141311] font-semibold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <AdminPaginationBar
              page={page}
              totalPages={totalPages}
              total={total}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      <AdminDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? String(selected.action).replace(/_/g, ' ') : ''}
        subtitle={selected ? `${selected.entityType} · ${formatDateTime(selected.createdAt)}` : ''}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]">
                <p className="text-[#57534E]">Actor</p>
                <p className="font-bold text-[#141311] mt-0.5">{selected.actorEmail || 'System'}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]">
                <p className="text-[#57534E]">Entity Reference</p>
                <p className="font-mono font-semibold text-[#141311] mt-0.5 break-all">
                  {selected.entityId}
                </p>
              </div>
            </div>
            <div>
              <p className="font-bold text-[#141311] mb-2">Recorded Payload</p>
              <pre className="p-4 rounded-xl bg-[#141311] text-[#FAF8F5] text-[11px] overflow-x-auto leading-relaxed">
                {JSON.stringify(selected.payload || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </AdminDrawer>
    </AdminLayout>
  );
}
