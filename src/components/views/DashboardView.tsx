import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, UploadCloud } from 'lucide-react';
import type { NavSection, PeriodData, SchoolIdentity } from '../../types/pbd';
import {
  buildArkasRecap,
  formatRupiah,
  validateCompleteness,
} from '../../lib/pbdLogic';
import { DocStatusText, SectionHeader, StatCard } from '../SharedUI';

const COLORS = {
  baik: '#15803D',
  sedang: '#D97706',
  kurang: '#B91C1C',
  belum: '#94A3B8',
  purple: '#3B1E7A',
  violet: '#7C3AED',
  gold: '#EAB308',
};

export function DashboardView({
  school,
  data,
  onNavigate,
  isDemoMode,
}: {
  school: SchoolIdentity;
  data: PeriodData;
  onNavigate: (sec: NavSection) => void;
  isDemoMode: boolean;
}) {
  const indicators = data.indicators;
  const countBaik = indicators.filter((i) => i.kategori === 'Baik').length;
  const countSedang = indicators.filter((i) => i.kategori === 'Sedang').length;
  const countKurang = indicators.filter((i) => i.kategori === 'Kurang').length;
  const countBelum = indicators.filter((i) => i.kategori === 'Belum Tersedia').length;
  const countNaik = indicators.filter((i) => i.statusTren === 'Meningkat').length;
  const countTurun = indicators.filter((i) => i.statusTren === 'Menurun').length;
  const countPrioritas = data.priorities.length;

  const recap = buildArkasRecap(data.arkas, data.period.paguAnggaran);
  const checklist = validateCompleteness(school, data);
  const completedCount = checklist.filter((c) => c.completed).length;

  const kategoriChartData = [
    { name: 'Baik', value: countBaik, color: COLORS.baik },
    { name: 'Sedang', value: countSedang, color: COLORS.sedang },
    { name: 'Kurang', value: countKurang, color: COLORS.kurang },
    ...(countBelum > 0 ? [{ name: 'Belum Tersedia', value: countBelum, color: COLORS.belum }] : []),
  ].filter((d) => d.value > 0);

  const comparisonData = indicators.slice(0, 8).map((i) => ({
    kode: i.kode,
    nama: i.nama,
    Berjalan: i.skorBerjalan ?? 0,
    Sebelumnya: i.skorSebelumnya ?? 0,
  }));

  const deltaData = indicators
    .filter((i) => i.perubahan !== null)
    .map((i) => ({
      kode: i.kode,
      perubahan: i.perubahan ?? 0,
      fill: (i.perubahan ?? 0) >= 0 ? COLORS.baik : COLORS.kurang,
    }));

  const budgetChartData = recap.byProgram.slice(0, 6).map((p) => {
    const clean = p.program.replace(/\s+/g, ' ').trim();
    const label =
      clean.length > 26 ? `${clean.slice(0, 25).replace(/\s+\S*$/, '')}…` : clean;
    return { name: label, total: p.total };
  });

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Dashboard Perencanaan Berbasis Data"
        subtitle="Dari Rapor Pendidikan Menjadi Perencanaan dan Penganggaran Sekolah yang Tepat Sasaran."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('rapor')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80 transition-colors whitespace-nowrap"
            >
              <UploadCloud className="w-4 h-4" />
              Unggah Rapor Excel
            </button>
            <button
              type="button"
              onClick={() => onNavigate('analisis')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259] transition-colors whitespace-nowrap"
            >
              Lihat Analisis
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        }
      />

      {isDemoMode && (
        <div className="bg-[#FEF3C7] border border-amber-300/80 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm text-amber-950">
          <p>
            <strong>Data Awal Siap Disesuaikan:</strong> Ruang kerja Anda saat ini memuat contoh{' '}
            <span className="font-semibold">{school.nama}</span>. Unggah file Rapor Pendidikan
            Anda atau sesuaikan identitas sekolah—seluruh perubahan tersimpan otomatis di akun Google Anda.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('sekolah')}
            className="text-xs font-bold text-[#3B1E7A] underline hover:text-[#281259] whitespace-nowrap self-start sm:self-center"
          >
            Ubah Identitas
          </button>
        </div>
      )}

      {/* A. Identitas Sekolah Ringkas */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {school.logoUrl ? (
            <img
              src={school.logoUrl}
              alt={`Logo ${school.nama}`}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0 bg-white"
            />
          ) : (
            <div className="w-14 h-14 rounded-xl bg-[#EDE9FE] text-[#3B1E7A] flex items-center justify-center font-bold text-lg shrink-0">
              {school.nama.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#0F172A] truncate">{school.nama}</h2>
            <p className="text-xs sm:text-sm text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
              <span className="font-mono tabular-nums">NPSN {school.npsn || '—'}</span>
              <span aria-hidden="true">·</span>
              <span>{school.jenjang} ({school.status})</span>
              <span aria-hidden="true">·</span>
              <span>{school.kabupaten}, {school.provinsi}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm shrink-0">
          <div>
            <div className="text-xs text-slate-500">Tahun Anggaran</div>
            <div className="font-bold text-[#3B1E7A] font-mono tabular-nums">
              {data.period.tahunAnggaran}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Periode RKJM</div>
            <div className="font-bold text-[#0F172A] font-mono tabular-nums">
              {data.period.rkjmYears[0]}–{data.period.rkjmYears[3]}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Kelengkapan</div>
            <div className="font-bold text-[#0F172A] font-mono tabular-nums">
              {completedCount}/{checklist.length} modul
            </div>
          </div>
        </div>
      </div>

      {/* B. Ringkasan Capaian Rapor Pendidikan */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        <StatCard label="Indikator Dianalisis" value={indicators.length} tone="purple" />
        <StatCard label="Kategori Baik" value={countBaik} tone="green" />
        <StatCard label="Kategori Sedang" value={countSedang} tone="gold" />
        <StatCard label="Kategori Kurang" value={countKurang} tone="red" />
        <StatCard label="Mengalami Kenaikan" value={countNaik} tone="green" />
        <StatCard label="Mengalami Penurunan" value={countTurun} tone="red" />
        <StatCard label="Indikator Prioritas" value={countPrioritas} tone="purple" />
      </div>

      {/* C. Grafik Utama */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0F172A]">
            Perbandingan Skor Tahun Berjalan vs Tahun Sebelumnya
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Menampilkan hingga 8 indikator utama hasil pembacaan Rapor Pendidikan.
          </p>
          <div className="h-64 w-full">
            {comparisonData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="kode" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} domain={[0, 100]} />
                  <Tooltip
                    formatter={(val: unknown) => [Number(val).toFixed(1), 'Skor']}
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #E2E8F0',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Sebelumnya" fill="#C4B5FD" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Berjalan" fill="#3B1E7A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Belum ada data indikator untuk ditampilkan.
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0F172A]">Sebaran Capaian Indikator</h3>
          <p className="text-xs text-slate-500 mb-4">Berdasarkan label kategori resmi sumber data.</p>
          <div className="h-64 w-full">
            {kategoriChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={kategoriChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {kategoriChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Belum ada data kategori.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Grafik Perubahan Skor & Distribusi Anggaran */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0F172A]">
            Peningkatan dan Penurunan Skor Antarperiode
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Selisih = Skor Tahun Berjalan − Skor Tahun Sebelumnya.
          </p>
          <div className="h-56 w-full">
            {deltaData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deltaData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="kode" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip
                    formatter={(val: unknown) => [
                      `${Number(val) > 0 ? '+' : ''}${Number(val).toFixed(2)}`,
                      'Perubahan',
                    ]}
                    contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                  />
                  <Bar dataKey="perubahan" radius={[4, 4, 0, 0]}>
                    {deltaData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Data perbandingan tahun sebelumnya belum tersedia.
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0F172A]">Distribusi Anggaran per Program</h3>
          <p className="text-xs text-slate-500 mb-4">
            Berdasarkan rincian belanja Lembar Kerja ARKAS aktif.
          </p>
          <div className="h-56 w-full">
            {budgetChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={budgetChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => `${Math.round(Number(v) / 1000000)}jt`}
                    tick={{ fontSize: 11, fill: '#475569' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={165}
                    tick={{ fontSize: 11, fill: '#334155' }}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [formatRupiah(Number(val)), 'Anggaran']}
                    contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                  />
                  <Bar dataKey="total" fill="#6D28D9" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Belum ada rincian belanja ARKAS.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* D & E. Ringkasan Perencanaan & Anggaran */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0F172A] mb-4">Ringkasan Perencanaan</h3>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
            <div className="border-b border-slate-100 pb-2.5">
              <dt className="text-xs text-slate-500">Masalah Teridentifikasi</dt>
              <dd className="text-lg font-bold text-[#0F172A] tabular-nums mt-0.5">
                {indicators.filter((i) => i.kategori === 'Kurang' || i.kategori === 'Sedang').length}
              </dd>
            </div>
            <div className="border-b border-slate-100 pb-2.5">
              <dt className="text-xs text-slate-500">Akar Masalah (Perlu Verifikasi)</dt>
              <dd className="text-lg font-bold text-[#0F172A] tabular-nums mt-0.5">
                {indicators.filter((i) => i.akarMasalahDugaan.includes('Verifikasi')).length}
              </dd>
            </div>
            <div className="border-b border-slate-100 pb-2.5">
              <dt className="text-xs text-slate-500">Rekomendasi Pembenahan</dt>
              <dd className="text-lg font-bold text-[#0F172A] tabular-nums mt-0.5">
                {indicators.filter((i) => i.rekomendasiPembenahan.trim().length > 0).length}
              </dd>
            </div>
            <div className="border-b border-slate-100 pb-2.5">
              <dt className="text-xs text-slate-500">Program RKJM (4 Tahun)</dt>
              <dd className="text-lg font-bold text-[#3B1E7A] tabular-nums mt-0.5">
                {data.rkjm.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Kegiatan RKT / RKJP</dt>
              <dd className="text-lg font-bold text-[#3B1E7A] tabular-nums mt-0.5">
                {data.rkt.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Rincian Terhubung ARKAS</dt>
              <dd className="text-lg font-bold text-[#B45309] tabular-nums mt-0.5">
                {data.arkas.length}
              </dd>
            </div>
          </dl>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A] mb-4">Ringkasan Anggaran</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
              <div>
                <div className="text-xs text-slate-500">Pagu Anggaran</div>
                <div className="text-base font-bold text-[#0F172A] font-mono tabular-nums mt-0.5">
                  {formatRupiah(data.period.paguAnggaran)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Direncanakan</div>
                <div className="text-base font-bold text-[#3B1E7A] font-mono tabular-nums mt-0.5">
                  {formatRupiah(recap.totalAnggaran)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Sisa Pagu</div>
                <div
                  className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                    recap.sisaPagu < 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {formatRupiah(recap.sisaPagu)}
                </div>
              </div>
            </div>
            <div className="mb-4">
              <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
                <span>Tingkat Pemanfaatan Pagu</span>
                <span className="font-mono font-semibold tabular-nums">{recap.persenSerapan}%</span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    recap.persenSerapan > 100 ? 'bg-red-600' : 'bg-[#6D28D9]'
                  }`}
                  style={{ width: `${Math.min(100, recap.persenSerapan)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <div className="text-xs font-semibold text-slate-600 mb-2">Per Sumber Dana</div>
            {recap.bySumberDana.length > 0 ? (
              <ul className="space-y-1.5">
                {recap.bySumberDana.map((s) => (
                  <li key={s.sumberDana} className="flex items-center justify-between text-xs">
                    <span className="text-slate-700">{s.sumberDana}</span>
                    <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                      {formatRupiah(s.total)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500">Belum ada sumber dana teralokasi.</p>
            )}
          </div>
        </div>
      </div>

      {/* F. Status Dokumen & Validasi Kelengkapan */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Status Dokumen & Validasi Kelengkapan
            </h3>
            <p className="text-xs text-slate-500">
              Klik baris untuk melengkapi tahapan yang belum selesai.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#3B1E7A] font-mono tabular-nums">
            {completedCount}/{checklist.length} Selesai
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 pr-4">Tahapan / Dokumen</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Keterangan</th>
                <th className="py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {checklist.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 pr-4 font-semibold text-[#0F172A] whitespace-nowrap">
                    {item.label}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <DocStatusText status={item.status} />
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600">{item.hint}</td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onNavigate(item.section)}
                      className="text-xs font-semibold text-[#6D28D9] hover:text-[#3B1E7A] underline"
                    >
                      Buka Menu
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
