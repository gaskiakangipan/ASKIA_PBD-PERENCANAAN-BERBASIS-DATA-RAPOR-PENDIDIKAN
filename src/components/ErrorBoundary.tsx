import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi kesalahan pada tampilan aplikasi.',
    };
  }

  override componentDidCatch(error: Error) {
    console.error('ASKIA PBD ErrorBoundary:', error);
  }

  override render() {
    if (this.state.hasError) {
      let friendly = this.state.errorMessage;
      if (friendly.includes('Missing or insufficient permissions')) {
        friendly =
          'Akses data Firestore ditolak. Pastikan Anda sudah masuk menggunakan akun Google terverifikasi yang memiliki izin pada sekolah ini.';
      }
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F7FB] p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-red-50 text-red-700 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-[#0F172A] mb-2">Terjadi Gangguan Aplikasi</h2>
            <p className="text-sm text-slate-600 mb-5 leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#3B1E7A] text-white text-sm font-semibold rounded-lg hover:bg-[#281259] transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
