import React from 'react';
import {
  BarChart3,
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  ShieldCheck,
  Wallet,
} from 'lucide-react';

export function LoginGate({
  onSignIn,
  loading,
  error,
}: {
  onSignIn: () => void;
  loading: boolean;
  error: string;
}) {
  return (
    <div className="min-h-screen bg-[#F8F7FB] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Brand Panel */}
        <div className="md:col-span-5 bg-gradient-to-br from-[#281259] via-[#3B1E7A] to-[#4C1D95] text-white p-8 sm:p-9 flex flex-col justify-between">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#EAB308] text-[#1E103D] flex items-center justify-center shadow-sm shrink-0">
                <BarChart3 className="w-6 h-6" />
              </div>
              <div>
                <div className="text-lg font-extrabold tracking-tight leading-tight">
                  ASKIA PBD
                </div>
                <div className="text-xs text-purple-200">
                  Perencanaan Berbasis Data
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h1 className="text-xl sm:text-2xl font-bold leading-snug">
                Dari Rapor Pendidikan Menjadi Perencanaan dan Penganggaran Sekolah yang Tepat Sasaran.
              </h1>
              <p className="text-sm text-purple-100/90 leading-relaxed">
                Satu portal terintegrasi bagi Kepala Sekolah, Tim Pengembang Sekolah, Operator, dan Pengelola ARKAS untuk menyusun RKJM, RKT/RKJP, hingga Dokumen PBD siap cetak.
              </p>
            </div>
          </div>

          <ul className="mt-8 space-y-2.5 text-xs text-purple-100/95 border-t border-white/15 pt-5">
            <li className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-4 h-4 text-[#EAB308] shrink-0" />
              <span>Analisis otomatis Excel Rapor Pendidikan</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#EAB308] shrink-0" />
              <span>Prioritas Pembenahan, RKJM 4 Tahun &amp; RKT/RKJP</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Wallet className="w-4 h-4 text-[#EAB308] shrink-0" />
              <span>Lembar Kerja ARKAS &amp; ekspor Excel, Word, PDF</span>
            </li>
          </ul>
        </div>

        {/* Right Sign-In Panel */}
        <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
          <div className="max-w-md mx-auto w-full space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B1E7A]">
                <Lock className="w-3.5 h-3.5" />
                Akses Portal Terlindungi
              </div>
              <h2 className="text-2xl font-bold text-[#0F172A]">
                Masuk ke Akun Sekolah Anda
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Setiap pengguna wajib masuk dengan akun Google agar data identitas sekolah, unggahan Rapor Pendidikan, dan hasil perencanaan tersimpan aman serta tetap tersedia saat halaman dimuat ulang.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs sm:text-sm text-red-800 leading-relaxed"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={onSignIn}
              className="w-full inline-flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl bg-[#3B1E7A] text-white text-sm font-semibold hover:bg-[#281259] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9] disabled:opacity-60 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
              </span>
              {loading ? 'Menghubungkan ke Google…' : 'Masuk dengan Akun Google'}
            </button>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-2.5 text-xs text-slate-600">
              <ShieldCheck className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
              <p className="leading-relaxed">
                Seluruh perubahan data yang Anda lakukan akan disimpan otomatis ke penyimpanan cloud yang terhubung khusus dengan akun Google Anda.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
