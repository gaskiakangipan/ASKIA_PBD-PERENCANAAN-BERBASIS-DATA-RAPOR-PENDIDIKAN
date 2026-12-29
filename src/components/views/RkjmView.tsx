import React, { useMemo, useState } from 'react';
import {
  CalendarRange,
  Download,
  Edit3,
  FileText,
  Plus,
  Printer,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { PeriodData, RkjmProgram, SchoolIdentity } from '../../types/pbd';
import { formatRupiah, generateRkjmFromPriorities } from '../../lib/pbdLogic';
import { exportRkjmExcel } from '../../lib/exportExcel';
import { exportRkjmDocx } from '../../lib/exportWord';
import { exportRkjmPdf } from '../../lib/exportPdf';
import { ConfirmDialog, EmptyState, Modal, SectionHeader } from '../SharedUI';

export function RkjmView({
  school,
  data,
  onSaveAllRkjm,
}: {
  school: SchoolIdentity;
  data: PeriodData;
  onSaveAllRkjm: (next: RkjmProgram[]) => void;
}) {
  const years = data.period.rkjmYears.length === 4 ? data.period.rkjmYears : [2027, 2028, 2029, 2030];
  const [yearFilter, setYearFilter] = useState<number | 'all'>('all');
  const [editing, setEditing] = useState<RkjmProgram | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RkjmProgram | null>(null);
  const [feedback, setFeedback] = useState('');

  const filtered = useMemo(() => {
    if (yearFilter === 'all') return data.rkjm;
    return data.rkjm.filter((r) => r.tahunPelaksanaan.includes(yearFilter));
  }, [data.rkjm, yearFilter]);

  const totalBudget = useMemo(
    () => filtered.reduce((acc, r) => acc + (Number(r.estimasiAnggaran) || 0), 0),
    [filtered],
  );

  const handleGenerate = () => {
    const approvedCount = data.priorities.filter((p) => p.statusPersetujuan === 'Disetujui').length;
    if (approvedCount === 0) {
      setFeedback('Belum ada prioritas berstatus Disetujui. Setujui minimal 1 prioritas terlebih dahulu.');
      return;
    }
    const next = generateRkjmFromPriorities(data.priorities, years, data.rkjm);
    const added = next.length - data.rkjm.length;
    onSaveAllRkjm(next);
    setFeedback(
      added > 0
        ? `Berhasil menambahkan ${added} program RKJM baru dari prioritas yang disetujui.`
        : 'Seluruh prioritas yang disetujui sudah terhubung dalam RKJM (tidak ada duplikasi).',
    );
  };

  const openNew = () => {
    setEditing({
      id: `rkjm-${Date.now()}`,
      priorityId: null,
      kodeIndikator: '',
      bidangProgram: 'Pengembangan Mutu Satuan Pendidikan',
      identifikasiMasalah: '',
      akarMasalah: '',
      programStrategis: '',
      kegiatan: '',
      tujuan: '',
      indikatorKeberhasilan: '',
      target: '',
      tahunPelaksanaan: [years[0]],
      penanggungJawab: school.ketuaTps || school.kepalaSekolah || '',
      estimasiAnggaran: 0,
    });
  };

  const saveEditing = () => {
    if (!editing || !editing.programStrategis.trim()) return;
    const exists = data.rkjm.some((r) => r.id === editing.id);
    const next = exists
      ? data.rkjm.map((r) => (r.id === editing.id ? editing : r))
      : [...data.rkjm, editing];
    onSaveAllRkjm(next);
    setEditing(null);
  };

  const toggleYear = (y: number) => {
    if (!editing) return;
    const has = editing.tahunPelaksanaan.includes(y);
    const nextYears = has
      ? editing.tahunPelaksanaan.filter((x) => x !== y)
      : [...editing.tahunPelaksanaan, y].sort();
    setEditing({ ...editing, tahunPelaksanaan: nextYears });
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`RKJM – Rencana Kerja Jangka Menengah (${years[0]}–${years[3]})`}
        subtitle="Program strategis empat tahun yang disusun dari masalah, akar masalah, dan prioritas pembenahan yang disetujui."
        actions={
          <>
            <button
              type="button"
              onClick={handleGenerate}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#1E103D] bg-[#EAB308] rounded-lg hover:bg-amber-400 whitespace-nowrap"
            >
              <Wand2 className="w-4 h-4" />
              Generate RKJM Otomatis
            </button>
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Program
            </button>
            <button
              type="button"
              onClick={() => exportRkjmExcel(school, data)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => void exportRkjmDocx(school, data)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Word
            </button>
            <button
              type="button"
              onClick={() => exportRkjmPdf(school, data)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              PDF
            </button>
          </>
        }
      />

      {feedback && (
        <div className="bg-[#EDE9FE] border border-purple-200 rounded-xl px-4 py-3 text-sm text-[#281259]">
          {feedback}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setYearFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              yearFilter === 'all' ? 'bg-white text-[#3B1E7A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua Tahun
          </button>
          {years.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => setYearFilter(y)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md font-mono transition-colors whitespace-nowrap ${
                yearFilter === y ? 'bg-white text-[#3B1E7A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {y}
            </button>
          ))}
        </div>
        <div className="text-sm text-slate-600">
          Total Estimasi: <strong className="font-mono text-[#3B1E7A] tabular-nums">{formatRupiah(totalBudget)}</strong>
        </div>
      </div>

      {data.rkjm.length === 0 ? (
        <EmptyState
          icon={<CalendarRange className="w-6 h-6" />}
          title="Belum Ada Program RKJM"
          description="Tekan Generate RKJM Otomatis untuk menyusun rancangan empat tahun dari prioritas yang sudah disetujui, atau tambahkan program secara manual."
          actionLabel="Generate RKJM Otomatis"
          onAction={handleGenerate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-3 py-3 text-center">No</th>
                  <th className="px-3 py-3 min-w-[150px]">Bidang / Program</th>
                  <th className="px-3 py-3 min-w-[180px]">Identifikasi Masalah</th>
                  <th className="px-3 py-3 min-w-[180px]">Akar Masalah</th>
                  <th className="px-3 py-3 min-w-[160px]">Program Strategis</th>
                  <th className="px-3 py-3 min-w-[180px]">Kegiatan</th>
                  <th className="px-3 py-3 min-w-[150px]">Tujuan</th>
                  <th className="px-3 py-3 min-w-[150px]">Indikator Keberhasilan</th>
                  <th className="px-3 py-3 min-w-[130px]">Target</th>
                  <th className="px-3 py-3">Tahun</th>
                  <th className="px-3 py-3 min-w-[120px]">Penanggung Jawab</th>
                  <th className="px-3 py-3 text-right">Estimasi Anggaran</th>
                  <th className="px-3 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r, i) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-3 py-3 text-center font-mono text-slate-500">{i + 1}</td>
                    <td className="px-3 py-3 font-medium text-[#0F172A]">{r.bidangProgram}</td>
                    <td className="px-3 py-3 text-slate-600">{r.identifikasiMasalah}</td>
                    <td className="px-3 py-3 text-slate-600">{r.akarMasalah}</td>
                    <td className="px-3 py-3 font-semibold text-[#3B1E7A]">{r.programStrategis}</td>
                    <td className="px-3 py-3 text-slate-800">{r.kegiatan}</td>
                    <td className="px-3 py-3 text-slate-600">{r.tujuan}</td>
                    <td className="px-3 py-3 text-slate-600">{r.indikatorKeberhasilan}</td>
                    <td className="px-3 py-3 text-slate-600">{r.target}</td>
                    <td className="px-3 py-3 font-mono whitespace-nowrap">{r.tahunPelaksanaan.join(', ')}</td>
                    <td className="px-3 py-3 text-slate-700">{r.penanggungJawab}</td>
                    <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                      {formatRupiah(r.estimasiAnggaran)}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditing({ ...r })}
                        aria-label={`Edit program ${r.programStrategis}`}
                        className="p-1 text-slate-600 hover:text-[#3B1E7A]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
                        aria-label={`Hapus program ${r.programStrategis}`}
                        className="p-1 text-slate-500 hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        title="Form Program RKJM"
        onClose={() => setEditing(null)}
        maxWidth="max-w-3xl"
      >
        {editing && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bidang / Program</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.bidangProgram}
                  onChange={(e) => setEditing({ ...editing, bidangProgram: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Indikator</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  value={editing.kodeIndikator}
                  onChange={(e) => setEditing({ ...editing, kodeIndikator: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Program Strategis *</label>
              <input
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={editing.programStrategis}
                onChange={(e) => setEditing({ ...editing, programStrategis: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kegiatan</label>
              <textarea
                rows={2}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={editing.kegiatan}
                onChange={(e) => setEditing({ ...editing, kegiatan: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Identifikasi Masalah</label>
                <textarea
                  rows={2}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.identifikasiMasalah}
                  onChange={(e) => setEditing({ ...editing, identifikasiMasalah: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Akar Masalah</label>
                <textarea
                  rows={2}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.akarMasalah}
                  onChange={(e) => setEditing({ ...editing, akarMasalah: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tujuan</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.tujuan}
                  onChange={(e) => setEditing({ ...editing, tujuan: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Indikator Keberhasilan</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.indikatorKeberhasilan}
                  onChange={(e) => setEditing({ ...editing, indikatorKeberhasilan: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.target}
                  onChange={(e) => setEditing({ ...editing, target: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Penanggung Jawab</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.penanggungJawab}
                  onChange={(e) => setEditing({ ...editing, penanggungJawab: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">Tahun Pelaksanaan</span>
                <div className="flex flex-wrap gap-2">
                  {years.map((y) => {
                    const checked = editing.tahunPelaksanaan.includes(y);
                    return (
                      <button
                        key={y}
                        type="button"
                        onClick={() => toggleYear(y)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                          checked
                            ? 'bg-[#3B1E7A] text-white border-[#3B1E7A]'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {y}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Estimasi Kebutuhan Anggaran (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  value={editing.estimasiAnggaran}
                  onChange={(e) =>
                    setEditing({ ...editing, estimasiAnggaran: Math.max(0, Number(e.target.value)) })
                  }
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
                Simpan Program
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Program RKJM"
        message={`Hapus program "${deleteTarget?.programStrategis ?? ''}" dari tabel RKJM?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onSaveAllRkjm(data.rkjm.filter((r) => r.id !== deleteTarget.id));
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
