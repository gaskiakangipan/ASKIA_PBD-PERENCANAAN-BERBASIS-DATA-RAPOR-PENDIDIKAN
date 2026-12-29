import React, { useState } from 'react';
import { FileText, Printer, Save, Sparkles } from 'lucide-react';
import type {
  DocumentNarratives,
  DocumentSettings,
  PeriodData,
  SchoolIdentity,
} from '../../types/pbd';
import { buildArkasRecap, formatNumberId, formatRupiah } from '../../lib/pbdLogic';
import { postAiJson, truncateText } from '../../lib/aiClient';
import { exportFullPbdDocx } from '../../lib/exportWord';
import { SectionHeader } from '../SharedUI';

export function DokumenPbdView({
  school,
  data,
  onSaveDocumentMeta,
}: {
  school: SchoolIdentity;
  data: PeriodData;
  onSaveDocumentMeta: (settings: DocumentSettings, narratives: DocumentNarratives) => void;
}) {
  const [settings, setSettings] = useState<DocumentSettings>(data.period.docSettings);
  const [narratives, setNarratives] = useState<DocumentNarratives>(data.period.docNarratives);
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [aiLoading, setAiLoading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const recap = buildArkasRecap(data.arkas, data.period.paguAnggaran);

  const handleDraftAi = async () => {
    setAiLoading(true);
    setErrorMsg('');
    setFeedback('');
    try {
      const result = await postAiJson<Partial<DocumentNarratives>>(
        '/api/ai/draft-pbd-narrative',
        {
          schoolName: truncateText(school.nama, 240) || 'Satuan Pendidikan',
          jenjang: truncateText(school.jenjang, 60) || 'Umum',
          periodeLabel: truncateText(data.period.label, 160) || data.period.label,
          totalIndikator: data.indicators.length,
          jumlahBaik: data.indicators.filter((i) => i.kategori === 'Baik').length,
          jumlahSedang: data.indicators.filter((i) => i.kategori === 'Sedang').length,
          jumlahKurang: data.indicators.filter((i) => i.kategori === 'Kurang').length,
          jumlahPrioritas: data.priorities.length,
          totalAnggaran: recap.totalAnggaran,
          topPriorityNames: data.priorities
            .slice(0, 6)
            .map((p) => truncateText(`${p.kode} ${p.nama}`, 260) || p.kode),
        },
        { timeoutMs: 65000 },
      );
      if (!result.ok || !result.data) {
        setErrorMsg(result.error || 'Gagal menyusun draf narasi AI.');
        return;
      }
      const json = result.data;
      const nextNarratives: DocumentNarratives = {
        kataPengantar: json.kataPengantar || narratives.kataPengantar,
        pendahuluan: json.pendahuluan || narratives.pendahuluan,
        gambaranUmum: json.gambaranUmum || narratives.gambaranUmum,
        rencanaTindakLanjut: json.rencanaTindakLanjut || narratives.rencanaTindakLanjut,
        monitoringEvaluasi: json.monitoringEvaluasi || narratives.monitoringEvaluasi,
        penutup: json.penutup || narratives.penutup,
      };
      setNarratives(nextNarratives);
      onSaveDocumentMeta(settings, nextNarratives);
      setFeedback('Draf narasi formal Dokumen PBD berhasil diperbarui.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <SectionHeader
          title="Dokumen Perencanaan Berbasis Data (PBD)"
          subtitle="Susunan dokumen formal A4 (Sampul s.d. Lembar Pengesahan) siap cetak PDF maupun ekspor Word yang dapat diedit."
          actions={
            <>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleDraftAi()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1E103D] bg-[#EAB308] rounded-lg hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiLoading ? 'Menyusun…' : 'Susun Narasi AI'}
              </button>
              <button
                type="button"
                onClick={() => void exportFullPbdDocx(school, data)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#3B1E7A] bg-[#EDE9FE] rounded-lg hover:bg-purple-200/80 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Unduh Word (.docx)
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259] whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Cetak / PDF A4
              </button>
            </>
          }
        />

        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('preview')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'preview' ? 'bg-white text-[#3B1E7A] shadow-sm' : 'text-slate-600'
              }`}
            >
              Preview A4
            </button>
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'edit' ? 'bg-white text-[#3B1E7A] shadow-sm' : 'text-slate-600'
              }`}
            >
              Pengaturan &amp; Narasi
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-800">
            {errorMsg}
          </div>
        )}
        {feedback && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm text-emerald-800">
            {feedback}
          </div>
        )}
      </div>

      {mode === 'edit' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 no-print">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F172A]">Pengaturan Lembar Pengesahan & Narasi</h3>
            <button
              type="button"
              onClick={() => {
                onSaveDocumentMeta(settings, narratives);
                setFeedback('Pengaturan dan narasi Dokumen PBD tersimpan.');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3B1E7A] text-white text-sm font-semibold rounded-lg hover:bg-[#281259]"
            >
              <Save className="w-4 h-4" />
              Simpan Narasi
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Penyusun</label>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                value={settings.namaPenyusun}
                onChange={(e) => setSettings({ ...settings, namaPenyusun: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kepala Sekolah</label>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                value={settings.namaKepalaSekolah}
                onChange={(e) => setSettings({ ...settings, namaKepalaSekolah: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIP Kepala Sekolah</label>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                value={settings.nipKepalaSekolah}
                onChange={(e) => setSettings({ ...settings, nipKepalaSekolah: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tempat Penetapan</label>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                value={settings.tempat}
                onChange={(e) => setSettings({ ...settings, tempat: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal</label>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                value={settings.tanggal}
                onChange={(e) => setSettings({ ...settings, tanggal: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Perencanaan</label>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                value={settings.tahunPerencanaan}
                onChange={(e) => setSettings({ ...settings, tahunPerencanaan: e.target.value })}
              />
            </div>
          </div>

          {(
            [
              { key: 'kataPengantar', label: 'Kata Pengantar' },
              { key: 'pendahuluan', label: 'Pendahuluan' },
              { key: 'gambaranUmum', label: 'Gambaran Umum Kondisi Sekolah' },
              { key: 'rencanaTindakLanjut', label: 'Rencana Tindak Lanjut' },
              { key: 'monitoringEvaluasi', label: 'Monitoring dan Evaluasi' },
              { key: 'penutup', label: 'Penutup' },
            ] as const
          ).map((f) => (
            <div key={f.key}>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{f.label}</label>
              <textarea
                rows={3}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm leading-relaxed"
                value={narratives[f.key]}
                onChange={(e) => setNarratives({ ...narratives, [f.key]: e.target.value })}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="print-document bg-white border border-slate-200 rounded-xl shadow-sm max-w-[210mm] mx-auto p-8 sm:p-12 space-y-8 text-[#0F172A]">
          {/* A. Sampul */}
          <section className="text-center py-10 border-b-2 border-[#3B1E7A] space-y-5 print-avoid-break">
            {school.logoUrl && (
              <img
                src={school.logoUrl}
                alt={`Logo ${school.nama}`}
                referrerPolicy="no-referrer"
                className="w-24 h-24 rounded-full object-cover mx-auto border border-slate-200"
              />
            )}
            <div className="space-y-1">
              <p className="text-xs font-semibold tracking-wider text-[#3B1E7A]">
                DOKUMEN PERENCANAAN BERBASIS DATA (PBD)
              </p>
              <h2 className="text-2xl font-bold text-[#0F172A]">{school.nama}</h2>
              <p className="text-sm text-slate-600 font-mono">
                NPSN: {school.npsn} · Jenjang {school.jenjang} ({school.status})
              </p>
            </div>
            <p className="text-sm font-semibold text-slate-800">
              Periode Perencanaan {settings.tahunPerencanaan || data.period.label} · Tahun Anggaran{' '}
              {data.period.tahunAnggaran}
            </p>
            <p className="text-xs text-slate-600">
              {school.alamat}, {school.desa}, Kec. {school.kecamatan}, {school.kabupaten},{' '}
              {school.provinsi} {school.kodePos}
            </p>
          </section>

          {/* B. Identitas */}
          <section className="space-y-3 print-avoid-break">
            <h3 className="text-base font-bold text-[#281259] border-b border-slate-200 pb-1">
              A. Identitas Satuan Pendidikan
            </h3>
            <table className="w-full text-xs border border-slate-300">
              <tbody className="divide-y divide-slate-200">
                {[
                  ['Nama Satuan Pendidikan', school.nama],
                  ['NPSN / NSS', `${school.npsn} / ${school.nss || '—'}`],
                  ['Jenjang / Status', `${school.jenjang} / ${school.status}`],
                  ['Kepala Sekolah', `${school.kepalaSekolah}${school.nipKepalaSekolah ? ` (NIP: ${school.nipKepalaSekolah})` : ''}`],
                  ['Ketua Tim Pengembang Sekolah', school.ketuaTps || '—'],
                  ['Tahun Pelajaran / Anggaran', `${data.period.tahunPelajaran} / ${data.period.tahunAnggaran}`],
                  ['Pagu Anggaran Tahunan', formatRupiah(data.period.paguAnggaran)],
                ].map(([k, v]) => (
                  <tr key={k}>
                    <td className="px-3 py-2 font-semibold bg-slate-50 w-1/3 border-r border-slate-200">
                      {k}
                    </td>
                    <td className="px-3 py-2">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* C–E. Narasi */}
          {[
            ['B. Kata Pengantar', narratives.kataPengantar],
            ['C. Pendahuluan', narratives.pendahuluan],
            ['D. Gambaran Umum Kondisi Sekolah', narratives.gambaranUmum],
          ].map(([title, body]) => (
            <section key={title} className="space-y-2 print-avoid-break">
              <h3 className="text-base font-bold text-[#281259] border-b border-slate-200 pb-1">
                {title}
              </h3>
              <p className="text-sm leading-relaxed text-justify whitespace-pre-line">
                {body || '—'}
              </p>
            </section>
          ))}

          {/* F. Analisis Rapor Pendidikan */}
          <section className="space-y-2">
            <h3 className="text-base font-bold text-[#281259] border-b border-slate-200 pb-1">
              E. Ringkasan Analisis Rapor Pendidikan
            </h3>
            <table className="w-full text-[11px] border border-slate-300">
              <thead className="bg-[#3B1E7A] text-white">
                <tr>
                  <th className="p-2 text-left">Kode</th>
                  <th className="p-2 text-left">Indikator</th>
                  <th className="p-2 text-left">Capaian</th>
                  <th className="p-2 text-right">Berjalan</th>
                  <th className="p-2 text-right">Sebelumnya</th>
                  <th className="p-2 text-left">Tren</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.indicators.map((ind) => (
                  <tr key={ind.id}>
                    <td className="p-2 font-mono">{ind.kode}</td>
                    <td className="p-2">{ind.nama}</td>
                    <td className="p-2">{ind.kategori}</td>
                    <td className="p-2 text-right font-mono">{formatNumberId(ind.skorBerjalan)}</td>
                    <td className="p-2 text-right font-mono">{formatNumberId(ind.skorSebelumnya)}</td>
                    <td className="p-2">{ind.statusTren}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* G–I. Prioritas */}
          <section className="space-y-2 print-avoid-break">
            <h3 className="text-base font-bold text-[#281259] border-b border-slate-200 pb-1">
              F. Identifikasi Masalah, Akar Masalah & Prioritas Pembenahan
            </h3>
            <table className="w-full text-[11px] border border-slate-300">
              <thead className="bg-[#3B1E7A] text-white">
                <tr>
                  <th className="p-2 text-left">Kode</th>
                  <th className="p-2 text-left">Masalah & Akar Masalah (Verifikasi)</th>
                  <th className="p-2 text-left">Kegiatan Pembenahan</th>
                  <th className="p-2 text-left">Tahun</th>
                  <th className="p-2 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.priorities.map((p) => (
                  <tr key={p.id}>
                    <td className="p-2 font-mono">{p.kode}</td>
                    <td className="p-2">
                      <strong>{p.masalah}</strong>
                      <div className="text-slate-600 mt-0.5">{p.akarMasalah}</div>
                    </td>
                    <td className="p-2">{p.kegiatanPembenahan}</td>
                    <td className="p-2 font-mono">{p.tahunPelaksanaan}</td>
                    <td className="p-2">{p.statusPersetujuan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* K. RKJM */}
          <section className="space-y-2">
            <h3 className="text-base font-bold text-[#281259] border-b border-slate-200 pb-1">
              G. Rencana Kerja Jangka Menengah (RKJM)
            </h3>
            <table className="w-full text-[11px] border border-slate-300">
              <thead className="bg-[#3B1E7A] text-white">
                <tr>
                  <th className="p-2 text-left">Program Strategis</th>
                  <th className="p-2 text-left">Kegiatan</th>
                  <th className="p-2 text-left">Target</th>
                  <th className="p-2 text-left">Tahun</th>
                  <th className="p-2 text-right">Estimasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.rkjm.map((r) => (
                  <tr key={r.id}>
                    <td className="p-2 font-semibold">{r.programStrategis}</td>
                    <td className="p-2">{r.kegiatan}</td>
                    <td className="p-2">{r.target}</td>
                    <td className="p-2 font-mono">{r.tahunPelaksanaan.join(', ')}</td>
                    <td className="p-2 text-right font-mono">{formatRupiah(r.estimasiAnggaran)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* M. Ringkasan ARKAS */}
          <section className="space-y-2 print-avoid-break">
            <h3 className="text-base font-bold text-[#281259] border-b border-slate-200 pb-1">
              H. Rencana Anggaran (Lembar Kerja ARKAS)
            </h3>
            <p className="text-xs text-slate-600">
              Total Direncanakan: <strong>{formatRupiah(recap.totalAnggaran)}</strong> · Pagu:{' '}
              <strong>{formatRupiah(data.period.paguAnggaran)}</strong> · Sisa Pagu:{' '}
              <strong>{formatRupiah(recap.sisaPagu)}</strong>
            </p>
            <table className="w-full text-[11px] border border-slate-300">
              <thead className="bg-[#3B1E7A] text-white">
                <tr>
                  <th className="p-2 text-left">Program</th>
                  <th className="p-2 text-left">Uraian Belanja</th>
                  <th className="p-2 text-right">Jumlah</th>
                  <th className="p-2 text-left">Sumber Dana</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.arkas.map((a) => (
                  <tr key={a.id}>
                    <td className="p-2">{a.program}</td>
                    <td className="p-2">{a.uraianBelanja}</td>
                    <td className="p-2 text-right font-mono">{formatRupiah(a.volume * a.hargaSatuan)}</td>
                    <td className="p-2">{a.sumberDana}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* N–P. Penutup */}
          {[
            ['I. Rencana Tindak Lanjut', narratives.rencanaTindakLanjut],
            ['J. Monitoring dan Evaluasi', narratives.monitoringEvaluasi],
            ['K. Penutup', narratives.penutup],
          ].map(([title, body]) => (
            <section key={title} className="space-y-2 print-avoid-break">
              <h3 className="text-base font-bold text-[#281259] border-b border-slate-200 pb-1">
                {title}
              </h3>
              <p className="text-sm leading-relaxed text-justify whitespace-pre-line">
                {body || '—'}
              </p>
            </section>
          ))}

          {/* Q. Lembar Pengesahan */}
          <section className="pt-8 print-avoid-break">
            <h3 className="text-base font-bold text-[#281259] border-b border-slate-200 pb-1 mb-6">
              L. Lembar Pengesahan
            </h3>
            <p className="text-sm text-center mb-8">
              Ditetapkan di {settings.tempat || school.kabupaten}, tanggal {settings.tanggal || '—'}.
            </p>
            <div className="grid grid-cols-2 gap-10 text-center text-sm">
              <div>
                <p>Mengetahui,</p>
                <p className="font-semibold">Kepala Sekolah</p>
                <div className="h-20" />
                <p className="font-bold underline">
                  {settings.namaKepalaSekolah || school.kepalaSekolah || '____________________'}
                </p>
                <p className="text-xs font-mono text-slate-600">
                  NIP. {settings.nipKepalaSekolah || school.nipKepalaSekolah || '—'}
                </p>
              </div>
              <div>
                <p>Penyusun,</p>
                <p className="font-semibold">Ketua Tim Pengembang Sekolah</p>
                <div className="h-20" />
                <p className="font-bold underline">
                  {settings.namaPenyusun || school.ketuaTps || '____________________'}
                </p>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
