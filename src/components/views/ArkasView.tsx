import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Calculator,
  Copy,
  Download,
  Edit3,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ArkasItem,
  ArkasReferenceItem,
  FundingSource,
  PeriodData,
  SchoolIdentity,
} from '../../types/pbd';
import {
  buildArkasRecap,
  calculateLineTotal,
  formatRupiah,
  matchArkasReference,
  parseFlexibleNumber,
} from '../../lib/pbdLogic';
import { postAiJson, truncateText } from '../../lib/aiClient';
import { exportArkasExcel } from '../../lib/exportExcel';
import { exportArkasPdf } from '../../lib/exportPdf';
import { ConfirmDialog, EmptyState, Modal, SectionHeader, StatCard } from '../SharedUI';

const FUNDING_SOURCES: FundingSource[] = [
  'BOSP Reguler',
  'BOSP Kinerja',
  'BOSDA',
  'Komite / Partisipasi Masyarakat',
  'Sumber Lainnya',
];

export function ArkasView({
  school,
  data,
  onSaveAllArkas,
  onUpdateArkasRefs,
}: {
  school: SchoolIdentity;
  data: PeriodData;
  onSaveAllArkas: (next: ArkasItem[]) => void;
  onUpdateArkasRefs: (refs: ArkasReferenceItem[]) => void;
}) {
  const [tab, setTab] = useState<'rincian' | 'kegiatan' | 'program' | 'sumber'>('rincian');
  const [sourceFilter, setSourceFilter] = useState<'Semua' | FundingSource>('Semua');
  const [editing, setEditing] = useState<ArkasItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ArkasItem | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [selectedRktForAi, setSelectedRktForAi] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const recap = useMemo(
    () => buildArkasRecap(data.arkas, data.period.paguAnggaran),
    [data.arkas, data.period.paguAnggaran],
  );

  const filteredItems = useMemo(() => {
    if (sourceFilter === 'Semua') return data.arkas;
    return data.arkas.filter((i) => i.sumberDana === sourceFilter);
  }, [data.arkas, sourceFilter]);

  const handleUploadRef = async (file: File) => {
    setErrorMsg('');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
      const refs: ArkasReferenceItem[] = rows
        .map((r, i) => {
          const vals = Object.values(r).map((v) => String(v ?? '').trim());
          return {
            id: `ref-${i}-${Date.now()}`,
            kodeKegiatan: String(r['Kode Kegiatan'] ?? r['kode_kegiatan'] ?? vals[0] ?? '').trim(),
            kodeRekening: String(r['Kode Rekening'] ?? r['kode_rekening'] ?? vals[1] ?? '').trim(),
            namaKegiatan: String(r['Nama Kegiatan'] ?? r['nama_kegiatan'] ?? vals[2] ?? '').trim(),
            uraianStandar: String(r['Uraian'] ?? r['Uraian Belanja'] ?? vals[3] ?? '').trim(),
            satuan: String(r['Satuan'] ?? vals[4] ?? '').trim(),
            hargaStandar: parseFlexibleNumber(r['Harga Satuan'] ?? r['Harga Standar'] ?? vals[5]),
          };
        })
        .filter((x) => x.uraianStandar || x.namaKegiatan);
      onUpdateArkasRefs(refs);
      setFeedback(`Berhasil memuat ${refs.length} item referensi ARKAS dari "${file.name}".`);
    } catch {
      setErrorMsg('Gagal membaca file referensi ARKAS. Pastikan berformat .xlsx/.xls.');
    }
  };

  const handleAiSuggest = async () => {
    const rkt = data.rkt.find((x) => x.id === selectedRktForAi) || data.rkt[0];
    if (!rkt) {
      setErrorMsg('Pilih minimal satu kegiatan RKT terlebih dahulu.');
      return;
    }
    setAiLoading(true);
    setErrorMsg('');
    setFeedback('');
    try {
      const result = await postAiJson<{ suggestions?: Record<string, string>[] }>(
        '/api/ai/suggest-arkas',
        {
          schoolName: truncateText(school.nama, 240) || 'Satuan Pendidikan',
          program: truncateText(rkt.kegiatanPembenahan, 400) || rkt.kegiatanPembenahan,
          kegiatan: truncateText(rkt.kegiatanPembenahan, 400) || rkt.kegiatanPembenahan,
          sasaran: truncateText(rkt.sasaran, 300),
        },
        { timeoutMs: 65000 },
      );
      if (!result.ok) {
        setErrorMsg(result.error || 'Gagal meminta usulan belanja AI.');
        return;
      }
      const suggestions = Array.isArray(result.data?.suggestions) ? result.data.suggestions : [];
      const newItems: ArkasItem[] = suggestions.map((s: Record<string, string>, idx: number) => ({
        id: `arkas-ai-${Date.now()}-${idx}`,
        rktId: rkt.id,
        program: rkt.kegiatanPembenahan,
        kegiatan: rkt.kegiatanPembenahan,
        subkegiatan: s.subkegiatan || '',
        kodeReferensi: '',
        komponen: s.komponen || '',
        uraianBelanja: `${s.uraianBelanja} (sementara)`,
        spesifikasi: s.spesifikasi || '',
        volume: 1,
        satuan: s.satuan || 'Paket',
        hargaSatuan: 0, // Never fabricate official unit prices
        jumlah: 0,
        sumberDana: 'BOSP Reguler',
        waktuPelaksanaan: rkt.waktuPelaksanaan,
        keterangan: s.keterangan || 'Uraian sementara — wajib verifikasi kode rekening & harga resmi.',
        isVerifiedRef: false,
      }));
      onSaveAllArkas([...data.arkas, ...newItems]);
      setFeedback(
        `Menambahkan ${newItems.length} usulan uraian belanja sementara. Harap lengkapi harga satuan sesuai SSH/SBM/SIPLah resmi.`,
      );
      setAiModalOpen(false);
    } finally {
      setAiLoading(false);
    }
  };

  const openNew = () => {
    const defaultRkt = data.rkt[0];
    setEditing({
      id: `arkas-${Date.now()}`,
      rktId: defaultRkt?.id ?? null,
      program: defaultRkt?.kegiatanPembenahan ?? '',
      kegiatan: defaultRkt?.kegiatanPembenahan ?? '',
      subkegiatan: '',
      kodeReferensi: '',
      komponen: '',
      uraianBelanja: '',
      spesifikasi: '',
      volume: 1,
      satuan: 'Paket',
      hargaSatuan: 0,
      jumlah: 0,
      sumberDana: 'BOSP Reguler',
      waktuPelaksanaan: `${data.period.tahunAnggaran}`,
      keterangan: 'Perlu verifikasi kode rekening dan standar harga ARKAS.',
      isVerifiedRef: false,
    });
  };

  const saveEditing = () => {
    if (!editing || !editing.uraianBelanja.trim()) return;
    const matched = matchArkasReference(editing.uraianBelanja, data.arkasRefs);
    const finalized: ArkasItem = {
      ...editing,
      jumlah: calculateLineTotal(editing.volume, editing.hargaSatuan),
      kodeReferensi: editing.kodeReferensi || matched?.kodeRekening || '',
      isVerifiedRef: Boolean(matched) || editing.isVerifiedRef,
    };
    const exists = data.arkas.some((a) => a.id === finalized.id);
    onSaveAllArkas(
      exists ? data.arkas.map((a) => (a.id === finalized.id ? finalized : a)) : [...data.arkas, finalized],
    );
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Lembar Kerja ARKAS"
        subtitle="Rantai keterlacakan: Prioritas Pembenahan → Kegiatan RKT → Komponen Pembiayaan → Rincian Belanja → Lembar Kerja ARKAS."
        actions={
          <>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80 cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              Referensi ARKAS ({data.arkasRefs.length})
              <input
                type="file"
                accept=".xlsx,.xls"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadRef(file);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setSelectedRktForAi(data.rkt[0]?.id ?? '');
                setAiModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1E103D] bg-[#EAB308] rounded-lg hover:bg-amber-400 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Usulan AI (Sementara)
            </button>
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Belanja
            </button>
            <button
              type="button"
              onClick={() => exportArkasExcel(school, data)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => exportArkasPdf(school, data)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              PDF
            </button>
          </>
        }
      />

      {/* Verification notice banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950">
        <AlertTriangle className="w-4 h-4 mt-0.5 text-amber-700 shrink-0" />
        <p className="leading-relaxed">
          <strong>Catatan Verifikasi ARKAS:</strong> File Excel hasil aplikasi ini adalah lembar kerja
          perencanaan internal dan <strong>bukan file impor resmi ARKAS</strong> sebelum kode
          kegiatan, kode rekening, nomenklatur, serta harga satuan diverifikasi terhadap master
          referensi resmi ARKAS dan SSH/SBM daerah.
        </p>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="bg-[#EDE9FE] border border-purple-200 rounded-xl px-4 py-3 text-sm text-[#281259]">
          {feedback}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Pagu Anggaran Tahunan"
          value={formatRupiah(data.period.paguAnggaran)}
          tone="neutral"
        />
        <StatCard
          label="Total Rincian Belanja"
          value={formatRupiah(recap.totalAnggaran)}
          hint={`${data.arkas.length} item rincian belanja`}
          tone="purple"
        />
        <StatCard
          label="Sisa Pagu Anggaran"
          value={formatRupiah(recap.sisaPagu)}
          tone={recap.sisaPagu < 0 ? 'red' : 'green'}
        />
        <StatCard
          label="Persentase Pemanfaatan"
          value={`${recap.persenSerapan}%`}
          tone={recap.persenSerapan > 100 ? 'red' : 'gold'}
        />
      </div>

      {/* Tabs + Source filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { id: 'rincian', label: 'Rincian Belanja' },
              { id: 'kegiatan', label: 'Rekap Kegiatan' },
              { id: 'program', label: 'Rekap Program' },
              { id: 'sumber', label: 'Rekap Sumber Dana' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === t.id ? 'bg-white text-[#3B1E7A] shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'rincian' && (
          <select
            aria-label="Filter sumber dana"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'Semua' | FundingSource)}
          >
            <option value="Semua">Semua Sumber Dana</option>
            {FUNDING_SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </div>

      {data.arkas.length === 0 ? (
        <EmptyState
          icon={<Calculator className="w-6 h-6" />}
          title="Belum Ada Rincian Belanja ARKAS"
          description="Tambahkan komponen pembiayaan dan rincian belanja untuk menghubungkan kegiatan RKT dengan perencanaan anggaran."
          actionLabel="Tambah Rincian Pertama"
          onAction={openNew}
        />
      ) : tab === 'rincian' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-2.5 py-3 text-center w-10">No</th>
                  <th className="px-2.5 py-3 min-w-[155px]">Kegiatan &amp; Program</th>
                  <th className="px-2.5 py-3 min-w-[130px]">Subkegiatan / Komponen</th>
                  <th className="px-2.5 py-3 min-w-[190px]">Uraian Belanja &amp; Spesifikasi</th>
                  <th className="px-2.5 py-3 text-right whitespace-nowrap">Vol / Satuan</th>
                  <th className="px-2.5 py-3 text-right whitespace-nowrap">Harga Satuan</th>
                  <th className="px-2.5 py-3 text-right whitespace-nowrap">Jumlah</th>
                  <th className="px-2.5 py-3 whitespace-nowrap">Sumber Dana / Waktu</th>
                  <th className="px-2.5 py-3 text-right whitespace-nowrap w-20">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((a, idx) => (
                  <tr key={a.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-2.5 py-3 text-center font-mono text-slate-500">{idx + 1}</td>
                    <td className="px-2.5 py-3">
                      <div className="font-semibold text-[#0F172A] leading-snug">{a.kegiatan}</div>
                      {a.program && a.program !== a.kegiatan && (
                        <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          {a.program}
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-3">
                      <div className="text-slate-700 leading-snug">{a.subkegiatan || '—'}</div>
                      {a.komponen && (
                        <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          {a.komponen}
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-3">
                      <div className="font-semibold text-[#3B1E7A] leading-snug">
                        {a.uraianBelanja}
                      </div>
                      {a.kodeReferensi && (
                        <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                          Ref: {a.kodeReferensi}
                        </div>
                      )}
                      {a.spesifikasi && (
                        <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                          {a.spesifikasi}
                        </div>
                      )}
                      {a.keterangan && (
                        <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                          {a.keterangan}
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-3 text-right whitespace-nowrap">
                      <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                        {a.volume}
                      </span>{' '}
                      <span className="text-slate-600">{a.satuan}</span>
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {formatRupiah(a.hargaSatuan)}
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                      {formatRupiah(calculateLineTotal(a.volume, a.hargaSatuan))}
                    </td>
                    <td className="px-2.5 py-3 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{a.sumberDana}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{a.waktuPelaksanaan}</div>
                    </td>
                    <td className="px-2.5 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveAllArkas([
                            ...data.arkas,
                            { ...a, id: `arkas-copy-${Date.now()}`, uraianBelanja: `${a.uraianBelanja} (Salinan)` },
                          ])
                        }
                        aria-label={`Duplikasi ${a.uraianBelanja}`}
                        className="p-1 text-slate-500 hover:text-[#3B1E7A]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing({ ...a })}
                        aria-label={`Edit ${a.uraianBelanja}`}
                        className="p-1 text-slate-600 hover:text-[#3B1E7A]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(a)}
                        aria-label={`Hapus ${a.uraianBelanja}`}
                        className="p-1 text-slate-500 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-xs">
                <tr>
                  <td colSpan={6} className="px-3 py-3 text-right text-slate-700">
                    TOTAL ANGGARAN ({sourceFilter})
                  </td>
                  <td className="px-2.5 py-3 text-right font-mono text-[#3B1E7A] tabular-nums whitespace-nowrap">
                    {formatRupiah(
                      filteredItems.reduce(
                        (acc, i) => acc + calculateLineTotal(i.volume, i.hargaSatuan),
                        0,
                      ),
                    )}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-[#0F172A] mb-3">
              {tab === 'kegiatan'
                ? 'Rekapitulasi per Kegiatan'
                : tab === 'program'
                ? 'Rekapitulasi per Program'
                : 'Rekapitulasi per Sumber Dana'}
            </h3>
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 pr-3">Nama</th>
                  <th className="py-2 pr-3 text-right">Item</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(tab === 'kegiatan'
                  ? recap.byKegiatan.map((x) => ({ name: x.kegiatan, count: x.count, total: x.total }))
                  : tab === 'program'
                  ? recap.byProgram.map((x) => ({ name: x.program, count: x.count, total: x.total }))
                  : recap.bySumberDana.map((x) => ({ name: x.sumberDana, count: x.count, total: x.total }))
                ).map((row) => (
                  <tr key={row.name}>
                    <td className="py-2.5 pr-3 font-medium text-[#0F172A]">{row.name}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{row.count}</td>
                    <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                      {formatRupiah(row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-[#0F172A] mb-3">Grafik Distribusi</h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={(tab === 'kegiatan'
                    ? recap.byKegiatan.map((x) => ({ name: x.kegiatan.slice(0, 18), total: x.total }))
                    : tab === 'program'
                    ? recap.byProgram.map((x) => ({ name: x.program.slice(0, 18), total: x.total }))
                    : recap.bySumberDana.map((x) => ({ name: x.sumberDana.slice(0, 18), total: x.total }))
                  )}
                  margin={{ top: 8, right: 8, left: 0, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} angle={-15} textAnchor="end" />
                  <YAxis tickFormatter={(v) => `${Math.round(Number(v) / 1000000)}jt`} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: unknown) => [formatRupiah(Number(val)), 'Anggaran']} />
                  <Bar dataKey="total" fill="#3B1E7A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah/Edit Belanja */}
      <Modal
        open={Boolean(editing)}
        title="Form Rincian Belanja Lembar Kerja ARKAS"
        onClose={() => setEditing(null)}
        maxWidth="max-w-3xl"
      >
        {editing && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tautan Kegiatan RKT
                </label>
                <select
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  value={editing.rktId || ''}
                  onChange={(e) => {
                    const rkt = data.rkt.find((x) => x.id === e.target.value);
                    setEditing({
                      ...editing,
                      rktId: e.target.value || null,
                      program: rkt ? rkt.kegiatanPembenahan : editing.program,
                      kegiatan: rkt ? rkt.kegiatanPembenahan : editing.kegiatan,
                    });
                  }}
                >
                  <option value="">— Tanpa tautan RKT —</option>
                  {data.rkt.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.kegiatanPembenahan}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Sumber Dana</label>
                <select
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  value={editing.sumberDana}
                  onChange={(e) =>
                    setEditing({ ...editing, sumberDana: e.target.value as FundingSource })
                  }
                >
                  {FUNDING_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Program</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.program}
                  onChange={(e) => setEditing({ ...editing, program: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kegiatan</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.kegiatan}
                  onChange={(e) => setEditing({ ...editing, kegiatan: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subkegiatan</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.subkegiatan}
                  onChange={(e) => setEditing({ ...editing, subkegiatan: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Komponen</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.komponen}
                  onChange={(e) => setEditing({ ...editing, komponen: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Uraian Belanja *
              </label>
              <input
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={editing.uraianBelanja}
                onChange={(e) => setEditing({ ...editing, uraianBelanja: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Spesifikasi</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.spesifikasi}
                  onChange={(e) => setEditing({ ...editing, spesifikasi: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kode Referensi ARKAS (Bila Ada)
                </label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  placeholder="Kosongkan jika belum diverifikasi"
                  value={editing.kodeReferensi}
                  onChange={(e) => setEditing({ ...editing, kodeReferensi: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Volume</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  value={editing.volume}
                  onChange={(e) => setEditing({ ...editing, volume: Math.max(0, Number(e.target.value)) })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Satuan</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.satuan}
                  onChange={(e) => setEditing({ ...editing, satuan: e.target.value })}
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Harga Satuan (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  value={editing.hargaSatuan}
                  onChange={(e) =>
                    setEditing({ ...editing, hargaSatuan: Math.max(0, Number(e.target.value)) })
                  }
                />
              </div>
            </div>
            <div className="bg-[#EDE9FE] rounded-lg px-4 py-2.5 flex items-center justify-between text-sm">
              <span className="font-semibold text-[#281259]">Jumlah Otomatis (Volume × Harga Satuan)</span>
              <span className="font-mono font-bold text-[#3B1E7A] tabular-nums">
                {formatRupiah(calculateLineTotal(editing.volume, editing.hargaSatuan))}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Waktu Pelaksanaan</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.waktuPelaksanaan}
                  onChange={(e) => setEditing({ ...editing, waktuPelaksanaan: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.keterangan}
                  onChange={(e) => setEditing({ ...editing, keterangan: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={saveEditing}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259]"
              >
                Simpan Rincian
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* AI Suggestion Modal */}
      <Modal
        open={aiModalOpen}
        title="Usulan Uraian Belanja Sementara (Bantuan AI)"
        onClose={() => setAiModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 text-sm">
          <p className="text-slate-600 text-xs leading-relaxed">
            AI akan mengusulkan daftar komponen & uraian belanja sementara tanpa mengarang kode
            rekening ARKAS atau standar harga satuan. Anda wajib mengisi harga resmi sesuai SSH/SBM
            daerah.
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Pilih Kegiatan RKT
            </label>
            <select
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              value={selectedRktForAi}
              onChange={(e) => setSelectedRktForAi(e.target.value)}
            >
              {data.rkt.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.kegiatanPembenahan}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAiModalOpen(false)}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={aiLoading || data.rkt.length === 0}
              onClick={() => void handleAiSuggest()}
              className="px-4 py-2 text-sm font-semibold text-[#1E103D] bg-[#EAB308] rounded-lg hover:bg-amber-400 disabled:opacity-50"
            >
              {aiLoading ? 'Menyusun…' : 'Buat Usulan Sementara'}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Rincian Belanja"
        message={`Hapus rincian belanja "${deleteTarget?.uraianBelanja ?? ''}" dari Lembar Kerja ARKAS?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onSaveAllArkas(data.arkas.filter((a) => a.id !== deleteTarget.id));
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
