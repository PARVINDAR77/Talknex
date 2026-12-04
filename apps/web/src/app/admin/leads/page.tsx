'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Inbox, Search, RefreshCw } from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminAlert,
  AdminEmptyState,
  AdminPaginationBar,
  AdminTableSkeleton,
  StatusBadge,
  formatDateTime,
  formatShortDate
} from '../../../components/admin/AdminPrimitives';
import { adminApi } from '../../../services/admin';

type LeadTab = 'BOOKINGS' | 'ENQUIRIES' | 'QUALIFIED' | 'NEWSLETTER';

export default function AdminLeadsPage() {
  const [tab, setTab] = useState<LeadTab>('BOOKINGS');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let res;
      if (tab === 'BOOKINGS') {
        res = await adminApi.listDemoBookings({ search: search.trim() || undefined, page, limit: 15 });
      } else if (tab === 'ENQUIRIES') {
        res = await adminApi.listContactEnquiries({ search: search.trim() || undefined, page, limit: 15 });
      } else if (tab === 'QUALIFIED') {
        res = await adminApi.listQualifiedAiLeads({ search: search.trim() || undefined, page, limit: 15 });
      } else {
        res = await adminApi.listNewsletterSubscribers({ search: search.trim() || undefined, page, limit: 20 });
      }
      setItems(res.data || []);
      setPagination({
        total: res.pagination?.total ?? 0,
        totalPages: res.pagination?.totalPages ?? 1
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load lead records.');
    } finally {
      setLoading(false);
    }
  }, [tab, search, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleBookingStatus = async (id: string, status: string) => {
    try {
      await adminApi.updateDemoBookingStatus(id, status);
      setNotice({ type: 'success', text: `Demo booking marked ${status}.` });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Status update failed.' });
    }
  };

  const handleEnquiryStatus = async (id: string, status: string) => {
    try {
      await adminApi.updateContactEnquiryStatus(id, status);
      setNotice({ type: 'success', text: `Contact enquiry updated to ${status}.` });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Status update failed.' });
    }
  };

  return (
    <AdminLayout
      title="Leads & Enquiries"
      subtitle="Manage website demo bookings, contact requests, newsletter signups, and cross-workspace AI qualified leads."
    >
      <div className="space-y-5 pb-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl bg-white border border-[#E6E2DA] p-1 text-xs">
            {[
              { key: 'BOOKINGS', label: 'Demo Bookings' },
              { key: 'ENQUIRIES', label: 'Contact Enquiries' },
              { key: 'QUALIFIED', label: 'AI Qualified Leads' },
              { key: 'NEWSLETTER', label: 'Newsletter' }
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setTab(t.key as LeadTab);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                  tab === t.key ? 'bg-[#141311] text-white' : 'text-[#57534E] hover:text-[#141311]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-64">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search contact, company, or summary..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs"
              />
            </div>
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl bg-white border border-[#E6E2DA] hover:bg-[#FAF8F5] cursor-pointer"
              aria-label="Refresh leads"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {notice && <AdminAlert type={notice.type} message={notice.text} onDismiss={() => setNotice(null)} />}
        {error && <AdminAlert type="error" message={error} onRetry={loadData} />}

        {loading ? (
          <AdminTableSkeleton rows={5} cols={5} />
        ) : items.length === 0 ? (
          <AdminEmptyState
            title="No records in this queue yet"
            description="Submissions from the public website and customer voice agents appear here in real time."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-[#E6E2DA] overflow-hidden">
            <div className="overflow-x-auto">
              {tab === 'BOOKINGS' && (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                      <th className="py-3.5 px-5 font-semibold">Contact & Company</th>
                      <th className="py-3.5 px-4 font-semibold">Preferred Slot</th>
                      <th className="py-3.5 px-4 font-semibold">Requirements</th>
                      <th className="py-3.5 px-4 font-semibold">Status</th>
                      <th className="py-3.5 px-5 font-semibold text-right">Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6]">
                    {items.map((b) => (
                      <tr key={b.id} className="hover:bg-[#FAF8F5]">
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-[#141311]">{b.name}</p>
                          <p className="text-[11px] text-[#6B655D]">
                            {b.company} · {b.email} · {b.phone}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-[#141311] font-medium">
                          {formatShortDate(b.preferredDate)} · {b.preferredTime}
                        </td>
                        <td className="py-3.5 px-4 text-[#57534E] max-w-xs truncate">
                          {b.requirements || b.industry}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={b.status} />
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <select
                            value={b.status}
                            onChange={(e) => handleBookingStatus(b.id, e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white text-xs font-semibold cursor-pointer"
                          >
                            <option value="CONFIRMED">Confirmed</option>
                            <option value="RESCHEDULED">Rescheduled</option>
                            <option value="COMPLETED">Completed</option>
                            <option value="CANCELLED">Cancelled</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {tab === 'ENQUIRIES' && (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                      <th className="py-3.5 px-5 font-semibold">Contact & Company</th>
                      <th className="py-3.5 px-4 font-semibold">Industry & Message</th>
                      <th className="py-3.5 px-4 font-semibold">Received</th>
                      <th className="py-3.5 px-4 font-semibold">Status</th>
                      <th className="py-3.5 px-5 font-semibold text-right">Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6]">
                    {items.map((e) => (
                      <tr key={e.id} className="hover:bg-[#FAF8F5]">
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-[#141311]">{e.name}</p>
                          <p className="text-[11px] text-[#6B655D]">
                            {e.company} · {e.email}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 max-w-sm">
                          <p className="font-semibold text-[#141311]">{e.industry}</p>
                          <p className="text-[11px] text-[#57534E] line-clamp-2">{e.message}</p>
                        </td>
                        <td className="py-3.5 px-4 text-[#6B655D]">{formatDateTime(e.createdAt)}</td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={e.status} />
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <select
                            value={e.status}
                            onChange={(ev) => handleEnquiryStatus(e.id, ev.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white text-xs font-semibold cursor-pointer"
                          >
                            <option value="NEW">New</option>
                            <option value="IN_REVIEW">In Review</option>
                            <option value="CONTACTED">Contacted</option>
                            <option value="QUALIFIED">Qualified</option>
                            <option value="CLOSED">Closed</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {tab === 'QUALIFIED' && (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                      <th className="py-3.5 px-5 font-semibold">Workspace & Caller</th>
                      <th className="py-3.5 px-4 font-semibold">AI Qualification Summary</th>
                      <th className="py-3.5 px-4 font-semibold text-right">Score</th>
                      <th className="py-3.5 px-4 font-semibold">Temperature</th>
                      <th className="py-3.5 px-5 font-semibold text-right">Captured</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6]">
                    {items.map((q) => (
                      <tr key={q.id} className="hover:bg-[#FAF8F5]">
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-[#141311]">
                            {q.organization?.name || 'Workspace'}
                          </p>
                          <p className="text-[11px] text-[#6B655D]">
                            {q.campaignLead?.name || q.callRecord?.callerNumber || 'Caller'} ·{' '}
                            {q.callRecord?.channel || 'PSTN'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 max-w-md">
                          <p className="text-[#141311] font-medium line-clamp-2">{q.summary}</p>
                          <p className="text-[11px] text-[#6B655D] mt-0.5">
                            Next: {q.nextAction}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-[#141311] tabular-nums">
                          {q.score}/100
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={q.temperature} />
                        </td>
                        <td className="py-3.5 px-5 text-right text-[#6B655D]">
                          {formatDateTime(q.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {tab === 'NEWSLETTER' && (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                      <th className="py-3.5 px-5 font-semibold">Subscriber Email</th>
                      <th className="py-3.5 px-4 font-semibold">Status</th>
                      <th className="py-3.5 px-5 font-semibold text-right">Subscribed On</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6]">
                    {items.map((n) => (
                      <tr key={n.id} className="hover:bg-[#FAF8F5]">
                        <td className="py-3.5 px-5 font-semibold text-[#141311]">{n.email}</td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={n.isActive ? 'ACTIVE' : 'CANCELLED'} />
                        </td>
                        <td className="py-3.5 px-5 text-right text-[#6B655D]">
                          {formatDateTime(n.subscribedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <AdminPaginationBar
              page={page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
