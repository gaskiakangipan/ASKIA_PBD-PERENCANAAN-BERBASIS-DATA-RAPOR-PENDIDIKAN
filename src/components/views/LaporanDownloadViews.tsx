import React, { useState } from 'react';
import {
  Archive,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type { NavSection, PeriodData, SchoolIdentity } from '../../types/pbd';
import {
  buildArkasRecap,
  formatRupiah,
  slugifyFilePart,
  validateCompleteness,
} from '../../lib/pbdLogic';
import {
  downloadRaporTemplate,
  exportArkasExcel,
  exportProcessedRaporExcel,
  exportRkjmExcel,
  exportRktExcel,
} from '../../lib/exportExcel';
import {
  exportFullPbdDocx,
  exportRkjmDocx,
  exportRktDocx,
} from '../../lib/exportWord';
import {
  exportAnalisisPdf,
  exportArkasPdf,
  exportLaporanPbdPdf,
  exportRkjmPdf,
  exportRktPdf,
} from '../../lib/exportPdf';
import { loadOriginalWorkbook } from '../../lib/excelStore';
import { saveAs } from 'file-saver';
import { ConfirmDialog, DocStatusText, SectionHeader, StatCard } from '../SharedUI';

export function LaporanPbdView({
  school,
  data,
  onNavigate,
}: {
  school: SchoolIdentity;
  data: PeriodData;
  onNavigate: (sec: NavSection) => void;
}) {
  const recap = buildArkasRecap(data.arkas, data.period.paguAnggaran);
  const checklist = validateCompleteness(school, data);
  const avgProgress =
    data.rkt.length > 0
      ? Math.round(data.rkt.reduce((a, r) => a + r.persentasePelaksanaan, 0) / data.rkt.length)
      : 0;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Laporan Perencanaan Berbasis Data"
        subtitle="Ringkasan eksekutif terpadu dari hasil analisis, prioritas, RKJM, RKT/RKJP, rencana ARKAS, dan progres pelaksanaan."
        actions={
          <>
            <button
              type="button"
              onClick={() => void exportFullPbdDocx(school, data)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80"
            >
              <FileText className="w-3.5 h-3.5" />
              Unduh Word
            </button>
            <button
              type="button"
              onClick={() => exportLaporanPbdPdf(school, data)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259]"
            >
              <Printer className="w-4 h-4" />
              Unduh PDF
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Indikator Dianalisis" value={data.indicators.length} tone="purple" />
        <StatCard label="Prioritas Disetujui" value={data.priorities.filter((p) => p.statusPersetujuan === 'Disetujui').length} tone="gold" />
        <StatCard label="Rata-rata Progres RKT" value={`${avgProgress}%`} tone="green" />
        <StatCard label="Total Anggaran ARKAS" value={formatRupiah(recap.totalAnggaran)} tone="purple" />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-bold text-[#0F172A] mb-3">Ringkasan Kesiapan Dokumen</h3>
        <div className="divide-y divide-slate-100">
          {checklist.map((c) => (
            <div key={c.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
              <div>
                <div className="font-semibold text-[#0F172A]">{c.label}</div>
                <div className="text-xs text-slate-500">{c.hint}</div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <DocStatusText status={c.status} />
                <button
                  type="button"
                  onClick={() => onNavigate(c.section)}
                  className="text-xs font-semibold text-[#6D28D9] underline"
                >
                  Tinjau
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DownloadCenterView({
  school,
  data,
}: {
  school: SchoolIdentity;
  data: PeriodData;
}) {
  const [statusMsg, setStatusMsg] = useState('');

  const handleDownloadProcessedRapor = async () => {
    const latestUpload = data.uploads.find((u) => u.jenis === 'rapor');
    const stored = latestUpload ? await loadOriginalWorkbook(latestUpload.id) : null;
    exportProcessedRaporExcel(school, data, stored?.data || null);
    setStatusMsg(
      stored
        ? 'Berhasil mengunduh salinan Rapor Pendidikan asli dengan tambahan worksheet hasil analisis.'
        : 'Berhasil mengunduh file Excel hasil pengolahan Rapor Pendidikan.',
    );
  };

  const fileSlug = `${slugifyFilePart(school.nama)}_${data.period.tahunAnggaran}`;

  const items = [
    {
      title: 'Rapor Pendidikan Hasil Pengolahan (Excel)',
      fileName: `RAPOR_PENDIDIKAN_HASIL_ANALISIS_${fileSlug}.xlsx`,
      desc: 'Menyertakan worksheet asli (bila tersedia) ditambah lembar Identitas, Hasil Analisis, dan Daftar Prioritas.',
      actions: [
        { label: 'Unduh Excel', icon: FileSpreadsheet, onClick: () => void handleDownloadProcessedRapor(), primary: true },
      ],
    },
    {
      title: 'Hasil Analisis Rapor Pendidikan',
      fileName: `ANALISIS_RAPOR_${fileSlug}.pdf`,
      desc: 'Tabel lengkap 10 kolom capaian, perubahan skor, tren, dan rekomendasi pembenahan.',
      actions: [
        { label: 'PDF', icon: Printer, onClick: () => exportAnalisisPdf(school, data), primary: false },
      ],
    },
    {
      title: 'RKJM – Rencana Kerja Jangka Menengah (4 Tahun)',
      fileName: `RKJM_${slugifyFilePart(school.nama)}_${data.period.rkjmYears[0]}-${data.period.rkjmYears[3]}.xlsx`,
      desc: 'Dokumen perencanaan strategis empat tahun terintegrasi dengan prioritas pembenahan.',
      actions: [
        { label: 'Excel', icon: FileSpreadsheet, onClick: () => exportRkjmExcel(school, data), primary: true },
        { label: 'Word', icon: FileText, onClick: () => void exportRkjmDocx(school, data), primary: false },
        { label: 'PDF', icon: Printer, onClick: () => exportRkjmPdf(school, data), primary: false },
      ],
    },
    {
      title: 'RKT / RKJP – Rencana Kerja Tahunan',
      fileName: `RKT_RKJP_${fileSlug}.xlsx`,
      desc: 'Rencana kerja tahun anggaran aktif beserta status monitoring dan target keberhasilan.',
      actions: [
        { label: 'Excel', icon: FileSpreadsheet, onClick: () => exportRktExcel(school, data), primary: true },
        { label: 'Word', icon: FileText, onClick: () => void exportRktDocx(school, data), primary: false },
        { label: 'PDF', icon: Printer, onClick: () => exportRktPdf(school, data), primary: false },
      ],
    },
    {
      title: 'Lembar Kerja ARKAS',
      fileName: `LEMBAR_KERJA_ARKAS_${fileSlug}.xlsx`,
      desc: 'Dilengkapi rumus otomatis (Volume × Harga Satuan), rekap per sumber dana, dan rekap per program. Bukan file impor resmi sebelum verifikasi referensi ARKAS.',
      actions: [
        { label: 'Excel', icon: FileSpreadsheet, onClick: () => exportArkasExcel(school, data), primary: true },
        { label: 'PDF', icon: Printer, onClick: () => exportArkasPdf(school, data), primary: false },
      ],
    },
    {
      title: 'Dokumen PBD Lengkap (A4 Formal)',
      fileName: `DOKUMEN_PBD_LENGKAP_${fileSlug}.docx`,
      desc: 'Sampul, identitas sekolah, kata pengantar, analisis, prioritas, RKJM, RKT, ARKAS, hingga lembar pengesahan.',
      actions: [
        { label: 'Word (.docx)', icon: FileText, onClick: () => void exportFullPbdDocx(school, data), primary: true },
        { label: 'Ringkasan PDF', icon: Printer, onClick: () => exportLaporanPbdPdf(school, data), primary: false },
      ],
    },
    {
      title: 'Template Contoh Rapor Pendidikan',
      fileName: 'TEMPLATE_RAPOR_PENDIDIKAN_ASKIA.xlsx',
      desc: 'Gunakan sebagai contoh struktur Excel untuk mempelajari atau menguji alur unggah.',
      actions: [
        { label: 'Unduh Template', icon: Download, onClick: downloadRaporTemplate, primary: false },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Download Rapor & Hasil Pengolahan"
        subtitle="Pusat unduhan seluruh dokumen ASKIA PBD dalam format Excel, Word (.docx), dan PDF yang otomatis menggunakan identitas sekolah aktif."
      />
      {statusMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm text-emerald-800">
          {statusMsg}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => (
          <div
            key={item.title}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">{item.title}</h3>
              <p className="text-[11px] font-mono text-slate-500 mt-0.5 break-all">
                {item.fileName}
              </p>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">{item.desc}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {item.actions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={act.onClick}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      act.primary
                        ? 'bg-[#3B1E7A] text-white hover:bg-[#281259]'
                        : 'bg-[#EDE9FE] text-[#3B1E7A] hover:bg-purple-200/80'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {act.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PeriodArchiveView({
  school,
  periods,
  activePeriodId,
  onSelectPeriod,
  onCreatePeriod,
  onCopyPeriodAsDraft,
  onToggleArchive,
  onDeletePeriod,
}: {
  school: SchoolIdentity;
  periods: PeriodData[];
  activePeriodId: string;
  onSelectPeriod: (id: string) => void;
  onCreatePeriod: (tahun: number) => void;
  onCopyPeriodAsDraft: (sourceId: string, nextTahun: number) => void;
  onToggleArchive: (id: string) => void;
  onDeletePeriod: (id: string) => void;
}) {
  const [newYear, setNewYear] = useState(2028);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const active = periods.find((p) => p.period.id === activePeriodId) || periods[0];

  const exportArchiveJson = (p: PeriodData) => {
    const blob = new Blob([JSON.stringify({ school, periodData: p }, null, 2)], {
      type: 'application/json',
    });
    saveAs(blob, `ARSIP_ASKIA_${slugifyFilePart(school.nama)}_${p.period.tahunAnggaran}.json`);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Pengelolaan Periode & Arsip"
        subtitle="Pergantian tahun anggaran tidak menghapus data periode sebelumnya. Anda dapat membuat periode baru, menyalin draf, atau mengarsipkan."
      />

      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-end gap-3">
        <div>
          <label htmlFor="new-period-year" className="block text-xs font-semibold text-slate-700 mb-1">
            Tahun Anggaran Baru
          </label>
          <input
            id="new-period-year"
            type="number"
            className="w-36 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
            value={newYear}
            onChange={(e) => setNewYear(Number(e.target.value))}
          />
        </div>
        <button
          type="button"
          onClick={() => onCreatePeriod(newYear)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3B1E7A] text-white text-sm font-semibold rounded-lg hover:bg-[#281259] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Buat Periode Kosong
        </button>
        {active && (
          <button
            type="button"
            onClick={() => onCopyPeriodAsDraft(active.period.id, newYear)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#EDE9FE] text-[#3B1E7A] text-sm font-semibold rounded-lg hover:bg-purple-200/80 whitespace-nowrap"
          >
            <Copy className="w-4 h-4" />
            Salin Periode Aktif ke {newYear}
          </button>
        )}
      </div>

      <div className="space-y-3">
        {periods.map((p) => {
          const isCurrent = p.period.id === activePeriodId;
          return (
            <div
              key={p.period.id}
              className={`bg-white border rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                isCurrent ? 'border-[#6D28D9]' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">{p.period.label}</h3>
                  {isCurrent && (
                    <span className="text-xs font-semibold text-[#3B1E7A]">· Aktif</span>
                  )}
                  {p.period.archived && (
                    <span className="text-xs font-semibold text-amber-700">· Diarsipkan</span>
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {p.indicators.length} indikator · {p.priorities.length} prioritas · {p.rkjm.length} program RKJM · {p.rkt.length} kegiatan RKT · {p.arkas.length} rincian ARKAS
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!isCurrent && (
                  <button
                    type="button"
                    onClick={() => onSelectPeriod(p.period.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259]"
                  >
                    Buka Periode
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => exportArchiveJson(p)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Backup JSON
                </button>
                <button
                  type="button"
                  onClick={() => onToggleArchive(p.period.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
                >
                  <Archive className="w-3.5 h-3.5" />
                  {p.period.archived ? 'Buka Arsip' : 'Arsipkan'}
                </button>
                {periods.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setDeleteId(p.period.id)}
                    aria-label={`Hapus ${p.period.label}`}
                    className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Riwayat Aktivitas */}
      {active && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0F172A] mb-3">Riwayat Aktivitas Perubahan</h3>
          {active.activityLogs.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada riwayat aktivitas tercatat.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {active.activityLogs.slice(0, 15).map((log) => (
                <li key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <span className="font-semibold text-[#0F172A]">{log.action}</span> —{' '}
                    <span className="text-slate-600">{log.detail}</span>
                  </div>
                  <div className="text-slate-500 whitespace-nowrap font-mono">
                    {log.actor} · {new Date(log.timestamp).toLocaleDateString('id-ID')}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Hapus Periode Perencanaan"
        message="Tindakan ini akan menghapus seluruh data pada periode yang dipilih. Pastikan Anda sudah menyimpan Backup JSON jika masih diperlukan."
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) onDeletePeriod(deleteId);
          setDeleteId(null);
        }}
      />
    </div>
  );
}

export function HelpCenterView() {
  const steps = [
    ['Tahap 1 – Persiapan', 'Lengkapi identitas sekolah, logo, pagu anggaran tahunan, dan rentang 4 tahun RKJM pada menu Data Sekolah.'],
    ['Tahap 2 – Upload', 'Unggah file Excel Rapor Pendidikan (.xlsx atau .xls) atau unduh template contoh di menu Rapor Pendidikan.'],
    ['Tahap 3 – Validasi', 'Periksa worksheet terdeteksi dan sesuaikan pemetaan kolom bila susunan file berbeda.'],
    ['Tahap 4 – Analisis', 'Tekan Analisis Rapor Pendidikan untuk menghitung perubahan skor dan kategori secara otomatis.'],
    ['Tahap 5 – Prioritas', 'Gunakan Analisis Kualitatif AI (opsional) atau sunting manual, lalu pilih indikator dengan tombol Jadikan Prioritas.'],
    ['Tahap 6 – Persetujuan', 'Urutkan, tambahkan catatan, dan setujui daftar prioritas pada menu Prioritas Pembenahan.'],
    ['Tahap 7 – RKJM', 'Klik Generate RKJM Otomatis untuk menyusun rancangan program 4 tahun dari prioritas yang disetujui.'],
    ['Tahap 8 – RKT / RKJP', 'Klik Isi Otomatis dari Prioritas pada tahun anggaran aktif dan pantau progres di tab Monitoring Program.'],
    ['Tahap 9 – ARKAS', 'Rinci komponen dan uraian belanja (Volume × Harga Satuan otomatis). Unggah referensi resmi ARKAS bila tersedia.'],
    ['Tahap 10 – Dokumen', 'Periksa Preview A4 Dokumen PBD lengkap (Sampul s.d. Lembar Pengesahan) dan lengkapi narasi.'],
    ['Tahap 11 – Download', 'Unduh seluruh berkas dalam format Excel, Word (.docx), dan PDF pada menu Download Hasil.'],
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Pusat Bantuan & Panduan Penggunaan"
        subtitle="Alur kerja lengkap ASKIA PBD dari unggah Rapor Pendidikan hingga dokumen siap cetak."
      />
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-sm font-bold text-[#0F172A] mb-4">11 Tahap Penggunaan ASKIA PBD</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {steps.map(([title, desc]) => (
            <div key={title} className="border-b border-slate-100 pb-3">
              <div className="text-sm font-bold text-[#3B1E7A]">{title}</div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
