import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Download,
  Edit3,
  FileText,
  Plus,
  Printer,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { PeriodData, RktActivity, SchoolIdentity } from '../../types/pbd';
import { computeArkasByRkt, formatRupiah, generateRktFromPriorities } from '../../lib/pbdLogic';
import { exportRktExcel } from '../../lib/exportExcel';
import { exportRktDocx } from '../../lib/exportWord';
import { exportRktPdf } from '../../lib/exportPdf';
import { ConfirmDialog, EmptyState, Modal, SectionHeader } from '../SharedUI';

export function RktView({
  school,
  data,
  onSaveAllRkt,
}: {
  school: SchoolIdentity;
  data: PeriodData;
  onSaveAllRkt: (next: RktActivity[]) => void;
}) {
  const [tab, setTab] = useState<'rencana' | 'monitoring'>('rencana');
  const [editing, setEditing] = useState<RktActivity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RktActivity | null>(null);
  const [feedback, setFeedback] = useState('');

  const handleAutoFill = () => {
    const next = generateRktFromPriorities(
      data.priorities,
      data.rkjm,
      data.period.tahunAnggaran,
      data.rkt,
    );
    const added = next.length - data.rkt.length;
    onSaveAllRkt(next);
    setFeedback(
      added > 0
        ? `Berhasil menarik ${added} kegiatan dari prioritas disetujui untuk TA ${data.period.tahunAnggaran}.`
        : 'Seluruh prioritas yang dijadwalkan untuk tahun anggaran ini sudah berada dalam RKT.',
    );
  };

  const totalBudget = useMemo(
    () => data.rkt.reduce((acc, r) => acc + (Number(r.estimasiAnggaran) || 0), 0),
    [data.rkt],
  );

  const openNew = () => {
    setEditing({
      id: `rkt-${Date.now()}`,
      rkjmId: data.rkjm[0]?.id ?? null,
      priorityId: null,
      kodeIndikator: '',
      tahunAnggaran: data.period.tahunAnggaran,
      identifikasiMasalah: '',
      akarMasalah: '',
      kegiatanPembenahan: '',
      implementasi: '',
      tujuanKegiatan: '',
      sasaran: '',
      indikatorKeberhasilan: '',
      target: '',
      waktuPelaksanaan: `Semester 1–2 (${data.period.tahunAnggaran})`,
      penanggungJawab: school.ketuaTps || '',
      estimasiAnggaran: 0,
      realisasiTarget: '',
      persentasePelaksanaan: 0,
      buktiKegiatan: '',
      statusTindakLanjut: 'Belum Dimulai',
    });
  };

  const saveEditing = () => {
    if (!editing || !editing.kegiatanPembenahan.trim()) return;
    const exists = data.rkt.some((r) => r.id === editing.id);
    const next = exists
      ? data.rkt.map((r) => (r.id === editing.id ? editing : r))
      : [...data.rkt, editing];
    onSaveAllRkt(next);
    setEditing(null);
  };

  const duplicateRow = (item: RktActivity) => {
    const copy: RktActivity = {
      ...item,
      id: `rkt-copy-${Date.now()}`,
      kegiatanPembenahan: `${item.kegiatanPembenahan} (Salinan)`,
    };
    onSaveAllRkt([...data.rkt, copy]);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`RKT / RKJP Tahun Anggaran ${data.period.tahunAnggaran}`}
        subtitle="Rencana Kerja Tahunan terintegrasi langsung dengan RKJM, prioritas disetujui, dan pemantauan progres pelaksanaan."
        actions={
          <>
            <button
              type="button"
              onClick={handleAutoFill}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#1E103D] bg-[#EAB308] rounded-lg hover:bg-amber-400 whitespace-nowrap"
            >
              <Wand2 className="w-4 h-4" />
              Isi Otomatis dari Prioritas
            </button>
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Kegiatan
            </button>
            <button
              type="button"
              onClick={() => exportRktExcel(school, data)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => void exportRktDocx(school, data)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80"
            >
              <FileText className="w-3.5 h-3.5" />
              Word
            </button>
            <button
              type="button"
              onClick={() => exportRktPdf(school, data)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80"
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
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('rencana')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === 'rencana' ? 'bg-white text-[#3B1E7A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Rencana Kegiatan ({data.rkt.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('monitoring')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === 'monitoring' ? 'bg-white text-[#3B1E7A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Monitoring Program
          </button>
        </div>
        <div className="text-sm text-slate-600">
          Total Estimasi RKT: <strong className="font-mono text-[#3B1E7A] tabular-nums">{formatRupiah(totalBudget)}</strong>
        </div>
      </div>

      {data.rkt.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-6 h-6" />}
          title="Belum Ada Kegiatan RKT / RKJP"
          description="Tekan Isi Otomatis dari Prioritas untuk menarik kegiatan tahunan dari prioritas pembenahan yang sudah disetujui."
          actionLabel="Isi Otomatis dari Prioritas"
          onAction={handleAutoFill}
        />
      ) : tab === 'rencana' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-3 py-3 text-center">No</th>
                  <th className="px-3 py-3 min-w-[160px]">Identifikasi Masalah</th>
                  <th className="px-3 py-3 min-w-[160px]">Akar Masalah</th>
                  <th className="px-3 py-3 min-w-[180px]">Kegiatan Pembenahan</th>
                  <th className="px-3 py-3 min-w-[180px]">Implementasi</th>
                  <th className="px-3 py-3 min-w-[140px]">Tujuan</th>
                  <th className="px-3 py-3 min-w-[130px]">Sasaran</th>
                  <th className="px-3 py-3 min-w-[140px]">Indikator</th>
                  <th className="px-3 py-3 min-w-[120px]">Target</th>
                  <th className="px-3 py-3 whitespace-nowrap">Waktu</th>
                  <th className="px-3 py-3 min-w-[120px]">PJ</th>
                  <th className="px-3 py-3 text-right">Estimasi</th>
                  <th className="px-3 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.rkt.map((r, i) => {
                  const arkasSum = computeArkasByRkt(data.arkas, r.id);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-3 py-3 text-center font-mono text-slate-500">{i + 1}</td>
                      <td className="px-3 py-3 text-slate-600">{r.identifikasiMasalah}</td>
                      <td className="px-3 py-3 text-slate-600">{r.akarMasalah}</td>
                      <td className="px-3 py-3 font-semibold text-[#3B1E7A]">{r.kegiatanPembenahan}</td>
                      <td className="px-3 py-3 text-slate-700">{r.implementasi}</td>
                      <td className="px-3 py-3 text-slate-600">{r.tujuanKegiatan}</td>
                      <td className="px-3 py-3 text-slate-600">{r.sasaran}</td>
                      <td className="px-3 py-3 text-slate-600">{r.indikatorKeberhasilan}</td>
                      <td className="px-3 py-3 text-slate-600">{r.target}</td>
                      <td className="px-3 py-3 whitespace-nowrap">{r.waktuPelaksanaan}</td>
                      <td className="px-3 py-3 text-slate-700">{r.penanggungJawab}</td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="font-mono font-semibold tabular-nums">{formatRupiah(r.estimasiAnggaran)}</div>
                        {arkasSum > 0 && (
                          <div className="text-[10px] text-slate-500 font-mono">
                            ARKAS: {formatRupiah(arkasSum)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => duplicateRow(r)}
                          aria-label={`Duplikasi ${r.kegiatanPembenahan}`}
                          className="p-1 text-slate-500 hover:text-[#3B1E7A]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing({ ...r })}
                          aria-label={`Edit ${r.kegiatanPembenahan}`}
                          className="p-1 text-slate-600 hover:text-[#3B1E7A]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(r)}
                          aria-label={`Hapus ${r.kegiatanPembenahan}`}
                          className="p-1 text-slate-500 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {data.rkt.map((r) => (
            <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">{r.kegiatanPembenahan}</h3>
                  <p className="text-xs text-slate-500">
                    Target: {r.target || '—'} · PJ: {r.penanggungJawab || '—'}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#3B1E7A]">
                  {r.statusTindakLanjut} · <span className="font-mono">{r.persentasePelaksanaan}%</span>
                </span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#6D28D9] rounded-full transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, r.persentasePelaksanaan))}%` }}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-1">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Realisasi Target</label>
                  <input
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    value={r.realisasiTarget}
                    onChange={(e) =>
                      onSaveAllRkt(
                        data.rkt.map((x) => (x.id === r.id ? { ...x, realisasiTarget: e.target.value } : x)),
                      )
                    }
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Persentase (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono tabular-nums"
                    value={r.persentasePelaksanaan}
                    onChange={(e) =>
                      onSaveAllRkt(
                        data.rkt.map((x) =>
                          x.id === r.id
                            ? { ...x, persentasePelaksanaan: Math.min(100, Math.max(0, Number(e.target.value))) }
                            : x,
                        ),
                      )
                    }
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Bukti Kegiatan</label>
                  <input
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    value={r.buktiKegiatan}
                    onChange={(e) =>
                      onSaveAllRkt(
                        data.rkt.map((x) => (x.id === r.id ? { ...x, buktiKegiatan: e.target.value } : x)),
                      )
                    }
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Status Tindak Lanjut</label>
                  <select
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                    value={r.statusTindakLanjut}
                    onChange={(e) =>
                      onSaveAllRkt(
                        data.rkt.map((x) =>
                          x.id === r.id
                            ? { ...x, statusTindakLanjut: e.target.value as RktActivity['statusTindakLanjut'] }
                            : x,
                        ),
                      )
                    }
                  >
                    <option value="Belum Dimulai">Belum Dimulai</option>
                    <option value="Berjalan">Berjalan</option>
                    <option value="Tercapai">Tercapai</option>
                    <option value="Perlu Evaluasi">Perlu Evaluasi</option>
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(editing)} title="Form Kegiatan RKT / RKJP" onClose={() => setEditing(null)} maxWidth="max-w-3xl">
        {editing && (
          <div className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kegiatan Pembenahan *</label>
              <input
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={editing.kegiatanPembenahan}
                onChange={(e) => setEditing({ ...editing, kegiatanPembenahan: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kaitan Program RKJM</label>
                <select
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  value={editing.rkjmId || ''}
                  onChange={(e) => setEditing({ ...editing, rkjmId: e.target.value || null })}
                >
                  <option value="">— Tanpa tautan RKJM —</option>
                  {data.rkjm.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.programStrategis}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Waktu Pelaksanaan</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.waktuPelaksanaan}
                  onChange={(e) => setEditing({ ...editing, waktuPelaksanaan: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Implementasi</label>
              <textarea
                rows={2}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={editing.implementasi}
                onChange={(e) => setEditing({ ...editing, implementasi: e.target.value })}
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
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Sasaran</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.sasaran}
                  onChange={(e) => setEditing({ ...editing, sasaran: e.target.value })}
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
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Estimasi Anggaran (Rp)</label>
                <input
                  type="number"
                  min={0}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  value={editing.estimasiAnggaran}
                  onChange={(e) => setEditing({ ...editing, estimasiAnggaran: Math.max(0, Number(e.target.value)) })}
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
                Simpan Kegiatan
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Kegiatan RKT"
        message={`Hapus kegiatan "${deleteTarget?.kegiatanPembenahan ?? ''}" dari RKT/RKJP?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onSaveAllRkt(data.rkt.filter((r) => r.id !== deleteTarget.id));
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
