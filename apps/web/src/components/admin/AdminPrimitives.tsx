'use client';

import React, { useEffect } from 'react';
import { AlertCircle, RefreshCw, X, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';

export function formatInr(amount: number | undefined | null): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  })}`;
}

export function formatRelativeDate(iso?: string | Date | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatShortDate(iso?: string | Date | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso?: string | Date | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function StatusBadge({
  status,
  label,
  className = ''
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  const s = (status || '').toUpperCase();
  let tone = 'bg-[#F3EFE8] text-[#4A453E] border-[#E6E2DA]';
  if (
    ['ACTIVE', 'SUCCESS', 'HEALTHY', 'OPERATIONAL', 'PUBLISHED', 'COMPLETED', 'CONFIRMED', 'DELIVERED', 'QUALIFIED', 'HOT'].includes(s)
  ) {
    tone = 'bg-emerald-50 text-emerald-800 border-emerald-200';
  } else if (
    ['TRIAL', 'PENDING', 'DEGRADED', 'TESTING', 'IN_REVIEW', 'CONTACTED', 'WARM', 'RETRYING', 'DRAFT', 'PAUSED', 'RESCHEDULED'].includes(s)
  ) {
    tone = 'bg-amber-50 text-amber-800 border-amber-200';
  } else if (
    ['SUSPENDED', 'FAILED', 'DOWN', 'CANCELLED', 'REFUNDED', 'PAST_DUE', 'UNHEALTHY', 'DLQ', 'DND_BLOCKED', 'INACTIVE'].includes(s)
  ) {
    tone = 'bg-rose-50 text-rose-800 border-rose-200';
  } else if (['NEW', 'RUNNING', 'COLD', 'ARCHIVED', 'CLOSED'].includes(s)) {
    tone = 'bg-sky-50 text-sky-800 border-sky-200';
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${tone} ${className}`}
    >
      {label || s.replace(/_/g, ' ')}
    </span>
  );
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return <StatusBadge status={status} label={label} />;
}

export function AdminAlert({
  type = 'error',
  message,
  onRetry,
  onDismiss
}: {
  type?: 'error' | 'success' | 'info';
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  const styles =
    type === 'success'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
      : type === 'info'
      ? 'bg-[#FDF1EC] border-[#F4C7B8] text-[#8F2B11]'
      : 'bg-rose-50 border-rose-200 text-rose-900';

  return (
    <div className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${styles}`}>
      <div className="flex items-center gap-2.5 min-w-0">
        {type === 'success' ? (
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
        ) : (
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
        )}
        <span className="font-medium leading-relaxed">{message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E6E2DA] text-[#141311] font-semibold hover:bg-[#FAF8F5] cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

export function AdminErrorBanner({
  message,
  onRetry
}: {
  message: string;
  onRetry?: () => void;
}) {
  return <AdminAlert type="error" message={message} onRetry={onRetry} />;
}

export function AdminTableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="grid gap-4"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className="h-4 bg-[#EFECE6] rounded" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function AdminSkeletonRows({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return <AdminTableSkeleton rows={rows} cols={cols} />;
}

export function AdminEmptyState({
  icon: Icon,
  title,
  description,
  action
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-[#E6E2DA] py-12 px-6 text-center">
      {Icon && (
        <div className="w-11 h-11 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] flex items-center justify-center mx-auto mb-3 text-[#57534E]">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <p className="text-sm font-bold text-[#141311]">{title}</p>
      <p className="text-xs text-[#6B655D] mt-1.5 max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AdminPaginationBar({
  page,
  totalPages,
  total,
  onPageChange
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (next: number) => void;
}) {
  if (total === 0) return null;
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 border-t border-[#EFECE6] bg-[#FAF8F5] text-xs text-[#6B655D]">
      <span>
        Showing page <strong className="text-[#141311]">{page}</strong> of{' '}
        <strong className="text-[#141311]">{Math.max(1, totalPages)}</strong> ({total} total)
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white text-[#141311] font-medium hover:bg-[#FAF8F5] disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Prev</span>
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white text-[#141311] font-medium hover:bg-[#FAF8F5] disabled:opacity-40 cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function AdminModal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
  maxWidthClass
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
  maxWidthClass?: string;
}) {
  const widthCls = maxWidthClass || maxWidth;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141311]/55 backdrop-blur-xs">
      <div
        className={`w-full ${widthCls} bg-white rounded-2xl border border-[#E6E2DA] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}
      >
        <div className="px-6 py-4 border-b border-[#EFECE6] flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#141311]">{title}</h2>
            {subtitle && <p className="text-xs text-[#6B655D] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#6B655D] hover:text-[#141311] hover:bg-[#FAF8F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function AdminDrawer({
  open,
  onClose,
  title,
  subtitle,
  children
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#141311]/50 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative w-full max-w-2xl bg-white h-full border-l border-[#E6E2DA] shadow-2xl flex flex-col z-10">
        <div className="px-6 py-4 border-b border-[#EFECE6] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#141311] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-[#6B655D] mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg text-[#6B655D] hover:text-[#141311] hover:bg-[#FAF8F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
