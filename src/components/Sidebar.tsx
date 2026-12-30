import React from 'react';
import {
  Archive,
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  CalendarRange,
  CheckSquare,
  Columns3,
  Download,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  LayoutDashboard,
  ListChecks,
  PieChart,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/pbd';
import { AskiaBrandMark } from './SharedUI';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'utama' | 'perencanaan' | 'dokumen' | 'sistem';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'utama' },
  { id: 'sekolah', label: 'Data Sekolah', icon: Building2, group: 'utama' },
  { id: 'rapor', label: 'Rapor Pendidikan', icon: FileSpreadsheet, group: 'utama' },
  { id: 'pemetaan', label: 'Pemetaan Rapor', icon: Columns3, group: 'utama' },
  { id: 'analisis', label: 'Analisis Rapor', icon: BarChart3, group: 'utama' },
  { id: 'prioritas', label: 'Prioritas Pembenahan', icon: ListChecks, group: 'perencanaan' },
  { id: 'rkjm', label: 'RKJM (4 Tahun)', icon: CalendarRange, group: 'perencanaan' },
  { id: 'rkt', label: 'RKT / RKJP', icon: CheckSquare, group: 'perencanaan' },
  { id: 'arkas', label: 'Lembar Kerja ARKAS', icon: Calculator, group: 'perencanaan' },
  { id: 'dokumen', label: 'Dokumen PBD', icon: BookOpen, group: 'dokumen' },
  { id: 'laporan', label: 'Laporan PBD', icon: PieChart, group: 'dokumen' },
  { id: 'download', label: 'Download Hasil', icon: Download, group: 'dokumen' },
  { id: 'periode', label: 'Periode & Arsip', icon: Archive, group: 'sistem' },
  { id: 'bantuan', label: 'Pusat Bantuan', icon: HelpCircle, group: 'sistem' },
];

const GROUP_LABELS: Record<NavItem['group'], string> = {
  utama: 'Analisis & Data',
  perencanaan: 'Perencanaan & Anggaran',
  dokumen: 'Dokumen & Ekspor',
  sistem: 'Pengelolaan',
};

export function Sidebar({
  active,
  onSelect,
  mobileOpen,
  onCloseMobile,
  schoolName,
  npsn,
}: {
  active: NavSection;
  onSelect: (id: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  schoolName: string;
  npsn: string;
}) {
  const renderNavContent = () => (
    <div className="flex flex-col h-full bg-[#281259] text-white">
      <div className="flex items-center justify-between gap-3 px-4 py-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <AskiaBrandMark className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-extrabold tracking-tight text-white truncate">
              ASKIA PBD
            </div>
            <div className="text-[11px] leading-tight text-purple-200">
              Perencanaan Berbasis Data
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu navigasi"
          className="lg:hidden p-1.5 rounded-lg text-purple-200 hover:text-white hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Menu utama ASKIA PBD" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {(['utama', 'perencanaan', 'dokumen', 'sistem'] as const).map((group) => (
          <div key={group}>
            <div className="px-3 mb-1.5 text-[11px] font-semibold text-purple-300 tracking-wide">
              {GROUP_LABELS[group]}
            </div>
            <ul className="space-y-0.5">
              {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(item.id);
                        onCloseMobile();
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#EAB308] text-[#1E103D] font-bold'
                          : 'text-purple-100 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="px-4 py-3.5 border-t border-white/10 bg-[#200E48] shrink-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <FileText className="w-4 h-4 text-[#EAB308] mt-0.5 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              {schoolName || 'Satuan Pendidikan'}
            </div>
            <div className="text-[11px] text-purple-200 font-mono tabular-nums truncate">
              NPSN {npsn || '—'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 no-print">
        {renderNavContent()}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full shadow-2xl">
            {renderNavContent()}
          </aside>
        </div>
      )}
    </>
  );
}
