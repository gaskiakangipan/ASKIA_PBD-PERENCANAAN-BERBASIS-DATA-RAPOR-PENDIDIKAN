import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Edit3,
  ListChecks,
  Trash2,
} from 'lucide-react';
import type { ApprovalStatus, NavSection, PeriodData, PriorityItem } from '../../types/pbd';
import {
  ApprovalText,
  CategoryText,
  EmptyState,
  Modal,
  SectionHeader,
} from '../SharedUI';

export function PrioritiesView({
  data,
  onUpdatePriority,
  onReorderPriority,
  onDeletePriority,
  onApproveAll,
  onNavigate,
}: {
  data: PeriodData;
  onUpdatePriority: (updated: PriorityItem) => void;
  onReorderPriority: (id: string, dir: 'up' | 'down') => void;
  onDeletePriority: (id: string) => void;
  onApproveAll: () => void;
  onNavigate: (sec: NavSection) => void;
}) {
  const [editing, setEditing] = useState<PriorityItem | null>(null);
  const years = data.period.rkjmYears.length === 4 ? data.period.rkjmYears : [2027, 2028, 2029, 2030];
  const approvedCount = data.priorities.filter((p) => p.statusPersetujuan === 'Disetujui').length;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Prioritas Pembenahan Sekolah"
        subtitle="Tinjau, urutkan, dan setujui indikator prioritas. Prioritas yang berstatus Disetujui akan otomatis diteruskan ke RKJM dan RKT/RKJP."
        actions={
          data.priorities.length > 0 ? (
            <>
              <button
                type="button"
                onClick={onApproveAll}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80 whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                Setujui Semua ({data.priorities.length})
              </button>
              <button
                type="button"
                onClick={() => onNavigate('rkjm')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259] whitespace-nowrap"
              >
                Lanjut ke RKJM
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : undefined
        }
      />

      {data.priorities.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="w-6 h-6" />}
          title="Belum Ada Prioritas Pembenahan Dipilih"
          description="Pilih indikator yang perlu diprioritaskan pada menu Analisis Rapor Pendidikan dengan menekan tombol Jadikan Prioritas."
          actionLabel="Buka Analisis Rapor"
          onAction={() => onNavigate('analisis')}
        />
      ) : (
        <>
          <div className="text-xs text-slate-600 flex items-center gap-2">
            <span>Total prioritas: <strong className="font-mono">{data.priorities.length}</strong></span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 font-semibold">
              Disetujui: <span className="font-mono">{approvedCount}</span>
            </span>
          </div>

          <div className="space-y-3">
            {data.priorities.map((p, idx) => (
              <div
                key={p.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-[#3B1E7A]">
                        #{p.urutan} · {p.kode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <CategoryText kategori={p.kategori} />
                      <span aria-hidden="true">·</span>
                      <span>Tahun {p.tahunPelaksanaan}</span>
                      <span aria-hidden="true">·</span>
                      <ApprovalText status={p.statusPersetujuan} />
                    </div>
                    <h3 className="text-base font-bold text-[#0F172A]">{p.nama}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onReorderPriority(p.id, 'up')}
                      aria-label={`Naikkan urutan ${p.nama}`}
                      className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === data.priorities.length - 1}
                      onClick={() => onReorderPriority(p.id, 'down')}
                      aria-label={`Turunkan urutan ${p.nama}`}
                      className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing({ ...p })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Ubah
                    </button>
                    {p.statusPersetujuan !== 'Disetujui' && (
                      <button
                        type="button"
                        onClick={() => onUpdatePriority({ ...p, statusPersetujuan: 'Disetujui' })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Setujui
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeletePriority(p.id)}
                      aria-label={`Hapus prioritas ${p.nama}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs pt-3 border-t border-slate-100">
                  <div>
                    <div className="font-semibold text-slate-500 mb-0.5">Masalah</div>
                    <p className="text-slate-800 leading-relaxed">{p.masalah}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-500 mb-0.5">Akar Masalah</div>
                    <p className="text-slate-800 leading-relaxed">{p.akarMasalah}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-500 mb-0.5">Kegiatan Pembenahan</div>
                    <p className="text-[#0F172A] font-medium leading-relaxed">{p.kegiatanPembenahan}</p>
                    <p className="text-slate-500 mt-1">PJ: {p.penanggungJawab || '—'}</p>
                  </div>
                </div>
                {p.catatan && (
                  <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2">
                    <strong>Catatan:</strong> {p.catatan}
                  </p>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      <Modal
        open={Boolean(editing)}
        title={`Sunting Prioritas: ${editing?.kode ?? ''} ${editing?.nama ?? ''}`}
        onClose={() => setEditing(null)}
      >
        {editing && (
          <div className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kegiatan Pembenahan
              </label>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={editing.kegiatanPembenahan}
                onChange={(e) => setEditing({ ...editing, kegiatanPembenahan: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Masalah
              </label>
              <textarea
                rows={2}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={editing.masalah}
                onChange={(e) => setEditing({ ...editing, masalah: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Akar Masalah (Dugaan Perlu Verifikasi)
              </label>
              <textarea
                rows={2}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={editing.akarMasalah}
                onChange={(e) => setEditing({ ...editing, akarMasalah: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Sasaran</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.sasaran}
                  onChange={(e) => setEditing({ ...editing, sasaran: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Penanggung Jawab
                </label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editing.penanggungJawab}
                  onChange={(e) => setEditing({ ...editing, penanggungJawab: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tahun Pelaksanaan
                </label>
                <select
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  value={editing.tahunPelaksanaan}
                  onChange={(e) =>
                    setEditing({ ...editing, tahunPelaksanaan: Number(e.target.value) })
                  }
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status Persetujuan
                </label>
                <select
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  value={editing.statusPersetujuan}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      statusPersetujuan: e.target.value as ApprovalStatus,
                    })
                  }
                >
                  <option value="Draf">Draf</option>
                  <option value="Perlu Ditinjau">Perlu Ditinjau</option>
                  <option value="Disetujui">Disetujui</option>
                  <option value="Ditolak">Ditolak</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Indikator Keberhasilan
              </label>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={editing.indikatorKeberhasilan}
                onChange={(e) => setEditing({ ...editing, indikatorKeberhasilan: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan</label>
              <textarea
                rows={2}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={editing.catatan}
                onChange={(e) => setEditing({ ...editing, catatan: e.target.value })}
              />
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
                onClick={() => {
                  onUpdatePriority(editing);
                  setEditing(null);
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259]"
              >
                Simpan Prioritas
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
