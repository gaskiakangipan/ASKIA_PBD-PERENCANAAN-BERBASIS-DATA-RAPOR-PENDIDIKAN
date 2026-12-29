import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Columns3,
  Download,
  Eye,
  FileSpreadsheet,
  Play,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type {
  ColumnMapping,
  NavSection,
  PeriodData,
  RaporIndicator,
  UploadRecord,
} from '../../types/pbd';
import {
  detectColumnMapping,
  formatFileSize,
  formatNumberId,
  parseAndValidateRows,
  pickPreferredSheet,
} from '../../lib/pbdLogic';
import {
  deleteOriginalWorkbook,
  loadOriginalWorkbook,
  saveOriginalWorkbook,
} from '../../lib/excelStore';
import { downloadRaporTemplate } from '../../lib/exportExcel';
import { saveAs } from 'file-saver';
import { ConfirmDialog, Modal, SectionHeader } from '../SharedUI';

export function RaporUploadView({
  data,
  allPeriods,
  onApplyParsedIndicators,
  onDeleteUpload,
  onOpenMapping,
  onNavigate,
}: {
  data: PeriodData;
  allPeriods: PeriodData[];
  onApplyParsedIndicators: (indicators: RaporIndicator[], uploadRecord: UploadRecord) => void;
  onDeleteUpload: (uploadId: string) => void;
  onOpenMapping: (uploadId: string) => void;
  onNavigate: (sec: NavSection) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [pendingFile, setPendingFile] = useState<{
    id: string;
    name: string;
    size: number;
    buffer: ArrayBuffer;
  } | null>(null);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [sheetRows, setSheetRows] = useState<unknown[][]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [previewUpload, setPreviewUpload] = useState<UploadRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UploadRecord | null>(null);
  const [comparePeriodId, setComparePeriodId] = useState<string>('');

  const handleLoadFile = async (file: File) => {
    setErrorMsg('');
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      setErrorMsg('Format file tidak didukung. Gunakan file Excel berekstensi .xlsx atau .xls.');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      if (!wb.SheetNames.length) {
        setErrorMsg('File Excel tidak memiliki worksheet yang dapat dibaca.');
        return;
      }
      const uploadId = `upload-${Date.now()}`;
      await saveOriginalWorkbook(uploadId, file.name, buffer, file.type);

      setWorkbook(wb);
      setPendingFile({ id: uploadId, name: file.name, size: file.size, buffer });

      // Pick best sheet containing indicator keywords while avoiding guide/template sheets
      const preferred = pickPreferredSheet(wb.SheetNames);
      loadSheet(wb, preferred);
    } catch (err) {
      setErrorMsg(
        `Gagal membaca file Excel: ${err instanceof Error ? err.message : 'Struktur file tidak valid.'}`,
      );
    }
  };

  const loadSheet = (wb: XLSX.WorkBook, sheetName: string) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    const detected = detectColumnMapping(sheetName, rows);
    setSelectedSheet(sheetName);
    setSheetRows(rows);
    setHeaders(detected.headers);
    setMapping(detected.mapping);
  };

  const validation = useMemo(() => {
    if (!mapping || sheetRows.length === 0) return null;
    return parseAndValidateRows(sheetRows, headers, mapping);
  }, [mapping, sheetRows, headers]);

  const handleCommitAnalysis = () => {
    if (!pendingFile || !workbook || !validation) return;
    const status: UploadRecord['status'] =
      validation.validCount === 0
        ? 'Gagal'
        : validation.errorCount > 0
        ? 'Perlu Pemetaan'
        : 'Valid';

    const record: UploadRecord = {
      id: pendingFile.id,
      fileName: pendingFile.name,
      fileSize: pendingFile.size,
      uploadedAt: new Date().toISOString(),
      sheetNames: workbook.SheetNames,
      rowCount: Math.max(0, sheetRows.length - (mapping?.headerRow ?? 0) - 1),
      validCount: validation.validCount,
      warningCount: validation.warningCount,
      errorCount: validation.errorCount,
      status,
      jenis: 'rapor',
      issues: validation.issues,
      mapping: mapping ?? undefined,
    };

    onApplyParsedIndicators(validation.indicators, record);
    setWorkbook(null);
    setPendingFile(null);
    setMapping(null);
    setSheetRows([]);
    if (status === 'Perlu Pemetaan') {
      onOpenMapping(record.id);
    } else {
      onNavigate('analisis');
    }
  };

  const handleDownloadOriginal = async (rec: UploadRecord) => {
    const stored = await loadOriginalWorkbook(rec.id);
    if (!stored) {
      setErrorMsg(
        'Salinan biner file asli tidak tersedia di penyimpanan lokal browser (misalnya untuk data contoh). Unggah file baru untuk menyimpan arsip unduhan asli.',
      );
      return;
    }
    const blob = new Blob([stored.data], { type: stored.mimeType });
    saveAs(blob, stored.fileName);
  };

  const otherPeriods = allPeriods.filter((p) => p.period.id !== data.period.id);
  const compareTarget = otherPeriods.find((p) => p.period.id === comparePeriodId);

  const mapFieldOptions: { key: keyof Omit<ColumnMapping, 'sheetName' | 'headerRow'>; label: string; required?: boolean }[] = [
    { key: 'kode', label: 'Kode Indikator' },
    { key: 'nama', label: 'Nama Indikator', required: true },
    { key: 'dimensi', label: 'Dimensi / Standar' },
    { key: 'capaianLabel', label: 'Label Capaian Resmi' },
    { key: 'skorBerjalan', label: 'Skor Tahun Berjalan' },
    { key: 'skorSebelumnya', label: 'Skor Tahun Sebelumnya' },
    { key: 'deskripsi', label: 'Deskripsi Indikator' },
    { key: 'rekomendasiSumber', label: 'Rekomendasi Bawaan' },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Rapor Pendidikan (Unggah & Validasi)"
        subtitle="Unggah file Excel Rapor Pendidikan (.xlsx atau .xls). Sistem mendeteksi struktur worksheet secara fleksibel tanpa mengubah file asli."
        actions={
          <button
            type="button"
            onClick={downloadRaporTemplate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Unduh Contoh Template
          </button>
        }
      />

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* A & B. Drag-and-drop Upload Area */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleLoadFile(file);
            }}
            className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
              dragging ? 'border-[#6D28D9] bg-[#EDE9FE]/60' : 'border-slate-300 bg-[#F8F7FB]'
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-[#EDE9FE] text-[#3B1E7A] flex items-center justify-center mx-auto mb-3">
              <UploadCloud className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Tarik & lepas file Rapor Pendidikan Excel di sini
            </h3>
            <p className="text-xs text-slate-600 mt-1 mb-4">
              Mendukung format <span className="font-mono">.xlsx</span> dan{' '}
              <span className="font-mono">.xls</span> dengan banyak worksheet. File asli tetap utuh.
            </p>
            <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#3B1E7A] text-white text-sm font-semibold rounded-lg hover:bg-[#281259] cursor-pointer transition-colors">
              <FileSpreadsheet className="w-4 h-4" />
              Pilih File Excel
              <input
                type="file"
                accept=".xlsx,.xls"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleLoadFile(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#0F172A]">Panduan Unggah Rapor Pendidikan</h3>
          <ol className="text-xs text-slate-600 space-y-2 list-decimal list-inside leading-relaxed">
            <li>Unduh file Rapor Pendidikan resmi sekolah Anda dalam format Excel (.xlsx/.xls).</li>
            <li>Unggah file tanpa perlu menghapus judul atas atau mengubah nama sheet.</li>
            <li>Periksa hasil pemetaan kolom otomatis (dapat disesuaikan kapan saja melalui menu <strong>Pemetaan Rapor</strong>).</li>
            <li>Tekan <strong>Analisis Rapor Pendidikan</strong> untuk menghitung capaian dan tren.</li>
          </ol>
          <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            Catatan: Sistem membaca kategori capaian sesuai teks resmi dalam file dan tidak
            mengarang ambang batas sendiri.
          </p>
        </div>
      </div>

      {/* C & D. Flexible Worksheet & Column Mapping Panel */}
      {workbook && pendingFile && mapping && validation && (
        <div className="bg-white border border-[#6D28D9]/40 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">
                Pemeriksaan Struktur & Pemetaan Kolom
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {pendingFile.name} · {formatFileSize(pendingFile.size)} ·{' '}
                {workbook.SheetNames.length} worksheet terdeteksi
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setWorkbook(null);
                  setPendingFile(null);
                  setMapping(null);
                }}
                className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={validation.validCount === 0}
                onClick={handleCommitAnalysis}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#3B1E7A] text-white text-sm font-semibold rounded-lg hover:bg-[#281259] disabled:opacity-50 whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                Analisis Rapor Pendidikan ({validation.validCount} Indikator)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="map-sheet" className="block text-xs font-semibold text-slate-700 mb-1">
                Pilih Worksheet
              </label>
              <select
                id="map-sheet"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                value={selectedSheet}
                onChange={(e) => loadSheet(workbook, e.target.value)}
              >
                {workbook.SheetNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="map-header" className="block text-xs font-semibold text-slate-700 mb-1">
                Baris Header (Mulai dari 1)
              </label>
              <input
                id="map-header"
                type="number"
                min={1}
                max={Math.max(1, sheetRows.length)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                value={mapping.headerRow + 1}
                onChange={(e) => {
                  const nextIdx = Math.max(0, Number(e.target.value) - 1);
                  const rawHeaders = (sheetRows[nextIdx] || []).map((c, idx) => {
                    const s = String(c ?? '').trim();
                    return s || `Kolom ${idx + 1}`;
                  });
                  setHeaders(rawHeaders);
                  setMapping({ ...mapping, headerRow: nextIdx });
                }}
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-end gap-4 text-xs pb-2">
              <span className="text-emerald-700 font-semibold">
                Valid: {validation.validCount} baris
              </span>
              <span className="text-amber-700 font-semibold">
                Peringatan: {validation.warningCount}
              </span>
              <span className="text-red-700 font-semibold">Kesalahan: {validation.errorCount}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {mapFieldOptions.map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {field.label} {field.required ? '*' : ''}
                </label>
                <select
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  value={mapping[field.key]}
                  onChange={(e) => setMapping({ ...mapping, [field.key]: e.target.value })}
                >
                  <option value="">— Tidak dipetakan —</option>
                  {headers.map((h, i) => (
                    <option key={`${h}-${i}`} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {validation.issues.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 max-h-36 overflow-y-auto">
              <div className="text-xs font-bold text-amber-900 mb-1">Catatan Validasi:</div>
              <ul className="text-xs text-amber-800 space-y-0.5 list-disc list-inside">
                {validation.issues.map((iss, idx) => (
                  <li key={idx}>{iss}</li>
                ))}
              </ul>
            </div>
          )}

          {validation.indicators.length > 0 && (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Kode</th>
                    <th className="px-3 py-2">Nama Indikator</th>
                    <th className="px-3 py-2">Capaian</th>
                    <th className="px-3 py-2 text-right">Skor Berjalan</th>
                    <th className="px-3 py-2 text-right">Skor Sebelumnya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {validation.indicators.slice(0, 6).map((ind) => (
                    <tr key={ind.id}>
                      <td className="px-3 py-2 font-mono">{ind.kode}</td>
                      <td className="px-3 py-2 font-medium text-[#0F172A]">{ind.nama}</td>
                      <td className="px-3 py-2">{ind.capaianLabel}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatNumberId(ind.skorBerjalan)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatNumberId(ind.skorSebelumnya)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {validation.indicators.length > 6 && (
                <div className="px-3 py-1.5 bg-slate-50 text-[11px] text-slate-500">
                  Menampilkan 6 dari {validation.indicators.length} indikator terdeteksi.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Actionable alert when an uploaded file still needs mapping */}
      {data.uploads.some((u) => u.jenis === 'rapor' && (u.status === 'Perlu Pemetaan' || u.status === 'Gagal')) && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            <p className="leading-relaxed">
              Terdapat file unggahan dengan status <strong>Perlu Pemetaan</strong>. Buka menu{' '}
              <strong>Pemetaan Rapor Pendidikan</strong> untuk memeriksa kolom skor dan baris header sehingga status berubah menjadi Valid.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const first = data.uploads.find(
                (u) => u.jenis === 'rapor' && (u.status === 'Perlu Pemetaan' || u.status === 'Gagal'),
              );
              if (first) onOpenMapping(first.id);
              else onNavigate('pemetaan');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#3B1E7A] text-white text-xs font-semibold rounded-lg hover:bg-[#281259] whitespace-nowrap self-start sm:self-center shrink-0"
          >
            <Columns3 className="w-3.5 h-3.5" />
            Buka Pemetaan Rapor
          </button>
        </div>
      )}

      {/* Riwayat Unggahan */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-bold text-[#0F172A]">Riwayat Unggahan File</h3>
          {data.uploads.some((u) => u.jenis === 'rapor') && (
            <button
              type="button"
              onClick={() => onNavigate('pemetaan')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D28D9] hover:text-[#3B1E7A] underline"
            >
              <Columns3 className="w-3.5 h-3.5" />
              Kelola Pemetaan Kolom
            </button>
          )}
        </div>
        {data.uploads.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada file Rapor Pendidikan yang diunggah.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 pr-4">Nama File</th>
                  <th className="py-2.5 pr-4">Ukuran</th>
                  <th className="py-2.5 pr-4">Tanggal Unggah</th>
                  <th className="py-2.5 pr-4 text-right">Indikator Valid</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.uploads.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-medium text-[#0F172A]">{rec.fileName}</td>
                    <td className="py-3 pr-4 text-xs font-mono text-slate-600 tabular-nums">
                      {formatFileSize(rec.fileSize)}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 whitespace-nowrap">
                      {new Date(rec.uploadedAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-xs">
                      {rec.validCount}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenMapping(rec.id)}
                        title="Klik untuk membuka Pemetaan Rapor Pendidikan"
                        className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline ${
                          rec.status === 'Valid'
                            ? 'text-emerald-700'
                            : rec.status === 'Perlu Pemetaan'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {rec.status === 'Valid' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : rec.status === 'Perlu Pemetaan' ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5" />
                        )}
                        {rec.status}
                      </button>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenMapping(rec.id)}
                          aria-label={`Sesuaikan pemetaan ${rec.fileName}`}
                          title="Sesuaikan pemetaan kolom"
                          className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-lg transition-colors ${
                            rec.status === 'Perlu Pemetaan' || rec.status === 'Gagal'
                              ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                              : 'text-[#3B1E7A] hover:bg-[#EDE9FE]'
                          }`}
                        >
                          <Columns3 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Pemetaan</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewUpload(rec)}
                          aria-label={`Lihat rincian ${rec.fileName}`}
                          title="Lihat rincian validasi"
                          className="p-1.5 text-slate-600 hover:text-[#3B1E7A] hover:bg-slate-100 rounded-lg"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadOriginal(rec)}
                          aria-label={`Unduh file asli ${rec.fileName}`}
                          title="Unduh file asli"
                          className="p-1.5 text-slate-600 hover:text-[#3B1E7A] hover:bg-slate-100 rounded-lg"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          aria-label={`Hapus riwayat ${rec.fileName}`}
                          title="Hapus riwayat"
                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Perbandingan Antarperiode */}
      {otherPeriods.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">Perbandingan Rapor Antarperiode</h3>
              <p className="text-xs text-slate-500">
                Bandingkan indikator periode aktif dengan periode tersimpan lainnya.
              </p>
            </div>
            <select
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
              value={comparePeriodId}
              onChange={(e) => setComparePeriodId(e.target.value)}
            >
              <option value="">Pilih periode pembanding…</option>
              {otherPeriods.map((p) => (
                <option key={p.period.id} value={p.period.id}>
                  {p.period.label}
                </option>
              ))}
            </select>
          </div>
          {compareTarget && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Kode</th>
                    <th className="px-3 py-2">Indikator</th>
                    <th className="px-3 py-2 text-right">{compareTarget.period.tahunAnggaran}</th>
                    <th className="px-3 py-2 text-right">{data.period.tahunAnggaran}</th>
                    <th className="px-3 py-2 text-right">Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.indicators.map((ind) => {
                    const prev = compareTarget.indicators.find((x) => x.kode === ind.kode);
                    const diff =
                      ind.skorBerjalan !== null && prev?.skorBerjalan !== null && prev?.skorBerjalan !== undefined
                        ? ind.skorBerjalan - prev.skorBerjalan
                        : null;
                    return (
                      <tr key={ind.id}>
                        <td className="px-3 py-2 font-mono">{ind.kode}</td>
                        <td className="px-3 py-2 font-medium">{ind.nama}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {formatNumberId(prev?.skorBerjalan)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {formatNumberId(ind.skorBerjalan)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-semibold tabular-nums ${
                            diff === null
                              ? 'text-slate-400'
                              : diff >= 0
                              ? 'text-emerald-700'
                              : 'text-red-700'
                          }`}
                        >
                          {diff === null ? '—' : `${diff > 0 ? '+' : ''}${diff.toFixed(2)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        open={Boolean(previewUpload)}
        title={`Rincian File: ${previewUpload?.fileName ?? ''}`}
        onClose={() => setPreviewUpload(null)}
      >
        {previewUpload && (
          <div className="space-y-3 text-sm">
            <p className="text-slate-600">
              Worksheet: <span className="font-semibold text-[#0F172A]">{previewUpload.sheetNames.join(', ')}</span>
            </p>
            <p className="text-slate-600">
              Baris tervalidasi: <span className="font-mono font-semibold">{previewUpload.validCount}</span> · Peringatan:{' '}
              <span className="font-mono font-semibold">{previewUpload.warningCount}</span> · Kesalahan:{' '}
              <span className="font-mono font-semibold">{previewUpload.errorCount}</span>
            </p>
            {previewUpload.issues.length > 0 ? (
              <ul className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-1 list-disc list-inside">
                {previewUpload.issues.map((iss, idx) => (
                  <li key={idx}>{iss}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                Tidak ada kesalahan struktur yang ditemukan pada file ini.
              </p>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Riwayat Unggahan"
        message={`Apakah Anda yakin ingin menghapus catatan file "${deleteTarget?.fileName ?? ''}" dari riwayat unggahan?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteOriginalWorkbook(deleteTarget.id);
            onDeleteUpload(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
