import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  Printer,
  Search,
  Sparkles,
  Square,
  Star,
} from 'lucide-react';
import type {
  AchievementCategory,
  PeriodData,
  RaporIndicator,
  SchoolIdentity,
} from '../../types/pbd';
import { formatNumberId } from '../../lib/pbdLogic';
import { postAiJson, truncateText } from '../../lib/aiClient';
import { exportProcessedRaporExcel } from '../../lib/exportExcel';
import { exportAnalisisPdf } from '../../lib/exportPdf';
import { CategoryText, Modal, SectionHeader, TrendText } from '../SharedUI';

const AI_BATCH_SIZE = 3;
const AI_MAX_BATCH_INDICATORS = 15;

interface AiAnalysisItem {
  id: string;
  masalahBukti?: string;
  akarMasalahDugaan?: string;
  rekomendasiPembenahan?: string;
  alasanPemilihan?: string;
  sasaranPerubahan?: string;
  indikatorKeberhasilan?: string;
}

function toAiPayloadIndicator(i: RaporIndicator) {
  return {
    id: i.id,
    kode: truncateText(i.kode, 60) || i.kode,
    nama: truncateText(i.nama, 300) || i.nama,
    capaianLabel: truncateText(i.capaianLabel, 200) || i.capaianLabel,
    kategori: truncateText(i.kategori, 60) || i.kategori,
    skorBerjalan: i.skorBerjalan,
    skorSebelumnya: i.skorSebelumnya,
    perubahan: i.perubahan,
    statusTren: truncateText(i.statusTren, 120) || i.statusTren,
    deskripsi: truncateText(i.deskripsi, 800),
    rekomendasiSumber: truncateText(i.rekomendasiSumber, 800),
  };
}

function mergeAnalyses(
  baseList: RaporIndicator[],
  analyses: AiAnalysisItem[],
): { next: RaporIndicator[]; updatedCount: number } {
  const map = new Map<string, Partial<RaporIndicator>>();
  for (const a of analyses) {
    if (!a || !a.id) continue;
    map.set(a.id, {
      ...(a.masalahBukti ? { masalahBukti: a.masalahBukti } : {}),
      ...(a.akarMasalahDugaan ? { akarMasalahDugaan: a.akarMasalahDugaan } : {}),
      ...(a.rekomendasiPembenahan ? { rekomendasiPembenahan: a.rekomendasiPembenahan } : {}),
      ...(a.alasanPemilihan ? { alasanPemilihan: a.alasanPemilihan } : {}),
      ...(a.sasaranPerubahan ? { sasaranPerubahan: a.sasaranPerubahan } : {}),
      ...(a.indikatorKeberhasilan ? { indikatorKeberhasilan: a.indikatorKeberhasilan } : {}),
      sumberAnalisis: 'ai' as const,
    });
  }
  let updatedCount = 0;
  const next = baseList.map((ind) => {
    const patch = map.get(ind.id);
    if (!patch) return ind;
    updatedCount += 1;
    return { ...ind, ...patch };
  });
  return { next, updatedCount };
}

export function AnalysisView({
  school,
  data,
  onTogglePriority,
  onUpdateIndicator,
  onBatchUpdateIndicators,
}: {
  school: SchoolIdentity;
  data: PeriodData;
  onTogglePriority: (indicatorId: string) => void;
  onUpdateIndicator: (updated: RaporIndicator) => void;
  onBatchUpdateIndicators: (updatedList: RaporIndicator[]) => void;
}) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'Semua' | AchievementCategory>('Semua');
  const [prioFilter, setPrioFilter] = useState<'Semua' | 'Prioritas' | 'Non-Prioritas'>('Semua');
  const [sortBy, setSortBy] = useState<'kode' | 'perubahan_turun' | 'prioritas'>('prioritas');
  const [activeInd, setActiveInd] = useState<RaporIndicator | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiProgress, setAiProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [aiError, setAiError] = useState('');
  const [aiSuccess, setAiSuccess] = useState('');
  const [singleAiLoading, setSingleAiLoading] = useState(false);
  const [singleAiError, setSingleAiError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data.indicators.filter((ind) => {
      if (catFilter !== 'Semua' && ind.kategori !== catFilter) return false;
      if (prioFilter === 'Prioritas' && !ind.isPrioritas) return false;
      if (prioFilter === 'Non-Prioritas' && ind.isPrioritas) return false;
      if (q && !`${ind.kode} ${ind.nama} ${ind.dimensi}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'kode') return a.kode.localeCompare(b.kode);
      if (sortBy === 'perubahan_turun') {
        const av = a.perubahan ?? 9999;
        const bv = b.perubahan ?? 9999;
        return av - bv;
      }
      return b.skorPrioritas - a.skorPrioritas;
    });
  }, [data.indicators, search, catFilter, prioFilter, sortBy]);

  const handleStopAiAnalysis = () => {
    abortRef.current?.abort();
  };

  const handleRunAiAnalysis = async () => {
    const targets = filtered.slice(0, AI_MAX_BATCH_INDICATORS);
    if (targets.length === 0) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setAiLoading(true);
    setAiError('');
    setAiSuccess('');
    setAiProgress({ done: 0, total: targets.length, label: 'Menyiapkan analisis…' });

    let latestList = data.indicators;
    let totalUpdated = 0;
    let stoppedByUser = false;

    try {
      for (let start = 0; start < targets.length; start += AI_BATCH_SIZE) {
        if (controller.signal.aborted) {
          stoppedByUser = true;
          break;
        }
        const chunk = targets.slice(start, start + AI_BATCH_SIZE);
        const rangeEnd = start + chunk.length;
        setAiProgress({
          done: start,
          total: targets.length,
          label: `Menganalisis indikator ${start + 1}–${rangeEnd} dari ${targets.length}…`,
        });

        const result = await postAiJson<{ analyses?: AiAnalysisItem[] }>(
          '/api/ai/analyze',
          {
            schoolName: truncateText(school.nama, 240) || 'Satuan Pendidikan',
            jenjang: truncateText(school.jenjang, 60) || 'Umum',
            indicators: chunk.map(toAiPayloadIndicator),
          },
          { signal: controller.signal, timeoutMs: 65000 },
        );

        if (result.aborted) {
          stoppedByUser = true;
          break;
        }
        if (!result.ok) {
          setAiError(
            totalUpdated > 0
              ? `${result.error || 'Gagal menjalankan analisis AI.'} (${totalUpdated} indikator sebelumnya sudah tersimpan.)`
              : result.error || 'Gagal menjalankan analisis AI.',
          );
          return;
        }

        const analyses = Array.isArray(result.data?.analyses) ? result.data.analyses : [];
        if (analyses.length === 0) {
          setAiError(
            totalUpdated > 0
              ? `Respons analisis AI kosong pada kelompok ${start + 1}–${rangeEnd}. (${totalUpdated} indikator sebelumnya sudah tersimpan.)`
              : 'Respons analisis AI kosong. Silakan coba kembali.',
          );
          return;
        }

        const merged = mergeAnalyses(latestList, analyses);
        latestList = merged.next;
        totalUpdated += merged.updatedCount;
        onBatchUpdateIndicators(latestList);
        setAiProgress({
          done: rangeEnd,
          total: targets.length,
          label: `Tersimpan ${totalUpdated} dari ${targets.length} indikator…`,
        });
      }

      if (stoppedByUser) {
        if (totalUpdated > 0) {
          setAiSuccess(
            `Proses dihentikan. ${totalUpdated} indikator yang telah selesai tetap tersimpan otomatis.`,
          );
        }
      } else if (totalUpdated > 0) {
        const extraHint =
          filtered.length > AI_MAX_BATCH_INDICATORS
            ? ' Gunakan filter pencarian atau tombol Detail untuk menganalisis indikator lainnya.'
            : '';
        setAiSuccess(
          `Analisis kualitatif AI berhasil memperbarui ${totalUpdated} indikator dan telah disimpan.${extraHint}`,
        );
      } else {
        setAiError('Tidak ada indikator yang diperbarui dari respons AI.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setAiLoading(false);
      setAiProgress(null);
    }
  };

  const handleRunSingleAi = async () => {
    if (!activeInd) return;
    setSingleAiLoading(true);
    setSingleAiError('');
    try {
      const result = await postAiJson<{ analyses?: AiAnalysisItem[] }>(
        '/api/ai/analyze',
        {
          schoolName: truncateText(school.nama, 240) || 'Satuan Pendidikan',
          jenjang: truncateText(school.jenjang, 60) || 'Umum',
          indicators: [toAiPayloadIndicator(activeInd)],
        },
        { timeoutMs: 65000 },
      );
      if (!result.ok) {
        setSingleAiError(result.error || 'Gagal menjalankan analisis AI untuk indikator ini.');
        return;
      }
      const item = Array.isArray(result.data?.analyses) ? result.data.analyses[0] : undefined;
      if (!item) {
        setSingleAiError('Respons analisis AI kosong. Silakan coba kembali.');
        return;
      }
      setActiveInd({
        ...activeInd,
        ...(item.masalahBukti ? { masalahBukti: item.masalahBukti } : {}),
        ...(item.akarMasalahDugaan ? { akarMasalahDugaan: item.akarMasalahDugaan } : {}),
        ...(item.rekomendasiPembenahan ? { rekomendasiPembenahan: item.rekomendasiPembenahan } : {}),
        ...(item.alasanPemilihan ? { alasanPemilihan: item.alasanPemilihan } : {}),
        ...(item.sasaranPerubahan ? { sasaranPerubahan: item.sasaranPerubahan } : {}),
        ...(item.indikatorKeberhasilan ? { indikatorKeberhasilan: item.indikatorKeberhasilan } : {}),
        sumberAnalisis: 'ai',
      });
    } finally {
      setSingleAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Analisis Rapor Pendidikan"
        subtitle="Perhitungan perubahan skor dilakukan secara deterministik. Masalah berbasis bukti dipisahkan dari dugaan akar masalah yang perlu diverifikasi sekolah."
        actions={
          <>
            {aiLoading ? (
              <button
                type="button"
                onClick={handleStopAiAnalysis}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-red-800 bg-red-100 rounded-lg hover:bg-red-200 transition-colors whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-red-700" />
                Hentikan Analisis
              </button>
            ) : (
              <button
                type="button"
                disabled={filtered.length === 0}
                onClick={() => void handleRunAiAnalysis()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#1E103D] bg-[#EAB308] rounded-lg hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                Analisis Kualitatif AI
              </button>
            )}
            <button
              type="button"
              onClick={() => exportAnalisisPdf(school, data)}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Cetak PDF
            </button>
            <button
              type="button"
              onClick={() => exportProcessedRaporExcel(school, data)}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259] whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Download Excel
            </button>
          </>
        }
      />

      {aiProgress && (
        <div className="bg-[#F5F3FF] border border-purple-200 rounded-xl px-4 py-3 space-y-2">
          <div className="flex items-center justify-between gap-3 text-sm text-[#3B1E7A] font-medium">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              {aiProgress.label}
            </span>
            <span className="text-xs font-mono tabular-nums">
              {aiProgress.done}/{aiProgress.total}
            </span>
          </div>
          <div className="w-full h-1.5 bg-purple-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#6D28D9] transition-all duration-300"
              style={{
                width: `${Math.max(6, Math.round((aiProgress.done / Math.max(1, aiProgress.total)) * 100))}%`,
              }}
            />
          </div>
        </div>
      )}

      {aiError && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}
      {aiSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{aiSuccess}</span>
        </div>
      )}

      {/* Search, filter & sort bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Cari kode atau nama indikator"
            placeholder="Cari kode atau nama indikator…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter kategori capaian"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'Semua' | AchievementCategory)}
          >
            <option value="Semua">Semua Kategori</option>
            <option value="Kurang">Kurang</option>
            <option value="Sedang">Sedang</option>
            <option value="Baik">Baik</option>
            <option value="Belum Tersedia">Belum Tersedia</option>
          </select>

          <select
            aria-label="Filter status prioritas"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            value={prioFilter}
            onChange={(e) => setPrioFilter(e.target.value as 'Semua' | 'Prioritas' | 'Non-Prioritas')}
          >
            <option value="Semua">Semua Status Prioritas</option>
            <option value="Prioritas">Prioritas Terpilih</option>
            <option value="Non-Prioritas">Belum Prioritas</option>
          </select>

          <select
            aria-label="Urutkan indikator"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'kode' | 'perubahan_turun' | 'prioritas')
            }
          >
            <option value="prioritas">Urut: Urgensi Tertinggi</option>
            <option value="kode">Urut: Kode Indikator</option>
            <option value="perubahan_turun">Urut: Penurunan Terbesar</option>
          </select>
        </div>
      </div>

      {/* Main 10-column table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-3 text-center w-10">No</th>
                <th className="px-3 py-3">Kode</th>
                <th className="px-3 py-3 min-w-[200px]">Nama Indikator</th>
                <th className="px-3 py-3">Capaian</th>
                <th className="px-3 py-3 text-right">Skor Berjalan</th>
                <th className="px-3 py-3 text-right">Skor Sebelumnya</th>
                <th className="px-3 py-3 text-right">Perubahan</th>
                <th className="px-3 py-3">Status Tren</th>
                <th className="px-3 py-3 text-center">Prioritas</th>
                <th className="px-3 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                    Tidak ada indikator yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((ind, idx) => (
                  <tr key={ind.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-3 py-3 text-center text-xs font-mono text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold text-[#3B1E7A] whitespace-nowrap">
                      {ind.kode}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-[#0F172A]">{ind.nama}</div>
                      <div className="text-xs text-slate-500">{ind.dimensi}</div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <CategoryText kategori={ind.kategori} />
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums">
                      {formatNumberId(ind.skorBerjalan)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums">
                      {formatNumberId(ind.skorSebelumnya)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono font-semibold tabular-nums ${
                        ind.perubahan === null
                          ? 'text-slate-400'
                          : ind.perubahan > 0
                          ? ind.arahPenilaian === 'positif'
                            ? 'text-emerald-700'
                            : 'text-red-700'
                          : ind.perubahan < 0
                          ? ind.arahPenilaian === 'positif'
                            ? 'text-red-700'
                            : 'text-emerald-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {ind.perubahan === null
                        ? '—'
                        : `${ind.perubahan > 0 ? '+' : ''}${formatNumberId(ind.perubahan)}`}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <TrendText status={ind.statusTren} arah={ind.arahPenilaian} />
                    </td>
                    <td className="px-3 py-3 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onTogglePriority(ind.id)}
                        aria-label={`${ind.isPrioritas ? 'Hapus dari' : 'Jadikan'} prioritas ${ind.nama}`}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          ind.isPrioritas
                            ? 'bg-[#FEF3C7] text-amber-900 border border-amber-300'
                            : 'bg-slate-100 text-slate-700 hover:bg-[#EDE9FE] hover:text-[#3B1E7A]'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${ind.isPrioritas ? 'fill-amber-500 text-amber-600' : ''}`} />
                        {ind.isPrioritas ? 'Prioritas' : 'Jadikan Prioritas'}
                      </button>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSingleAiError('');
                          setActiveInd({ ...ind });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#3B1E7A] hover:bg-[#EDE9FE] rounded-lg transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Detail
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail & Edit Modal */}
      <Modal
        open={Boolean(activeInd)}
        title={`Detail & Sunting Analisis: ${activeInd?.kode ?? ''} ${activeInd?.nama ?? ''}`}
        onClose={() => {
          setSingleAiError('');
          setActiveInd(null);
        }}
        maxWidth="max-w-3xl"
      >
        {activeInd && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F8F7FB] border border-slate-200 rounded-lg p-3">
              <div>
                <div className="text-[11px] text-slate-500">Capaian Resmi</div>
                <div className="font-semibold text-[#0F172A]">{activeInd.capaianLabel}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Skor Berjalan</div>
                <div className="font-mono font-bold tabular-nums">{formatNumberId(activeInd.skorBerjalan)}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Skor Sebelumnya</div>
                <div className="font-mono font-bold tabular-nums">{formatNumberId(activeInd.skorSebelumnya)}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Perubahan</div>
                <div className="font-mono font-bold tabular-nums">
                  {activeInd.perubahan === null
                    ? '—'
                    : `${activeInd.perubahan > 0 ? '+' : ''}${formatNumberId(activeInd.perubahan)}`}
                </div>
              </div>
            </div>

            {singleAiError && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-start gap-2 text-xs text-red-800">
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>{singleAiError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 bg-purple-50/70 border border-purple-100 rounded-lg px-3 py-2">
              <span className="text-xs text-slate-600">
                Perbarui rumusan masalah, dugaan akar masalah, dan rekomendasi khusus indikator ini dengan AI.
              </span>
              <button
                type="button"
                disabled={singleAiLoading}
                onClick={() => void handleRunSingleAi()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E103D] bg-[#EAB308] rounded-lg hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap"
              >
                {singleAiLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {singleAiLoading ? 'Menyusun…' : 'Analisis AI Indikator Ini'}
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rumusan Masalah (Didukung Data)
              </label>
              <textarea
                rows={2}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={activeInd.masalahBukti}
                onChange={(e) => setActiveInd({ ...activeInd, masalahBukti: e.target.value, sumberAnalisis: 'manual' })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Akar Masalah (Dugaan yang Membutuhkan Verifikasi Sekolah)
              </label>
              <textarea
                rows={2}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={activeInd.akarMasalahDugaan}
                onChange={(e) => setActiveInd({ ...activeInd, akarMasalahDugaan: e.target.value, sumberAnalisis: 'manual' })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bukti Pendukung
              </label>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={activeInd.buktiPendukung}
                onChange={(e) => setActiveInd({ ...activeInd, buktiPendukung: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rekomendasi Pembenahan
              </label>
              <textarea
                rows={2}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={activeInd.rekomendasiPembenahan}
                onChange={(e) => setActiveInd({ ...activeInd, rekomendasiPembenahan: e.target.value, sumberAnalisis: 'manual' })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sasaran Perubahan
                </label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={activeInd.sasaranPerubahan}
                  onChange={(e) => setActiveInd({ ...activeInd, sasaranPerubahan: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Indikator Keberhasilan
                </label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={activeInd.indikatorKeberhasilan}
                  onChange={(e) => setActiveInd({ ...activeInd, indikatorKeberhasilan: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alasan Pemilihan Rekomendasi
              </label>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={activeInd.alasanPemilihan}
                onChange={(e) => setActiveInd({ ...activeInd, alasanPemilihan: e.target.value })}
              />
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <span className="text-xs text-slate-500">
                Sumber rumusan: {activeInd.sumberAnalisis === 'ai' ? 'Bantuan AI (dapat diedit)' : activeInd.sumberAnalisis === 'manual' ? 'Disunting pengguna' : 'Aturan berbasis data'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveInd(null)}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateIndicator(activeInd);
                    setActiveInd(null);
                  }}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259]"
                >
                  Simpan Perubahan
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
