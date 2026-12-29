import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Cloud,
  LogIn,
  LogOut,
  Menu,
  Save,
} from 'lucide-react';
import type {
  ActivityLog,
  ArkasItem,
  ArkasReferenceItem,
  DocumentNarratives,
  DocumentSettings,
  NavSection,
  PeriodData,
  PlanningPeriod,
  PriorityItem,
  RaporIndicator,
  RkjmProgram,
  RktActivity,
  SchoolIdentity,
  UploadRecord,
} from './types/pbd';
import {
  auth,
  googleProvider,
  testFirestoreConnection,
} from './lib/firebase';
import {
  deletePeriodFromCloud,
  ensureUserProfile,
  loadFullPeriodData,
  loadSchoolPeriods,
  loadUserSchools,
  saveFullPeriodSnapshot,
} from './lib/firestoreRepo';
import {
  createEmptyPeriodData,
  createSamplePeriodData,
  createSampleSchool,
} from './lib/seedData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/views/DashboardView';
import { SchoolDataView } from './components/views/SchoolDataView';
import { RaporUploadView } from './components/views/RaporUploadView';
import { AnalysisView } from './components/views/AnalysisView';
import { PrioritiesView } from './components/views/PrioritiesView';
import { RkjmView } from './components/views/RkjmView';
import { RktView } from './components/views/RktView';
import { ArkasView } from './components/views/ArkasView';
import { DokumenPbdView } from './components/views/DokumenPbdView';
import {
  DownloadCenterView,
  HelpCenterView,
  LaporanPbdView,
  PeriodArchiveView,
} from './components/views/LaporanDownloadViews';

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  sekolah: 'Data Sekolah',
  rapor: 'Rapor Pendidikan',
  analisis: 'Analisis Rapor',
  prioritas: 'Prioritas Pembenahan',
  rkjm: 'RKJM (4 Tahun)',
  rkt: 'RKT / RKJP',
  arkas: 'Lembar Kerja ARKAS',
  dokumen: 'Dokumen PBD',
  laporan: 'Laporan PBD',
  download: 'Download Hasil',
  periode: 'Periode & Arsip',
  bantuan: 'Pusat Bantuan',
};

function AppContent() {
  const [section, setSection] = useState<NavSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [savingCloud, setSavingCloud] = useState(false);
  const [toast, setToast] = useState<string>('');
  const [isDemoMode, setIsDemoMode] = useState(true);

  const [school, setSchool] = useState<SchoolIdentity>(() => createSampleSchool());
  const [periods, setPeriods] = useState<PeriodData[]>(() => [createSamplePeriodData()]);
  const [activePeriodId, setActivePeriodId] = useState<string>('period-2027-2030');

  const activeData = periods.find((p) => p.period.id === activePeriodId) || periods[0];

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3500);
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setIsDemoMode(true);
        return;
      }
      setCloudLoading(true);
      try {
        await ensureUserProfile(
          nextUser.uid,
          nextUser.displayName || 'Pengguna ASKIA',
          nextUser.email || '',
        );
        const existingSchools = await loadUserSchools(nextUser.uid);
        if (existingSchools.length > 0) {
          const loadedSchool = existingSchools[0];
          const periodMetas = await loadSchoolPeriods(nextUser.uid, loadedSchool.id);
          if (periodMetas.length > 0) {
            const loadedPeriods = await Promise.all(
              periodMetas.map((pm) => loadFullPeriodData(nextUser.uid, loadedSchool.id, pm)),
            );
            setSchool(loadedSchool);
            setPeriods(loadedPeriods);
            setActivePeriodId(loadedPeriods[0].period.id);
            setIsDemoMode(false);
            showToast('Data sekolah berhasil dimuat dari cloud.');
          } else {
            const emptyP = createEmptyPeriodData(
              nextUser.uid,
              loadedSchool.id,
              loadedSchool.nama,
              2027,
            );
            setSchool(loadedSchool);
            setPeriods([emptyP]);
            setActivePeriodId(emptyP.period.id);
            setIsDemoMode(false);
          }
        } else {
          // Keep rich sample data visible until user explicitly clicks Simpan ke Cloud
          setIsDemoMode(true);
        }
      } catch (err) {
        console.error('Cloud load error:', err);
        showToast('Gagal memuat data cloud. Periksa izin akun Google Anda.');
      } finally {
        setCloudLoading(false);
      }
    });
    return unsub;
  }, [showToast]);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Sign in failed:', err);
      showToast('Gagal masuk dengan Google. Coba lagi.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast('Anda telah keluar. Kembali ke mode pratinjau data contoh.');
  };

  const handleSaveToCloud = async () => {
    if (!user) {
      showToast('Silakan masuk dengan Google terlebih dahulu untuk menyimpan ke cloud.');
      return;
    }
    setSavingCloud(true);
    try {
      const targetSchoolId = school.ownerId === user.uid ? school.id : `school-${user.uid.slice(0, 12)}`;
      const schoolPayload: SchoolIdentity = {
        ...school,
        id: targetSchoolId,
        ownerId: user.uid,
      };
      const periodPayload: PeriodData = {
        ...activeData,
        period: {
          ...activeData.period,
          schoolId: targetSchoolId,
          ownerId: user.uid,
        },
      };
      await saveFullPeriodSnapshot(user.uid, schoolPayload, periodPayload);
      setSchool(schoolPayload);
      setPeriods((prev) =>
        prev.map((p) => (p.period.id === activeData.period.id ? periodPayload : p)),
      );
      setIsDemoMode(false);
      showToast('Seluruh data perencanaan berhasil disimpan permanen ke Firestore.');
    } catch (err) {
      console.error('Save cloud failed:', err);
      showToast('Gagal menyimpan ke cloud. Pastikan email Google sudah terverifikasi.');
    } finally {
      setSavingCloud(false);
    }
  };

  const appendLog = (p: PeriodData, action: string, detail: string): ActivityLog[] => [
    {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      actor: user?.displayName || school.ketuaTps || 'Pengguna',
      action,
      detail,
    },
    ...p.activityLogs,
  ].slice(0, 50);

  const mutateActive = (updater: (cur: PeriodData) => PeriodData) => {
    setPeriods((prev) =>
      prev.map((p) => (p.period.id === activeData.period.id ? updater(p) : p)),
    );
  };

  const handleSaveSchoolAndPeriod = (nextSchool: SchoolIdentity, nextPeriod: PlanningPeriod) => {
    setSchool(nextSchool);
    mutateActive((cur) => ({
      ...cur,
      period: nextPeriod,
      activityLogs: appendLog(cur, 'Perbarui Identitas', `Identitas sekolah ${nextSchool.nama} diperbarui.`),
    }));
    showToast('Data sekolah & periode diperbarui.');
  };

  const handleApplyParsedIndicators = (indicators: RaporIndicator[], uploadRecord: UploadRecord) => {
    mutateActive((cur) => ({
      ...cur,
      indicators,
      lastAnalyzedAt: new Date().toISOString(),
      uploads: [uploadRecord, ...cur.uploads],
      activityLogs: appendLog(
        cur,
        'Unggah & Analisis Rapor',
        `${uploadRecord.fileName} (${indicators.length} indikator valid).`,
      ),
    }));
    showToast(`Berhasil menganalisis ${indicators.length} indikator dari ${uploadRecord.fileName}.`);
  };

  const handleTogglePriority = (indicatorId: string) => {
    mutateActive((cur) => {
      const target = cur.indicators.find((i) => i.id === indicatorId);
      if (!target) return cur;
      const nextIsPrio = !target.isPrioritas;
      const nextIndicators = cur.indicators.map((i) =>
        i.id === indicatorId ? { ...i, isPrioritas: nextIsPrio } : i,
      );
      let nextPriorities = cur.priorities;
      if (nextIsPrio && !cur.priorities.some((p) => p.indicatorId === indicatorId)) {
        const newItem: PriorityItem = {
          id: `prio-${target.id}-${Date.now()}`,
          indicatorId: target.id,
          kode: target.kode,
          nama: target.nama,
          urutan: cur.priorities.length + 1,
          capaianLabel: target.capaianLabel,
          kategori: target.kategori,
          masalah: target.masalahBukti,
          akarMasalah: target.akarMasalahDugaan,
          rekomendasi: target.rekomendasiPembenahan,
          kegiatanPembenahan: target.rekomendasiPembenahan.slice(0, 90),
          sasaran: target.sasaranPerubahan,
          indikatorKeberhasilan: target.indikatorKeberhasilan,
          penanggungJawab: school.ketuaTps || school.kepalaSekolah || 'Tim Pengembang Sekolah',
          tahunPelaksanaan: cur.period.tahunAnggaran,
          catatan: '',
          statusPersetujuan: 'Perlu Ditinjau',
        };
        nextPriorities = [...cur.priorities, newItem];
      } else if (!nextIsPrio) {
        nextPriorities = cur.priorities
          .filter((p) => p.indicatorId !== indicatorId)
          .map((p, idx) => ({ ...p, urutan: idx + 1 }));
      }
      return {
        ...cur,
        indicators: nextIndicators,
        priorities: nextPriorities,
        activityLogs: appendLog(
          cur,
          nextIsPrio ? 'Tambah Prioritas' : 'Hapus Prioritas',
          `${target.kode} ${target.nama}.`,
        ),
      };
    });
  };

  const handleUpdateIndicator = (updated: RaporIndicator) => {
    mutateActive((cur) => ({
      ...cur,
      indicators: cur.indicators.map((i) => (i.id === updated.id ? updated : i)),
      activityLogs: appendLog(cur, 'Sunting Analisis', `Memperbarui rincian ${updated.kode} ${updated.nama}.`),
    }));
    showToast(`Analisis indikator ${updated.kode} tersimpan.`);
  };

  const handleBatchUpdateIndicators = (updatedList: RaporIndicator[]) => {
    mutateActive((cur) => ({
      ...cur,
      indicators: updatedList,
      lastAnalyzedAt: new Date().toISOString(),
      activityLogs: appendLog(cur, 'Analisis Kualitatif AI', 'Memperbarui rumusan masalah & rekomendasi dengan bantuan AI.'),
    }));
  };

  const handleUpdatePriority = (updated: PriorityItem) => {
    mutateActive((cur) => ({
      ...cur,
      priorities: cur.priorities.map((p) => (p.id === updated.id ? updated : p)),
      activityLogs: appendLog(cur, 'Perbarui Prioritas', `${updated.kode} (${updated.statusPersetujuan}).`),
    }));
  };

  const handleReorderPriority = (id: string, dir: 'up' | 'down') => {
    mutateActive((cur) => {
      const idx = cur.priorities.findIndex((p) => p.id === id);
      if (idx === -1) return cur;
      const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= cur.priorities.length) return cur;
      const copy = [...cur.priorities];
      [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
      return {
        ...cur,
        priorities: copy.map((p, i) => ({ ...p, urutan: i + 1 })),
      };
    });
  };

  const handleDeletePriority = (id: string) => {
    mutateActive((cur) => {
      const target = cur.priorities.find((p) => p.id === id);
      const nextPrio = cur.priorities
        .filter((p) => p.id !== id)
        .map((p, i) => ({ ...p, urutan: i + 1 }));
      const nextInds = target
        ? cur.indicators.map((i) =>
            i.id === target.indicatorId ? { ...i, isPrioritas: false } : i,
          )
        : cur.indicators;
      return {
        ...cur,
        priorities: nextPrio,
        indicators: nextInds,
      };
    });
  };

  const handleApproveAllPriorities = () => {
    mutateActive((cur) => ({
      ...cur,
      priorities: cur.priorities.map((p) => ({ ...p, statusPersetujuan: 'Disetujui' })),
      activityLogs: appendLog(cur, 'Persetujuan Prioritas', `Menyetujui ${cur.priorities.length} prioritas pembenahan.`),
    }));
    showToast('Seluruh prioritas pembenahan telah disetujui.');
  };

  const handleSaveAllRkjm = (next: RkjmProgram[]) => {
    mutateActive((cur) => ({
      ...cur,
      rkjm: next,
      activityLogs: appendLog(cur, 'Perbarui RKJM', `Jumlah program RKJM: ${next.length}.`),
    }));
  };

  const handleSaveAllRkt = (next: RktActivity[]) => {
    mutateActive((cur) => ({
      ...cur,
      rkt: next,
      activityLogs: appendLog(cur, 'Perbarui RKT/RKJP', `Jumlah kegiatan RKT: ${next.length}.`),
    }));
  };

  const handleSaveAllArkas = (next: ArkasItem[]) => {
    mutateActive((cur) => ({
      ...cur,
      arkas: next,
      activityLogs: appendLog(cur, 'Perbarui ARKAS', `Jumlah rincian belanja ARKAS: ${next.length}.`),
    }));
  };

  const handleSaveDocumentMeta = (settings: DocumentSettings, narratives: DocumentNarratives) => {
    mutateActive((cur) => ({
      ...cur,
      period: { ...cur.period, docSettings: settings, docNarratives: narratives },
      activityLogs: appendLog(cur, 'Perbarui Dokumen PBD', 'Menyimpan narasi dan pengaturan lembar pengesahan.'),
    }));
  };

  const handleCreatePeriod = (tahun: number) => {
    const p = createEmptyPeriodData(user?.uid || 'demo-local', school.id, school.nama, tahun);
    setPeriods((prev) => [p, ...prev]);
    setActivePeriodId(p.period.id);
    showToast(`Periode baru ${p.period.label} berhasil dibuat.`);
  };

  const handleCopyPeriodAsDraft = (sourceId: string, nextTahun: number) => {
    const src = periods.find((p) => p.period.id === sourceId);
    if (!src) return;
    const years = [nextTahun, nextTahun + 1, nextTahun + 2, nextTahun + 3];
    const cloned: PeriodData = {
      ...src,
      period: {
        ...src.period,
        id: `period-${nextTahun}-${Date.now()}`,
        tahunAnggaran: nextTahun,
        rkjmYears: years,
        archived: false,
        label: `Periode ${years[0]}–${years[3]} (Draf TA ${nextTahun})`,
      },
      activityLogs: appendLog(src, 'Salin Periode', `Disalin sebagai draf periode TA ${nextTahun}.`),
    };
    setPeriods((prev) => [cloned, ...prev]);
    setActivePeriodId(cloned.period.id);
    showToast(`Draf periode TA ${nextTahun} berhasil disalin.`);
  };

  const handleDeletePeriod = async (id: string) => {
    if (periods.length <= 1) return;
    if (user && !isDemoMode) {
      try {
        await deletePeriodFromCloud(school.id, id);
      } catch (err) {
        console.error('Delete cloud period failed:', err);
      }
    }
    const remaining = periods.filter((p) => p.period.id !== id);
    setPeriods(remaining);
    if (activePeriodId === id) {
      setActivePeriodId(remaining[0].period.id);
    }
    showToast('Periode telah dihapus.');
  };

  return (
    <div className="min-h-screen flex bg-[#F8F7FB] text-[#0F172A]">
      <Sidebar
        active={section}
        onSelect={setSection}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        schoolName={school.nama}
        npsn={school.npsn}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap">ASKIA PBD</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="font-bold text-[#0F172A] truncate">{SECTION_TITLES[section]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Pilih periode perencanaan aktif"
              className="hidden md:block rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 max-w-[280px] truncate"
              value={activeData.period.id}
              onChange={(e) => setActivePeriodId(e.target.value)}
            >
              {periods.map((p) => (
                <option key={p.period.id} value={p.period.id}>
                  {p.period.label}
                </option>
              ))}
            </select>

            {authReady && user ? (
              <>
                <button
                  type="button"
                  disabled={savingCloud}
                  onClick={() => void handleSaveToCloud()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#3B1E7A] rounded-lg hover:bg-[#281259] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {savingCloud ? <Cloud className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                  {savingCloud ? 'Menyimpan…' : 'Simpan Cloud'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  aria-label="Keluar dari akun Google"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Keluar</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E103D] bg-[#EAB308] rounded-lg hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Masuk Google
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {cloudLoading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              Memuat data sekolah dari cloud…
            </div>
          ) : (
            <>
              {section === 'dashboard' && (
                <DashboardView
                  school={school}
                  data={activeData}
                  onNavigate={setSection}
                  isDemoMode={isDemoMode}
                />
              )}
              {section === 'sekolah' && (
                <SchoolDataView
                  school={school}
                  period={activeData.period}
                  onSaveSchoolAndPeriod={handleSaveSchoolAndPeriod}
                />
              )}
              {section === 'rapor' && (
                <RaporUploadView
                  data={activeData}
                  allPeriods={periods}
                  onApplyParsedIndicators={handleApplyParsedIndicators}
                  onDeleteUpload={(uploadId) =>
                    mutateActive((cur) => ({
                      ...cur,
                      uploads: cur.uploads.filter((u) => u.id !== uploadId),
                    }))
                  }
                  onNavigate={setSection}
                />
              )}
              {section === 'analisis' && (
                <AnalysisView
                  school={school}
                  data={activeData}
                  onTogglePriority={handleTogglePriority}
                  onUpdateIndicator={handleUpdateIndicator}
                  onBatchUpdateIndicators={handleBatchUpdateIndicators}
                />
              )}
              {section === 'prioritas' && (
                <PrioritiesView
                  data={activeData}
                  onUpdatePriority={handleUpdatePriority}
                  onReorderPriority={handleReorderPriority}
                  onDeletePriority={handleDeletePriority}
                  onApproveAll={handleApproveAllPriorities}
                  onNavigate={setSection}
                />
              )}
              {section === 'rkjm' && (
                <RkjmView
                  school={school}
                  data={activeData}
                  onSaveAllRkjm={handleSaveAllRkjm}
                />
              )}
              {section === 'rkt' && (
                <RktView
                  school={school}
                  data={activeData}
                  onSaveAllRkt={handleSaveAllRkt}
                />
              )}
              {section === 'arkas' && (
                <ArkasView
                  school={school}
                  data={activeData}
                  onSaveAllArkas={handleSaveAllArkas}
                  onUpdateArkasRefs={(refs: ArkasReferenceItem[]) =>
                    mutateActive((cur) => ({ ...cur, arkasRefs: refs }))
                  }
                />
              )}
              {section === 'dokumen' && (
                <DokumenPbdView
                  school={school}
                  data={activeData}
                  onSaveDocumentMeta={handleSaveDocumentMeta}
                />
              )}
              {section === 'laporan' && (
                <LaporanPbdView
                  school={school}
                  data={activeData}
                  onNavigate={setSection}
                />
              )}
              {section === 'download' && (
                <DownloadCenterView school={school} data={activeData} />
              )}
              {section === 'periode' && (
                <PeriodArchiveView
                  school={school}
                  periods={periods}
                  activePeriodId={activeData.period.id}
                  onSelectPeriod={(id) => {
                    setActivePeriodId(id);
                    showToast('Periode perencanaan aktif diganti.');
                  }}
                  onCreatePeriod={handleCreatePeriod}
                  onCopyPeriodAsDraft={handleCopyPeriodAsDraft}
                  onToggleArchive={(id) =>
                    setPeriods((prev) =>
                      prev.map((p) =>
                        p.period.id === id
                          ? { ...p, period: { ...p.period, archived: !p.period.archived } }
                          : p,
                      ),
                    )
                  }
                  onDeletePeriod={(id) => void handleDeletePeriod(id)}
                />
              )}
              {section === 'bantuan' && <HelpCenterView />}
            </>
          )}
        </main>
      </div>

      {/* Subtle transient notification toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-[#281259] text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-lg border border-purple-400/30 max-w-sm no-print"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
