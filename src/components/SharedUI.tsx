import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MinusCircle,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { AchievementCategory, ApprovalStatus, DocStatus, TrendStatus } from '../types/pbd';

export function AskiaBrandMark({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="#6D28D9" />
      <rect x="3" y="3" width="34" height="34" rx="7" fill="#3B1E7A" />
      <path d="M10 27V21H14V27H10Z" fill="#EAB308" />
      <path d="M18 27V16H22V27H18Z" fill="#FDE68A" />
      <path d="M26 27V11H30V27H26Z" fill="#FFFFFF" />
      <path d="M9 30.5H31" stroke="#EAB308" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A]">{title}</h1>
        {subtitle && (
          <p className="mt-1 text-sm text-slate-600 max-w-3xl leading-relaxed">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'neutral' | 'purple' | 'gold' | 'green' | 'orange' | 'red';
}) {
  const valueColors: Record<string, string> = {
    neutral: 'text-[#0F172A]',
    purple: 'text-[#3B1E7A]',
    gold: 'text-[#B45309]',
    green: 'text-[#15803D]',
    orange: 'text-[#C2410C]',
    red: 'text-[#B91C1C]',
  };
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-1.5">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <span className={`text-2xl font-bold tracking-tight tabular-nums ${valueColors[tone]}`}>
        {value}
      </span>
      {hint && <span className="text-xs text-slate-500 leading-snug">{hint}</span>}
    </div>
  );
}

export function CategoryText({ kategori }: { kategori: AchievementCategory }) {
  const styles: Record<AchievementCategory, string> = {
    Baik: 'text-emerald-700',
    Sedang: 'text-amber-700',
    Kurang: 'text-red-700',
    'Belum Tersedia': 'text-slate-500',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${styles[kategori]}`}>
      {kategori === 'Baik' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
      {kategori === 'Sedang' && <Clock className="w-3.5 h-3.5 shrink-0" />}
      {kategori === 'Kurang' && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
      {kategori === 'Belum Tersedia' && <MinusCircle className="w-3.5 h-3.5 shrink-0" />}
      <span>{kategori}</span>
    </span>
  );
}

export function TrendText({
  status,
  arah = 'positif',
}: {
  status: TrendStatus;
  arah?: 'positif' | 'negatif';
}) {
  if (status === 'Meningkat') {
    const good = arah === 'positif';
    return (
      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${good ? 'text-emerald-700' : 'text-red-700'}`}>
        <TrendingUp className="w-3.5 h-3.5 shrink-0" />
        <span>Meningkat</span>
      </span>
    );
  }
  if (status === 'Menurun') {
    const good = arah === 'negatif';
    return (
      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${good ? 'text-emerald-700' : 'text-red-700'}`}>
        <TrendingDown className="w-3.5 h-3.5 shrink-0" />
        <span>Menurun</span>
      </span>
    );
  }
  if (status === 'Tetap') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
        <MinusCircle className="w-3.5 h-3.5 shrink-0" />
        <span>Tetap</span>
      </span>
    );
  }
  return <span className="text-xs text-slate-500">Data tdk tersedia</span>;
}

export function DocStatusText({ status }: { status: DocStatus }) {
  const color =
    status === 'Selesai'
      ? 'text-emerald-700'
      : status === 'Perlu Ditinjau'
      ? 'text-amber-700'
      : status === 'Dalam Proses'
      ? 'text-[#6D28D9]'
      : 'text-slate-500';
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${color}`}>
      {status === 'Selesai' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
      {(status === 'Perlu Ditinjau' || status === 'Dalam Proses') && (
        <Clock className="w-3.5 h-3.5 shrink-0" />
      )}
      {(status === 'Belum Diunggah' || status === 'Belum Diproses') && (
        <MinusCircle className="w-3.5 h-3.5 shrink-0" />
      )}
      <span className="whitespace-nowrap">{status}</span>
    </span>
  );
}

export function ApprovalText({ status }: { status: ApprovalStatus }) {
  const color =
    status === 'Disetujui'
      ? 'text-emerald-700'
      : status === 'Perlu Ditinjau'
      ? 'text-amber-700'
      : status === 'Ditolak'
      ? 'text-red-700'
      : 'text-slate-600';
  return <span className={`text-xs font-semibold ${color}`}>{status}</span>;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto">
      <div className="w-12 h-12 rounded-xl bg-[#EDE9FE] text-[#3B1E7A] flex items-center justify-center mx-auto mb-4">
        {icon}
      </div>
      <h3 className="text-base font-bold text-[#0F172A]">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 bg-[#3B1E7A] text-white text-sm font-semibold rounded-lg hover:bg-[#281259] transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`w-full ${maxWidth} bg-white rounded-xl border border-slate-200 shadow-xl my-auto max-h-[90vh] flex flex-col`}>
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 shrink-0">
          <h2 className="text-base font-bold text-[#0F172A] truncate">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Hapus',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
        >
          Batal
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-4 py-2 text-sm font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 transition-colors whitespace-nowrap"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
