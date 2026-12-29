import React, { useEffect, useState } from 'react';
import { Check, Save, Trash2, Upload } from 'lucide-react';
import type { PlanningPeriod, SchoolIdentity } from '../../types/pbd';
import { SectionHeader } from '../SharedUI';

export function SchoolDataView({
  school,
  period,
  onSaveSchoolAndPeriod,
}: {
  school: SchoolIdentity;
  period: PlanningPeriod;
  onSaveSchoolAndPeriod: (nextSchool: SchoolIdentity, nextPeriod: PlanningPeriod) => void;
}) {
  const [form, setForm] = useState<SchoolIdentity>(school);
  const [tahunPelajaran, setTahunPelajaran] = useState(period.tahunPelajaran);
  const [tahunAnggaran, setTahunAnggaran] = useState(period.tahunAnggaran);
  const [paguAnggaran, setPaguAnggaran] = useState(period.paguAnggaran);
  const [rkjmYears, setRkjmYears] = useState<number[]>(
    period.rkjmYears.length === 4 ? period.rkjmYears : [2027, 2028, 2029, 2030],
  );
  const [savedToast, setSavedToast] = useState(false);
  const [logoError, setLogoError] = useState('');

  useEffect(() => {
    setForm(school);
    setTahunPelajaran(period.tahunPelajaran);
    setTahunAnggaran(period.tahunAnggaran);
    setPaguAnggaran(period.paguAnggaran);
    setRkjmYears(period.rkjmYears.length === 4 ? period.rkjmYears : [2027, 2028, 2029, 2030]);
  }, [school, period]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError('');
    if (!file.type.startsWith('image/')) {
      setLogoError('Format file logo harus berupa gambar (PNG, JPG, atau WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError('Ukuran file logo terlalu besar (maks. 5 MB sebelum kompresi otomatis).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const MAX_DIM = 256;
        const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setLogoError('Gagal memproses gambar logo.');
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/png');
        const finalUrl =
          compressed.length <= 280000 ? compressed : canvas.toDataURL('image/jpeg', 0.82);
        if (finalUrl.length > 290000) {
          setLogoError('Gambar logo masih terlalu besar setelah kompresi. Gunakan gambar lebih sederhana.');
          return;
        }
        setForm((prev) => ({ ...prev, logoUrl: finalUrl }));
      };
      img.onerror = () => {
        setLogoError('File gambar logo tidak dapat dibaca.');
      };
      img.src = reader.result;
    };
    reader.onerror = () => setLogoError('Gagal membaca file logo.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sortedYears = rkjmYears.map((y) => Number(y) || 2027);
    onSaveSchoolAndPeriod(form, {
      ...period,
      tahunPelajaran,
      tahunAnggaran: Number(tahunAnggaran) || 2027,
      paguAnggaran: Math.max(0, Number(paguAnggaran) || 0),
      rkjmYears: sortedYears,
      label: `Periode ${sortedYears[0]}–${sortedYears[3]} (TA ${Number(tahunAnggaran) || 2027})`,
      docSettings: {
        ...period.docSettings,
        namaKepalaSekolah: form.kepalaSekolah,
        nipKepalaSekolah: form.nipKepalaSekolah,
        namaPenyusun: period.docSettings.namaPenyusun || form.ketuaTps,
        tempat: period.docSettings.tempat || form.kabupaten,
        tahunPerencanaan: `${sortedYears[0]}–${sortedYears[3]}`,
      },
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 3000);
  };

  const inputCls =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/20 transition-colors';
  const labelCls = 'block text-xs font-semibold text-slate-700 mb-1';

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <SectionHeader
        title="Data Identitas Sekolah"
        subtitle="Seluruh identitas dan pengaturan periode otomatis digunakan pada dokumen hasil ekspor (RKJM, RKT/RKJP, ARKAS, dan Dokumen PBD)."
        actions={
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#3B1E7A] text-white text-sm font-semibold rounded-lg hover:bg-[#281259] transition-colors whitespace-nowrap"
          >
            {savedToast ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {savedToast ? 'Tersimpan' : 'Simpan Data Sekolah'}
          </button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-5 border-b border-slate-100">
          {form.logoUrl ? (
            <img
              src={form.logoUrl}
              alt="Logo sekolah"
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
            />
          ) : (
            <div className="w-20 h-20 rounded-xl bg-[#EDE9FE] text-[#3B1E7A] flex items-center justify-center font-bold text-xl shrink-0">
              {(form.nama || 'SP').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#0F172A]">Logo Satuan Pendidikan</h3>
            <p className="text-xs text-slate-500">
              Format PNG/JPG/WebP (otomatis dikompres agar tersimpan aman di cloud).
            </p>
            {logoError && (
              <p className="text-xs font-medium text-red-700">{logoError}</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#EDE9FE] text-[#3B1E7A] text-xs font-semibold rounded-lg hover:bg-purple-200/80 cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                Unggah Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={handleLogoUpload}
                />
              </label>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, logoUrl: '' }))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Logo
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="sch-nama" className={labelCls}>
              Nama Satuan Pendidikan *
            </label>
            <input
              id="sch-nama"
              required
              className={inputCls}
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sch-npsn" className={labelCls}>
              NPSN *
            </label>
            <input
              id="sch-npsn"
              required
              className={`${inputCls} font-mono tabular-nums`}
              value={form.npsn}
              onChange={(e) => setForm({ ...form, npsn: e.target.value })}
            />
          </div>

          <div>
            <label htmlFor="sch-nss" className={labelCls}>
              NSS (Opsional)
            </label>
            <input
              id="sch-nss"
              className={`${inputCls} font-mono tabular-nums`}
              value={form.nss}
              onChange={(e) => setForm({ ...form, nss: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sch-jenjang" className={labelCls}>
              Jenjang Pendidikan
            </label>
            <select
              id="sch-jenjang"
              className={inputCls}
              value={form.jenjang}
              onChange={(e) =>
                setForm({ ...form, jenjang: e.target.value as SchoolIdentity['jenjang'] })
              }
            >
              <option value="PAUD">PAUD</option>
              <option value="SD/MI">SD/MI</option>
              <option value="SMP/MTs">SMP/MTs</option>
              <option value="SMA/MA">SMA/MA</option>
              <option value="SMK">SMK</option>
              <option value="SLB">SLB</option>
            </select>
          </div>
          <div>
            <label htmlFor="sch-status" className={labelCls}>
              Status Sekolah
            </label>
            <select
              id="sch-status"
              className={inputCls}
              value={form.status}
              onChange={(e) =>
                setForm({ ...form, status: e.target.value as SchoolIdentity['status'] })
              }
            >
              <option value="Negeri">Negeri</option>
              <option value="Swasta">Swasta</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="sch-alamat" className={labelCls}>
              Alamat Jalan
            </label>
            <input
              id="sch-alamat"
              className={inputCls}
              value={form.alamat}
              onChange={(e) => setForm({ ...form, alamat: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sch-desa" className={labelCls}>
              Desa / Kelurahan
            </label>
            <input
              id="sch-desa"
              className={inputCls}
              value={form.desa}
              onChange={(e) => setForm({ ...form, desa: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sch-kec" className={labelCls}>
              Kecamatan
            </label>
            <input
              id="sch-kec"
              className={inputCls}
              value={form.kecamatan}
              onChange={(e) => setForm({ ...form, kecamatan: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sch-kab" className={labelCls}>
              Kabupaten / Kota
            </label>
            <input
              id="sch-kab"
              className={inputCls}
              value={form.kabupaten}
              onChange={(e) => setForm({ ...form, kabupaten: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sch-prov" className={labelCls}>
              Provinsi
            </label>
            <input
              id="sch-prov"
              className={inputCls}
              value={form.provinsi}
              onChange={(e) => setForm({ ...form, provinsi: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sch-pos" className={labelCls}>
              Kode Pos
            </label>
            <input
              id="sch-pos"
              className={`${inputCls} font-mono tabular-nums`}
              value={form.kodePos}
              onChange={(e) => setForm({ ...form, kodePos: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sch-email" className={labelCls}>
              Email Sekolah
            </label>
            <input
              id="sch-email"
              type="email"
              className={inputCls}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sch-telp" className={labelCls}>
              Nomor Telepon
            </label>
            <input
              id="sch-telp"
              className={`${inputCls} font-mono tabular-nums`}
              value={form.telepon}
              onChange={(e) => setForm({ ...form, telepon: e.target.value })}
            />
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <h3 className="text-sm font-bold text-[#0F172A]">Pimpinan & Tim Pengembang Sekolah</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="sch-ks" className={labelCls}>
              Nama Kepala Sekolah *
            </label>
            <input
              id="sch-ks"
              required
              className={inputCls}
              value={form.kepalaSekolah}
              onChange={(e) => setForm({ ...form, kepalaSekolah: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sch-nip" className={labelCls}>
              NIP Kepala Sekolah (Opsional)
            </label>
            <input
              id="sch-nip"
              className={`${inputCls} font-mono tabular-nums`}
              value={form.nipKepalaSekolah}
              onChange={(e) => setForm({ ...form, nipKepalaSekolah: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sch-tps" className={labelCls}>
              Nama Ketua Tim Pengembang Sekolah
            </label>
            <input
              id="sch-tps"
              className={inputCls}
              value={form.ketuaTps}
              onChange={(e) => setForm({ ...form, ketuaTps: e.target.value })}
            />
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A]">
            Pengaturan Tahun Anggaran & Periode 4 Tahun RKJM
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Tentukan rentang empat tahun RKJM dan pagu anggaran tahunan sebagai acuan Lembar Kerja
            ARKAS.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="sch-tapel" className={labelCls}>
              Tahun Pelajaran
            </label>
            <input
              id="sch-tapel"
              className={inputCls}
              value={tahunPelajaran}
              onChange={(e) => setTahunPelajaran(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="sch-ta" className={labelCls}>
              Tahun Anggaran Aktif
            </label>
            <input
              id="sch-ta"
              type="number"
              className={`${inputCls} font-mono tabular-nums`}
              value={tahunAnggaran}
              onChange={(e) => setTahunAnggaran(Number(e.target.value))}
            />
          </div>
          <div>
            <label htmlFor="sch-pagu" className={labelCls}>
              Pagu Anggaran Tahunan (Rp)
            </label>
            <input
              id="sch-pagu"
              type="number"
              min={0}
              className={`${inputCls} font-mono tabular-nums`}
              value={paguAnggaran}
              onChange={(e) => setPaguAnggaran(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx}>
              <label htmlFor={`rkjm-y-${idx}`} className={labelCls}>
                Tahun ke-{idx + 1} RKJM
              </label>
              <input
                id={`rkjm-y-${idx}`}
                type="number"
                className={`${inputCls} font-mono tabular-nums`}
                value={rkjmYears[idx] ?? 2027 + idx}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setRkjmYears((prev) => prev.map((y, i) => (i === idx ? val : y)));
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </form>
  );
}
