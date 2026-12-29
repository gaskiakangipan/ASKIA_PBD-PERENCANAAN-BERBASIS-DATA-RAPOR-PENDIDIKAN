import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Columns3,
  FileSpreadsheet,
  Play,
  RotateCcw,
  Table2,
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
  preservePriorityFlags,
} from '../../lib/pbdLogic';
import { loadOriginalWorkbook, saveOriginalWorkbook } from '../../lib/excelStore';
import { EmptyState, SectionHeader, StatCard } from '../SharedUI';

const MAP_FIELDS: {
  key: keyof Omit<ColumnMapping, 'sheetName' | 'headerRow'>;
  label: string;
  hint: string;
  required?: boolean;
}[] = [
  { key: 'kode', label: 'Kode Indikator', hint: 'Contoh: A.1, A.2, D.4' },
  { key: 'nama', label: 'Nama Indikator', hint: 'Wajib dipetakan agar baris terbaca', required: true },
  { key: 'dimensi', label: 'Dimensi / Standar', hint: 'Output, Proses, atau Input' },
  { key: 'capaianLabel', label: 'Label Capaian Resmi', hint: 'Baik, Sedang, Kurang dari file' },
  { key: 'skorBerjalan', label: 'Skor Tahun Berjalan', hint: 'Angka skor tahun terbaru' },
  { key: 'skorSebelumnya', label: 'Skor Tahun Sebelumnya', hint: 'Angka skor tahun lalu (opsional)' },
  { key: 'deskripsi', label: 'Deskripsi / Definisi Capaian', hint: 'Uraian makna indikator' },
  { key: 'rekomendasiSumber', label: 'Rekomendasi / Inspirasi Benahi', hint: 'Rekomendasi bawaan file' },
];

export function RaporMappingView({
  data,
  selectedUploadId,
  onSelectUploadId,
  onApplyRemappedUpload,
  onNavigate,
}: {
  data: PeriodData;
  selectedUploadId: string;
  onSelectUploadId: (id: string) => void;
  onApplyRemappedUpload: (record: UploadRecord, indicators: RaporIndicator[]) => void;
  onNavigate: (sec: NavSection) => void;
}) {
  const raporUploads = useMemo(
    () => data.uploads.filter((u) => u.jenis === 'rapor'),
    [data.uploads],
  );

  const activeUpload = useMemo(() => {
    if (selectedUploadId) {
      const found = raporUploads.find((u) => u.id === selectedUploadId);
      if (found) return found;
    }
    const needsMapping = raporUploads.find((u) => u.status === 'Perlu Pemetaan' || u.status === 'Gagal');
    return needsMapping || raporUploads[0] || null;
  }, [raporUploads, selectedUploadId]);

  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [missingBinary, setMissingBinary] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [fileMeta, setFileMeta] = useState<{ name: string; size: number } | null>(null);

  const [selectedSheet, setSelectedSheet] = useState('');
  const [sheetRows, setSheetRows] = useState<unknown[][]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [showRawRows, setShowRawRows] = useState(false);
  const [issueTab, setIssueTab] = useState<'errors' | 'warnings'>('errors');

  const applySheet = (
    wb: XLSX.WorkBook,
    sheetName: string,
    overrideMapping?: ColumnMapping,
  ) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    setSelectedSheet(sheetName);
    setSheetRows(rows);

    if (overrideMapping && overrideMapping.sheetName === sheetName) {
      const rawHeaders = (rows[overrideMapping.headerRow] || []).map((c, idx) => {
        const s = String(c ?? '').trim();
        return s || `Kolom ${idx + 1}`;
      });
      setHeaders(rawHeaders);
      setMapping(overrideMapping);
    } else {
      const detected = detectColumnMapping(sheetName, rows);
      setHeaders(detected.headers);
      setMapping(detected.mapping);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setErrorMsg('');
    setFeedbackMsg('');
    setMissingBinary(false);

    if (!activeUpload) {
      setWorkbook(null);
      setSheetRows([]);
      setHeaders([]);
      setMapping(null);
      setFileMeta(null);
      return;
    }

    setLoadingFile(true);
    setFileMeta({ name: activeUpload.fileName, size: activeUpload.fileSize });

    loadOriginalWorkbook(activeUpload.id)
      .then((stored) => {
        if (cancelled) return;
        if (!stored) {
          setWorkbook(null);
          setSheetRows([]);
          setHeaders([]);
          setMapping(null);
          setMissingBinary(true);
          return;
        }
        try {
          const wb = XLSX.read(stored.data, { type: 'array' });
          if (!wb.SheetNames.length) {
            setErrorMsg('File Excel tidak memiliki worksheet yang dapat dibaca.');
            setWorkbook(null);
            return;
          }
          setWorkbook(wb);
          const targetSheet =
            activeUpload.mapping && wb.SheetNames.includes(activeUpload.mapping.sheetName)
              ? activeUpload.mapping.sheetName
              : pickPreferredSheet(wb.SheetNames);
          applySheet(wb, targetSheet, activeUpload.mapping);
        } catch (err) {
          setErrorMsg(
            `Gagal membaca struktur file Excel: ${err instanceof Error ? err.message : 'Format tidak valid.'}`,
          );
          setWorkbook(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingFile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeUpload?.id]);

  const handleLoadReplacementFile = async (file: File) => {
    setErrorMsg('');
    setFeedbackMsg('');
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
      const targetId = activeUpload ? activeUpload.id : `upload-${Date.now()}`;
      await saveOriginalWorkbook(targetId, file.name, buffer, file.type);
      setWorkbook(wb);
      setMissingBinary(false);
      setFileMeta({ name: file.name, size: file.size });
      const preferred = pickPreferredSheet(wb.SheetNames);
      applySheet(wb, preferred);
      setFeedbackMsg(`File "${file.name}" siap dipetakan.`);
    } catch (err) {
      setErrorMsg(
        `Gagal membaca file Excel: ${err instanceof Error ? err.message : 'Format tidak valid.'}`,
      );
    }
  };

  const validation = useMemo(() => {
    if (!mapping || sheetRows.length === 0) return null;
    return parseAndValidateRows(sheetRows, headers, mapping);
  }, [mapping, sheetRows, headers]);

  useEffect(() => {
    if (!validation) return;
    if (validation.errorCount > 0) setIssueTab('errors');
    else if (validation.warningCount > 0) setIssueTab('warnings');
  }, [validation?.errorCount, validation?.warningCount]);

  const getSampleValues = (headerName: string): string[] => {
    if (!headerName || !mapping) return [];
    const colIdx = headers.indexOf(headerName);
    if (colIdx === -1) return [];
    const samples: string[] = [];
    for (let r = mapping.headerRow + 1; r < sheetRows.length && samples.length < 3; r++) {
      const val = String((sheetRows[r] || [])[colIdx] ?? '').trim();
      if (val) samples.push(val.length > 42 ? `${val.slice(0, 40)}…` : val);
    }
    return samples;
  };

  const handleApplyMapping = () => {
    if (!mapping || !workbook || !validation) return;
    const status: UploadRecord['status'] =
      validation.validCount === 0
        ? 'Gagal'
        : validation.errorCount > 0
        ? 'Perlu Pemetaan'
        : 'Valid';

    const mergedIndicators = preservePriorityFlags(validation.indicators, data.indicators);

    const record: UploadRecord = activeUpload
      ? {
          ...activeUpload,
          fileName: fileMeta?.name || activeUpload.fileName,
          fileSize: fileMeta?.size ?? activeUpload.fileSize,
          sheetNames: workbook.SheetNames,
          rowCount: Math.max(0, sheetRows.length - mapping.headerRow - 1),
          validCount: validation.validCount,
          warningCount: validation.warningCount,
          errorCount: validation.errorCount,
          status,
          issues: validation.issues,
          mapping,
        }
      : {
          id: `upload-${Date.now()}`,
          fileName: fileMeta?.name || 'Rapor_Pendidikan.xlsx',
          fileSize: fileMeta?.size ?? 0,
          uploadedAt: new Date().toISOString(),
          sheetNames: workbook.SheetNames,
          rowCount: Math.max(0, sheetRows.length - mapping.headerRow - 1),
          validCount: validation.validCount,
          warningCount: validation.warningCount,
          errorCount: validation.errorCount,
          status,
          jenis: 'rapor',
          issues: validation.issues,
          mapping,
        };

    onApplyRemappedUpload(record, mergedIndicators);
    setFeedbackMsg(
      status === 'Valid'
        ? `Pemetaan berhasil diterapkan! Status file diperbarui menjadi Valid (${mergedIndicators.length} indikator).`
        : `Pemetaan diterapkan (${mergedIndicators.length} indikator), masih terdapat ${validation.errorCount} kesalahan untuk diperiksa.`,
    );
  };

  const handleSelectHeaderRow = (rowIdx: number) => {
    if (!mapping) return;
    const rawHeaders = (sheetRows[rowIdx] || []).map((c, idx) => {
      const s = String(c ?? '').trim();
      return s || `Kolom ${idx + 1}`;
    });
    setHeaders(rawHeaders);
    // Re-detect column mappings cleanly for the newly selected header row
    const sliced = sheetRows.slice(rowIdx);
    const detected = detectColumnMapping(selectedSheet, sliced);
    setMapping({
      ...detected.mapping,
      sheetName: selectedSheet,
      headerRow: rowIdx,
    });
    setShowRawRows(false);
  };

  const currentStatus: UploadRecord['status'] | null = validation
    ? validation.validCount === 0
      ? 'Gagal'
      : validation.errorCount > 0
      ? 'Perlu Pemetaan'
      : 'Valid'
    : activeUpload?.status ?? null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Pemetaan Rapor Pendidikan"
        subtitle="Periksa dan sesuaikan worksheet, baris header, serta pasangan kolom agar seluruh indikator Rapor Pendidikan terbaca akurat."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('rapor')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Kembali ke Unggahan
            </button>
            {validation && (
              <button
                type="button"
                disabled={validation.validCount === 0}
                onClick={handleApplyMapping}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259] disabled:opacity-50 whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                Terapkan Pemetaan &amp; Analisis
              </button>
            )}
          </>
        }
      />

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedbackMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm text-emerald-900">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            {feedbackMsg}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('analisis')}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#3B1E7A] underline whitespace-nowrap"
          >
            Lihat Analisis Rapor
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Upload picker strip */}
      {raporUploads.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0 flex-1">
            <label htmlFor="pick-upload" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              Pilih File Unggahan:
            </label>
            <select
              id="pick-upload"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-[#0F172A] min-w-0 flex-1 max-w-2xl"
              value={activeUpload?.id || ''}
              onChange={(e) => onSelectUploadId(e.target.value)}
            >
              {raporUploads.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fileName} — {u.status} ({u.validCount} indikator)
                </option>
              ))}
            </select>
          </div>
          {fileMeta && (
            <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
              {formatFileSize(fileMeta.size)}
            </div>
          )}
        </div>
      )}

      {!activeUpload && !workbook ? (
        <EmptyState
          icon={<Columns3 className="w-6 h-6" />}
          title="Belum Ada File Rapor Pendidikan untuk Dipetakan"
          description="Unggah file Excel Rapor Pendidikan (.xlsx atau .xls) terlebih dahulu agar sistem dapat mendeteksi struktur worksheet dan kolom secara otomatis."
          actionLabel="Buka Menu Rapor Pendidikan"
          onAction={() => onNavigate('rapor')}
        />
      ) : loadingFile ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
          Membaca struktur worksheet dari penyimpanan lokal…
        </div>
      ) : missingBinary && !workbook ? (
        <div className="bg-white border border-amber-200 rounded-xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
            <UploadCloud className="w-6 h-6" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h3 className="text-base font-bold text-[#0F172A]">
              Pilih Ulang File Excel untuk Menyesuaikan Pemetaan
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Arsip biner untuk <strong>{activeUpload?.fileName}</strong> belum tersedia di browser ini (misalnya karena merupakan data contoh atau diunggah dari perangkat lain). Pilih kembali file Excel tersebut untuk membuka editor pemetaan kolom.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#3B1E7A] text-white text-sm font-semibold rounded-lg hover:bg-[#281259] cursor-pointer">
            <FileSpreadsheet className="w-4 h-4" />
            Pilih File Excel (.xlsx / .xls)
            <input
              type="file"
              accept=".xlsx,.xls"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleLoadReplacementFile(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      ) : workbook && mapping && validation ? (
        <>
          {/* KPI Validation Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <StatCard
              label="Status Pemetaan"
              value={currentStatus || '—'}
              tone={
                currentStatus === 'Valid'
                  ? 'green'
                  : currentStatus === 'Perlu Pemetaan'
                  ? 'gold'
                  : 'red'
              }
            />
            <StatCard
              label="Worksheet Aktif"
              value={workbook.SheetNames.length}
              hint={selectedSheet}
              tone="neutral"
            />
            <StatCard label="Indikator Valid" value={validation.validCount} tone="purple" />
            <StatCard
              label="Peringatan Data"
              value={validation.warningCount}
              hint="Opsional / info"
              tone="gold"
            />
            <StatCard
              label="Kesalahan Format"
              value={validation.errorCount}
              hint={validation.errorCount === 0 ? 'Siap diterapkan' : 'Perlu disesuaikan'}
              tone={validation.errorCount === 0 ? 'green' : 'red'}
            />
          </div>

          {/* Sheet & Header controls */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  1. Pilih Worksheet &amp; Baris Header
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pastikan worksheet yang dipilih berisi tabel capaian indikator Rapor Pendidikan, dan baris header mengarah tepat ke judul kolom.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRawRows((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80 whitespace-nowrap"
                >
                  <Table2 className="w-3.5 h-3.5" />
                  {showRawRows ? 'Sembunyikan Baris Mentah' : 'Lihat & Pilih Baris Header'}
                </button>
                <button
                  type="button"
                  onClick={() => applySheet(workbook, selectedSheet)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Deteksi Otomatis
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pm-sheet" className="block text-xs font-semibold text-slate-700 mb-1">
                  Worksheet Excel
                </label>
                <select
                  id="pm-sheet"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  value={selectedSheet}
                  onChange={(e) => applySheet(workbook, e.target.value)}
                >
                  {workbook.SheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pm-header" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nomor Baris Header (mulai dari 1)
                </label>
                <input
                  id="pm-header"
                  type="number"
                  min={1}
                  max={Math.max(1, sheetRows.length)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  value={mapping.headerRow + 1}
                  onChange={(e) => {
                    const nextIdx = Math.max(
                      0,
                      Math.min(Math.max(0, sheetRows.length - 1), Number(e.target.value) - 1),
                    );
                    const rawHeaders = (sheetRows[nextIdx] || []).map((c, idx) => {
                      const s = String(c ?? '').trim();
                      return s || `Kolom ${idx + 1}`;
                    });
                    setHeaders(rawHeaders);
                    setMapping({ ...mapping, headerRow: nextIdx });
                  }}
                />
              </div>
              <div className="flex items-end">
                <p className="text-xs text-slate-500 pb-2">
                  Terdeteksi <strong className="text-[#0F172A]">{headers.length}</strong> kolom dan{' '}
                  <strong className="text-[#0F172A]">{Math.max(0, sheetRows.length - mapping.headerRow - 1)}</strong> baris data di bawah header.
                </p>
              </div>
            </div>

            {showRawRows && (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 border-b border-slate-200">
                  Klik &ldquo;Jadikan Header&rdquo; pada baris yang berisi judul kolom tabel indikator
                </div>
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-[11px] text-left">
                    <tbody className="divide-y divide-slate-100">
                      {sheetRows.slice(0, 15).map((row, rIdx) => {
                        const isCur = rIdx === mapping.headerRow;
                        return (
                          <tr
                            key={rIdx}
                            className={isCur ? 'bg-[#EDE9FE]/80 font-semibold' : 'hover:bg-slate-50'}
                          >
                            <td className="px-2.5 py-2 font-mono text-slate-500 whitespace-nowrap w-12">
                              #{rIdx + 1}
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap w-28">
                              {isCur ? (
                                <span className="text-[#3B1E7A] font-bold">Header Aktif</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSelectHeaderRow(rIdx)}
                                  className="text-[#6D28D9] underline hover:text-[#3B1E7A] font-semibold"
                                >
                                  Jadikan Header
                                </button>
                              )}
                            </td>
                            {(row || []).slice(0, 8).map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-2.5 py-2 text-slate-700 max-w-[180px] truncate"
                              >
                                {String(cell ?? '')}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* 2. Column mapping grid with sample values */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">2. Pasangkan Kolom Excel</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Contoh isi baris ditampilkan di bawah tiap kolom agar Anda mudah memastikan pemetaan sudah tepat.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {MAP_FIELDS.map((field) => {
                const chosen = mapping[field.key];
                const samples = getSampleValues(chosen);
                const missingRequired = Boolean(field.required && !chosen);
                return (
                  <div
                    key={field.key}
                    className={`rounded-lg border p-3.5 space-y-2 ${
                      missingRequired
                        ? 'border-red-300 bg-red-50/40'
                        : chosen
                        ? 'border-slate-200 bg-slate-50/40'
                        : 'border-dashed border-slate-300 bg-white'
                    }`}
                  >
                    <div>
                      <label className="block text-xs font-bold text-[#0F172A]">
                        {field.label} {field.required ? <span className="text-red-600">*</span> : ''}
                      </label>
                      <p className="text-[11px] text-slate-500">{field.hint}</p>
                    </div>
                    <select
                      aria-label={field.label}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                      value={chosen}
                      onChange={(e) => setMapping({ ...mapping, [field.key]: e.target.value })}
                    >
                      <option value="">— Tidak dipetakan —</option>
                      {headers.map((h, i) => (
                        <option key={`${h}-${i}`} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                    <div className="min-h-[34px] text-[11px] text-slate-600 space-y-0.5">
                      {samples.length > 0 ? (
                        samples.map((s, idx) => (
                          <div key={idx} className="truncate font-mono text-[10px] text-slate-600">
                            • {s}
                          </div>
                        ))
                      ) : chosen ? (
                        <span className="italic text-slate-400">Kolom kosong pada baris contoh</span>
                      ) : (
                        <span className="italic text-slate-400">Belum dipilih</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Validation notes grouped cleanly */}
          {(validation.errorIssues.length > 0 || validation.warningIssues.length > 0) && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-[#0F172A]">3. Catatan Validasi</h3>
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setIssueTab('errors')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 ${
                      issueTab === 'errors' ? 'bg-white text-red-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    Kesalahan ({validation.errorIssues.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setIssueTab('warnings')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 ${
                      issueTab === 'warnings' ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Peringatan ({validation.warningIssues.length})
                  </button>
                </div>
              </div>

              {issueTab === 'errors' ? (
                validation.errorIssues.length > 0 ? (
                  <ul className="bg-red-50 border border-red-200 rounded-lg p-3.5 text-xs text-red-800 space-y-1 list-disc list-inside max-h-48 overflow-y-auto">
                    {validation.errorIssues.map((iss, idx) => (
                      <li key={idx}>{iss}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                    Tidak ada kesalahan format. Anda dapat langsung menekan{' '}
                    <strong>Terapkan Pemetaan &amp; Analisis</strong>.
                  </p>
                )
              ) : validation.warningIssues.length > 0 ? (
                <ul className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-900 space-y-1 list-disc list-inside max-h-48 overflow-y-auto">
                  {validation.warningIssues.map((iss, idx) => (
                    <li key={idx}>{iss}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">Tidak ada peringatan tambahan.</p>
              )}
            </div>
          )}

          {/* 4. Live parsed output preview */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Pratinjau Hasil Pembacaan ({validation.indicators.length} Indikator)
                </h3>
                <p className="text-xs text-slate-500">
                  Menampilkan 12 indikator pertama hasil pemetaan saat ini sebelum disimpan ke Analisis Rapor.
                </p>
              </div>
              <button
                type="button"
                disabled={validation.validCount === 0}
                onClick={handleApplyMapping}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259] disabled:opacity-50 self-start sm:self-center whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Simpan &amp; Terapkan
              </button>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-3 py-2.5">Kode</th>
                    <th className="px-3 py-2.5 min-w-[200px]">Nama Indikator</th>
                    <th className="px-3 py-2.5">Dimensi</th>
                    <th className="px-3 py-2.5">Label Capaian</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Berjalan</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Sebelumnya</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Perubahan</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Tren</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {validation.indicators.slice(0, 12).map((ind) => (
                    <tr key={ind.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-mono text-slate-600">{ind.kode}</td>
                      <td className="px-3 py-2 font-medium text-[#0F172A]">{ind.nama}</td>
                      <td className="px-3 py-2 text-slate-600">{ind.dimensi}</td>
                      <td className="px-3 py-2 text-slate-700">{ind.capaianLabel}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatNumberId(ind.skorBerjalan)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatNumberId(ind.skorSebelumnya)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {ind.perubahan === null
                          ? '—'
                          : `${ind.perubahan > 0 ? '+' : ''}${formatNumberId(ind.perubahan)}`}
                      </td>
                      <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{ind.statusTren}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
