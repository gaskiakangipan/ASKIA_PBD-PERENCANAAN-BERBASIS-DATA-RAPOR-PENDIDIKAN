import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  LogOut,
  Menu,
  RefreshCw,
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
  savePeriodMeta,
  saveSchool,
  syncSubCollection,
} from './lib/firestoreRepo';
import {
  createEmptyPeriodData,
  createSamplePeriodData,
  createSampleSchool,
} from './lib/seedData';
import { sanitizeId } from './lib/pbdLogic';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginGate } from './components/LoginGate';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/views/DashboardView';
import { SchoolDataView } from './components/views/SchoolDataView';
import { RaporUploadView } from './components/views/RaporUploadView';
import { RaporMappingView } from './components/views/RaporMappingView';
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
  pemetaan: 'Pemetaan Rapor Pendidikan',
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

type SyncStatus = 'idle' | 'saving' | 'saved' | 'error';

function activePeriodStorageKey(uid: string): string {
  return `askia_pbd_active_period_${uid}`;
}

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-blocked') {
    return 'Jendela login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba kembali.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Proses masuk Google dibatalkan sebelum selesai. Silakan klik tombol masuk kembali.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi internet bermasalah saat menghubungi Google. Periksa jaringan Anda lalu coba lagi.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain aplikasi belum diizinkan pada konfigurasi autentikasi Google.';
  }
  return 'Gagal masuk dengan akun Google. Pastikan pop-up diizinkan lalu coba kembali.';
}

function AppContent() {
  const [section, setSection] = useState<NavSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedMappingUploadId, setSelectedMappingUploadId] = useState<string>('');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudLoadError, setCloudLoadError] = useState('');

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSavedLabel, setLastSavedLabel] = useState('');
  const pendingWritesRef = useRef(0);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());

  const [toast, setToast] = useState<string>('');
  const [school, setSchool] = useState<SchoolIdentity | null>(null);
  const [periods, setPeriods] = useState<PeriodData[]>([]);
  const [activePeriodId, setActivePeriodId] = useState<string>('');

  const schoolRef = useRef<SchoolIdentity | null>(null);
  const periodsRef = useRef<PeriodData[]>([]);
  const activePeriodIdRef = useRef<string>('');

  schoolRef.current = school;
  periodsRef.current = periods;
  activePeriodIdRef.current = activePeriodId;

  const activeData =
    periods.find((p) => p.period.id === activePeriodId) || periods[0] || null;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3800);
  }, []);

  // Warn before closing/reloading tab if a cloud write is still in progress
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingWritesRef.current > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Persist active period preference per signed-in user
  useEffect(() => {
    if (user && activePeriodId) {
      try {
        localStorage.setItem(activePeriodStorageKey(user.uid), activePeriodId);
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [user, activePeriodId]);

  /**
   * Queue Firestore writes sequentially so rapid user edits never overwrite newer state
   * or hit race conditions between create/update.
   */
  const queueCloudWrite = useCallback(
    (task: () => Promise<void>, onSuccessToast?: string) => {
      if (!auth.currentUser) return;
      pendingWritesRef.current += 1;
      setSyncStatus('saving');

      const nextPromise = saveChainRef.current
        .then(async () => {
          await task();
          const timeStr = new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          });
          setLastSavedLabel(timeStr);
          if (onSuccessToast) showToast(onSuccessToast);
        })
        .catch((err) => {
          console.error('Auto-save cloud error:', err);
          setSyncStatus('error');
          showToast('Gagal menyimpan perubahan ke cloud. Klik "Simpan Ulang" di kanan atas.');
        })
        .finally(() => {
          pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
          if (pendingWritesRef.current === 0) {
            setSyncStatus((cur) => (cur === 'error' ? 'error' : 'saved'));
          }
        });

      saveChainRef.current = nextPromise;
    },
    [showToast],
  );

  const loadWorkspaceForUser = useCallback(
    async (signedUser: User) => {
      setCloudLoading(true);
      setCloudLoadError('');
      try {
        await ensureUserProfile(
          signedUser.uid,
          signedUser.displayName || 'Pengguna ASKIA',
          signedUser.email || '',
        );

        const existingSchools = await loadUserSchools(signedUser.uid);

        if (existingSchools.length > 0) {
          const loadedSchool = existingSchools[0];
          const periodEntries = await loadSchoolPeriods(signedUser.uid, loadedSchool.id);

          if (periodEntries.length > 0) {
            const loadedPeriods = await Promise.all(
              periodEntries.map((entry) =>
                loadFullPeriodData(signedUser.uid, loadedSchool.id, entry),
              ),
            );
            loadedPeriods.sort(
              (a, b) =>
                Number(a.period.archived) - Number(b.period.archived) ||
                b.period.tahunAnggaran - a.period.tahunAnggaran,
            );
            let preferredId = loadedPeriods[0].period.id;
            try {
              const savedId = localStorage.getItem(activePeriodStorageKey(signedUser.uid));
              if (savedId && loadedPeriods.some((p) => p.period.id === savedId)) {
                preferredId = savedId;
              }
            } catch {
              // Ignore
            }
            setSchool(loadedSchool);
            setPeriods(loadedPeriods);
            setActivePeriodId(preferredId);
            setSyncStatus('saved');
            setLastSavedLabel(
              new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            );
          } else {
            const emptyP = createEmptyPeriodData(
              signedUser.uid,
              loadedSchool.id,
              loadedSchool.nama,
              2027,
            );
            await saveFullPeriodSnapshot(signedUser.uid, loadedSchool, emptyP);
            setSchool(loadedSchool);
            setPeriods([emptyP]);
            setActivePeriodId(emptyP.period.id);
            setSyncStatus('saved');
          }
        } else {
          // Brand-new Google account: create and immediately persist a starter workspace owned by this user
          const newSchoolId = sanitizeId(`school-${signedUser.uid.slice(0, 12)}`, 'school');
          const initialSchool: SchoolIdentity = {
            ...createSampleSchool(signedUser.uid),
            id: newSchoolId,
            ownerId: signedUser.uid,
            email: signedUser.email || createSampleSchool(signedUser.uid).email,
          };
          const initialPeriod = createSamplePeriodData(signedUser.uid, newSchoolId);
          await saveFullPeriodSnapshot(signedUser.uid, initialSchool, initialPeriod);
          setSchool(initialSchool);
          setPeriods([initialPeriod]);
          setActivePeriodId(initialPeriod.period.id);
          setSyncStatus('saved');
          setLastSavedLabel(
            new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          );
          showToast('Ruang kerja sekolah Anda telah dibuat dan disimpan otomatis ke cloud.');
        }
      } catch (err) {
        console.error('Cloud load error:', err);
        setCloudLoadError(
          'Tidak dapat memuat data sekolah dari cloud saat ini. Pastikan koneksi internet aktif dan email Google terverifikasi.',
        );
      } finally {
        setCloudLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setSchool(null);
        setPeriods([]);
        setActivePeriodId('');
        setSyncStatus('idle');
        setLastSavedLabel('');
        setCloudLoadError('');
        setCloudLoading(false);
        return;
      }
      if (!nextUser.emailVerified) {
        setSchool(null);
        setPeriods([]);
        setActivePeriodId('');
        setCloudLoading(false);
        return;
      }
      void loadWorkspaceForUser(nextUser);
    });
    return unsub;
  }, [loadWorkspaceForUser]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Sign in failed:', err);
      setAuthError(mapAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    // Wait briefly for any queued writes before signing out
    if (pendingWritesRef.current > 0) {
      try {
        await saveChainRef.current;
      } catch {
        // Proceed with sign out
      }
    }
    await signOut(auth);
    setSection('dashboard');
    setMobileNavOpen(false);
  };

  const handleManualSyncAll = () => {
    if (!user || !schoolRef.current || !activeData) return;
    const currentSchool = schoolRef.current;
    const currentActive = activeData;
    queueCloudWrite(
      async () => {
        await saveFullPeriodSnapshot(user.uid, currentSchool, currentActive);
      },
      'Seluruh data periode aktif berhasil disinkronkan ke cloud.',
    );
  };

  const appendLog = (p: PeriodData, action: string, detail: string): ActivityLog[] =>
    [
      {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        actor: user?.displayName || school?.ketuaTps || 'Pengguna',
        action,
        detail,
      },
      ...p.activityLogs,
    ].slice(0, 50);

  const mutateActive = (updater: (cur: PeriodData) => PeriodData): PeriodData | null => {
    const targetId = activePeriodIdRef.current;
    const current = periodsRef.current.find((p) => p.period.id === targetId) || periodsRef.current[0];
    if (!current) return null;
    const updated = updater(current);
    setPeriods((prev) => prev.map((p) => (p.period.id === current.period.id ? updated : p)));
    return updated;
  };

  const handleSaveSchoolAndPeriod = (nextSchool: SchoolIdentity, nextPeriod: PlanningPeriod) => {
    if (!user) return;
    const normalizedSchool: SchoolIdentity = { ...nextSchool, ownerId: user.uid };
    const normalizedPeriod: PlanningPeriod = {
      ...nextPeriod,
      schoolId: normalizedSchool.id,
      ownerId: user.uid,
    };
    setSchool(normalizedSchool);
    const updated = mutateActive((cur) => ({
      ...cur,
      period: normalizedPeriod,
      activityLogs: appendLog(
        cur,
        'Perbarui Identitas',
        `Identitas sekolah ${normalizedSchool.nama} diperbarui.`,
      ),
    }));
    queueCloudWrite(
      async () => {
        const savedSch = await saveSchool(user.uid, normalizedSchool);
        await savePeriodMeta(
          user.uid,
          savedSch.id,
          normalizedPeriod,
          updated?.lastAnalyzedAt ?? null,
        );
        if (updated) {
          await syncSubCollection(
            user.uid,
            savedSch.id,
            normalizedPeriod.id,
            'activityLogs',
            updated.activityLogs,
          );
        }
      },
      'Data sekolah & periode berhasil disimpan permanen.',
    );
  };

  const handleApplyParsedIndicators = (indicators: RaporIndicator[], uploadRecord: UploadRecord) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const analyzedAt = new Date().toISOString();
    const updated = mutateActive((cur) => ({
      ...cur,
      indicators,
      lastAnalyzedAt: analyzedAt,
      uploads: [uploadRecord, ...cur.uploads],
      activityLogs: appendLog(
        cur,
        'Unggah & Analisis Rapor',
        `${uploadRecord.fileName} (${indicators.length} indikator valid).`,
      ),
    }));
    if (!updated) return;
    queueCloudWrite(
      async () => {
        await savePeriodMeta(user.uid, schoolId, updated.period, updated.lastAnalyzedAt);
        await Promise.all([
          syncSubCollection(user.uid, schoolId, updated.period.id, 'indicators', updated.indicators),
          syncSubCollection(user.uid, schoolId, updated.period.id, 'uploads', updated.uploads),
          syncSubCollection(
            user.uid,
            schoolId,
            updated.period.id,
            'activityLogs',
            updated.activityLogs,
          ),
        ]);
      },
      `Berhasil menganalisis & menyimpan ${indicators.length} indikator dari ${uploadRecord.fileName}.`,
    );
  };

  const handleApplyRemappedUpload = (
    updatedRecord: UploadRecord,
    indicators: RaporIndicator[],
  ) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const analyzedAt = new Date().toISOString();
    const updated = mutateActive((cur) => {
      const exists = cur.uploads.some((u) => u.id === updatedRecord.id);
      const nextUploads = exists
        ? cur.uploads.map((u) => (u.id === updatedRecord.id ? updatedRecord : u))
        : [updatedRecord, ...cur.uploads];
      return {
        ...cur,
        indicators,
        lastAnalyzedAt: analyzedAt,
        uploads: nextUploads,
        activityLogs: appendLog(
          cur,
          'Pemetaan Ulang Rapor',
          `${updatedRecord.fileName} (${indicators.length} indikator, status: ${updatedRecord.status}).`,
        ),
      };
    });
    if (!updated) return;
    queueCloudWrite(
      async () => {
        await savePeriodMeta(user.uid, schoolId, updated.period, updated.lastAnalyzedAt);
        await Promise.all([
          syncSubCollection(user.uid, schoolId, updated.period.id, 'indicators', updated.indicators),
          syncSubCollection(user.uid, schoolId, updated.period.id, 'uploads', updated.uploads),
          syncSubCollection(
            user.uid,
            schoolId,
            updated.period.id,
            'activityLogs',
            updated.activityLogs,
          ),
        ]);
      },
      `Pemetaan disimpan (${updatedRecord.status} · ${indicators.length} indikator).`,
    );
  };

  const handleDeleteUpload = (uploadId: string) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => ({
      ...cur,
      uploads: cur.uploads.filter((u) => u.id !== uploadId),
      activityLogs: appendLog(cur, 'Hapus Riwayat Unggahan', `Menghapus arsip unggahan ${uploadId}.`),
    }));
    if (!updated) return;
    queueCloudWrite(async () => {
      await Promise.all([
        syncSubCollection(user.uid, schoolId, updated.period.id, 'uploads', updated.uploads),
        syncSubCollection(
          user.uid,
          schoolId,
          updated.period.id,
          'activityLogs',
          updated.activityLogs,
        ),
      ]);
    });
  };

  const handleTogglePriority = (indicatorId: string) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => {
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
          penanggungJawab: schoolRef.current?.ketuaTps || schoolRef.current?.kepalaSekolah || 'Tim Pengembang Sekolah',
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
    if (!updated) return;
    queueCloudWrite(async () => {
      await Promise.all([
        syncSubCollection(user.uid, schoolId, updated.period.id, 'indicators', updated.indicators),
        syncSubCollection(user.uid, schoolId, updated.period.id, 'priorities', updated.priorities),
        syncSubCollection(
          user.uid,
          schoolId,
          updated.period.id,
          'activityLogs',
          updated.activityLogs,
        ),
      ]);
    });
  };

  const handleUpdateIndicator = (updatedInd: RaporIndicator) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => ({
      ...cur,
      indicators: cur.indicators.map((i) => (i.id === updatedInd.id ? updatedInd : i)),
      activityLogs: appendLog(
        cur,
        'Sunting Analisis',
        `Memperbarui rincian ${updatedInd.kode} ${updatedInd.nama}.`,
      ),
    }));
    if (!updated) return;
    queueCloudWrite(
      async () => {
        await Promise.all([
          syncSubCollection(user.uid, schoolId, updated.period.id, 'indicators', updated.indicators),
          syncSubCollection(
            user.uid,
            schoolId,
            updated.period.id,
            'activityLogs',
            updated.activityLogs,
          ),
        ]);
      },
      `Analisis indikator ${updatedInd.kode} tersimpan.`,
    );
  };

  const handleBatchUpdateIndicators = (updatedList: RaporIndicator[]) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const analyzedAt = new Date().toISOString();
    const updated = mutateActive((cur) => ({
      ...cur,
      indicators: updatedList,
      lastAnalyzedAt: analyzedAt,
      activityLogs: appendLog(
        cur,
        'Analisis Kualitatif AI',
        'Memperbarui rumusan masalah & rekomendasi dengan bantuan AI.',
      ),
    }));
    if (!updated) return;
    queueCloudWrite(async () => {
      await savePeriodMeta(user.uid, schoolId, updated.period, updated.lastAnalyzedAt);
      await Promise.all([
        syncSubCollection(user.uid, schoolId, updated.period.id, 'indicators', updated.indicators),
        syncSubCollection(
          user.uid,
          schoolId,
          updated.period.id,
          'activityLogs',
          updated.activityLogs,
        ),
      ]);
    });
  };

  const handleUpdatePriority = (updatedPrio: PriorityItem) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => ({
      ...cur,
      priorities: cur.priorities.map((p) => (p.id === updatedPrio.id ? updatedPrio : p)),
      activityLogs: appendLog(
        cur,
        'Perbarui Prioritas',
        `${updatedPrio.kode} (${updatedPrio.statusPersetujuan}).`,
      ),
    }));
    if (!updated) return;
    queueCloudWrite(async () => {
      await Promise.all([
        syncSubCollection(user.uid, schoolId, updated.period.id, 'priorities', updated.priorities),
        syncSubCollection(
          user.uid,
          schoolId,
          updated.period.id,
          'activityLogs',
          updated.activityLogs,
        ),
      ]);
    });
  };

  const handleReorderPriority = (id: string, dir: 'up' | 'down') => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => {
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
    if (!updated) return;
    queueCloudWrite(async () => {
      await syncSubCollection(user.uid, schoolId, updated.period.id, 'priorities', updated.priorities);
    });
  };

  const handleDeletePriority = (id: string) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => {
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
        activityLogs: target
          ? appendLog(cur, 'Hapus Prioritas', `${target.kode} ${target.nama}.`)
          : cur.activityLogs,
      };
    });
    if (!updated) return;
    queueCloudWrite(async () => {
      await Promise.all([
        syncSubCollection(user.uid, schoolId, updated.period.id, 'priorities', updated.priorities),
        syncSubCollection(user.uid, schoolId, updated.period.id, 'indicators', updated.indicators),
        syncSubCollection(
          user.uid,
          schoolId,
          updated.period.id,
          'activityLogs',
          updated.activityLogs,
        ),
      ]);
    });
  };

  const handleApproveAllPriorities = () => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => ({
      ...cur,
      priorities: cur.priorities.map((p) => ({ ...p, statusPersetujuan: 'Disetujui' })),
      activityLogs: appendLog(
        cur,
        'Persetujuan Prioritas',
        `Menyetujui ${cur.priorities.length} prioritas pembenahan.`,
      ),
    }));
    if (!updated) return;
    queueCloudWrite(
      async () => {
        await Promise.all([
          syncSubCollection(user.uid, schoolId, updated.period.id, 'priorities', updated.priorities),
          syncSubCollection(
            user.uid,
            schoolId,
            updated.period.id,
            'activityLogs',
            updated.activityLogs,
          ),
        ]);
      },
      'Seluruh prioritas pembenahan telah disetujui dan disimpan.',
    );
  };

  const handleSaveAllRkjm = (next: RkjmProgram[]) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => ({
      ...cur,
      rkjm: next,
      activityLogs: appendLog(cur, 'Perbarui RKJM', `Jumlah program RKJM: ${next.length}.`),
    }));
    if (!updated) return;
    queueCloudWrite(async () => {
      await Promise.all([
        syncSubCollection(user.uid, schoolId, updated.period.id, 'rkjm', updated.rkjm),
        syncSubCollection(
          user.uid,
          schoolId,
          updated.period.id,
          'activityLogs',
          updated.activityLogs,
        ),
      ]);
    });
  };

  const handleSaveAllRkt = (next: RktActivity[]) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => ({
      ...cur,
      rkt: next,
      activityLogs: appendLog(cur, 'Perbarui RKT/RKJP', `Jumlah kegiatan RKT: ${next.length}.`),
    }));
    if (!updated) return;
    queueCloudWrite(async () => {
      await Promise.all([
        syncSubCollection(user.uid, schoolId, updated.period.id, 'rkt', updated.rkt),
        syncSubCollection(
          user.uid,
          schoolId,
          updated.period.id,
          'activityLogs',
          updated.activityLogs,
        ),
      ]);
    });
  };

  const handleSaveAllArkas = (next: ArkasItem[]) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => ({
      ...cur,
      arkas: next,
      activityLogs: appendLog(cur, 'Perbarui ARKAS', `Jumlah rincian belanja ARKAS: ${next.length}.`),
    }));
    if (!updated) return;
    queueCloudWrite(async () => {
      await Promise.all([
        syncSubCollection(user.uid, schoolId, updated.period.id, 'arkas', updated.arkas),
        syncSubCollection(
          user.uid,
          schoolId,
          updated.period.id,
          'activityLogs',
          updated.activityLogs,
        ),
      ]);
    });
  };

  const handleUpdateArkasRefs = (refs: ArkasReferenceItem[]) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => ({
      ...cur,
      arkasRefs: refs,
      activityLogs: appendLog(
        cur,
        'Unggah Referensi ARKAS',
        `Memuat ${refs.length} item referensi ARKAS.`,
      ),
    }));
    if (!updated) return;
    queueCloudWrite(async () => {
      await Promise.all([
        syncSubCollection(user.uid, schoolId, updated.period.id, 'arkasRefs', updated.arkasRefs),
        syncSubCollection(
          user.uid,
          schoolId,
          updated.period.id,
          'activityLogs',
          updated.activityLogs,
        ),
      ]);
    });
  };

  const handleSaveDocumentMeta = (settings: DocumentSettings, narratives: DocumentNarratives) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const updated = mutateActive((cur) => ({
      ...cur,
      period: { ...cur.period, docSettings: settings, docNarratives: narratives },
      activityLogs: appendLog(
        cur,
        'Perbarui Dokumen PBD',
        'Menyimpan narasi dan pengaturan lembar pengesahan.',
      ),
    }));
    if (!updated) return;
    queueCloudWrite(
      async () => {
        await savePeriodMeta(user.uid, schoolId, updated.period, updated.lastAnalyzedAt);
        await syncSubCollection(
          user.uid,
          schoolId,
          updated.period.id,
          'activityLogs',
          updated.activityLogs,
        );
      },
      'Narasi & pengaturan Dokumen PBD tersimpan ke cloud.',
    );
  };

  const handleCreatePeriod = (tahun: number) => {
    if (!user || !schoolRef.current) return;
    const currentSchool = schoolRef.current;
    const p = createEmptyPeriodData(user.uid, currentSchool.id, currentSchool.nama, tahun);
    setPeriods((prev) => [p, ...prev]);
    setActivePeriodId(p.period.id);
    queueCloudWrite(
      async () => {
        await saveFullPeriodSnapshot(user.uid, currentSchool, p);
      },
      `Periode baru ${p.period.label} berhasil dibuat dan disimpan.`,
    );
  };

  const handleCopyPeriodAsDraft = (sourceId: string, nextTahun: number) => {
    if (!user || !schoolRef.current) return;
    const currentSchool = schoolRef.current;
    const src = periodsRef.current.find((p) => p.period.id === sourceId);
    if (!src) return;
    const years = [nextTahun, nextTahun + 1, nextTahun + 2, nextTahun + 3];
    const cloned: PeriodData = {
      ...src,
      period: {
        ...src.period,
        id: `period-${nextTahun}-${Date.now()}`,
        schoolId: currentSchool.id,
        ownerId: user.uid,
        tahunAnggaran: nextTahun,
        rkjmYears: years,
        archived: false,
        label: `Periode ${years[0]}–${years[3]} (Draf TA ${nextTahun})`,
      },
      activityLogs: appendLog(src, 'Salin Periode', `Disalin sebagai draf periode TA ${nextTahun}.`),
    };
    setPeriods((prev) => [cloned, ...prev]);
    setActivePeriodId(cloned.period.id);
    queueCloudWrite(
      async () => {
        await saveFullPeriodSnapshot(user.uid, currentSchool, cloned);
      },
      `Draf periode TA ${nextTahun} berhasil disalin dan disimpan.`,
    );
  };

  const handleToggleArchive = (id: string) => {
    if (!user || !schoolRef.current) return;
    const schoolId = schoolRef.current.id;
    const target = periodsRef.current.find((p) => p.period.id === id);
    if (!target) return;
    const updatedTarget: PeriodData = {
      ...target,
      period: { ...target.period, archived: !target.period.archived },
    };
    setPeriods((prev) => prev.map((p) => (p.period.id === id ? updatedTarget : p)));
    queueCloudWrite(async () => {
      await savePeriodMeta(user.uid, schoolId, updatedTarget.period, updatedTarget.lastAnalyzedAt);
    });
  };

  const handleDeletePeriod = async (id: string) => {
    if (!user || !schoolRef.current || periodsRef.current.length <= 1) return;
    const schoolId = schoolRef.current.id;
    const remaining = periodsRef.current.filter((p) => p.period.id !== id);
    setPeriods(remaining);
    if (activePeriodIdRef.current === id) {
      setActivePeriodId(remaining[0].period.id);
    }
    queueCloudWrite(
      async () => {
        await deletePeriodFromCloud(user.uid, schoolId, id);
      },
      'Periode telah dihapus dari cloud.',
    );
  };

  // --- MANDATORY GOOGLE AUTH GATE ---
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F7FB] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#3B1E7A]/20 border-t-[#3B1E7A] rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-[#281259]">
            Memeriksa sesi akun Google…
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginGate
        onSignIn={() => void handleSignIn()}
        loading={authLoading}
        error={authError}
      />
    );
  }

  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F8F7FB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4 shadow-sm">
          <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-lg font-bold text-[#0F172A]">Verifikasi Email Diperlukan</h1>
          <p className="text-sm text-slate-600">
            Akun Google <span className="font-semibold">{user.email}</span> belum terverifikasi.
            Silakan gunakan akun Google yang terverifikasi untuk mengakses ASKIA PBD.
          </p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#3B1E7A] text-white text-sm font-semibold rounded-lg hover:bg-[#281259]"
          >
            <LogOut className="w-4 h-4" />
            Ganti Akun Google
          </button>
        </div>
      </div>
    );
  }

  const isOnlySampleUpload =
    Boolean(activeData) &&
    activeData.uploads.length === 1 &&
    activeData.uploads[0].id === 'upload-sample-1';

  return (
    <div className="min-h-screen flex bg-[#F8F7FB] text-[#0F172A]">
      <Sidebar
        active={section}
        onSelect={setSection}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        schoolName={school?.nama || 'ASKIA PBD'}
        npsn={school?.npsn || '—'}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 no-print">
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
            {activeData && (
              <select
                aria-label="Pilih periode perencanaan aktif"
                className="hidden md:block rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 max-w-[260px] truncate"
                value={activeData.period.id}
                onChange={(e) => setActivePeriodId(e.target.value)}
              >
                {periods.map((p) => (
                  <option key={p.period.id} value={p.period.id}>
                    {p.period.label}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              disabled={syncStatus === 'saving' || !school || !activeData}
              onClick={handleManualSyncAll}
              title={lastSavedLabel ? `Terakhir tersimpan pukul ${lastSavedLabel}` : 'Sinkronkan semua data ke cloud'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                syncStatus === 'error'
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : syncStatus === 'saved'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                  : 'bg-[#3B1E7A] text-white hover:bg-[#281259]'
              }`}
            >
              {syncStatus === 'saving' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : syncStatus === 'error' ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : syncStatus === 'saved' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Cloud className="w-3.5 h-3.5" />
              )}
              <span>
                {syncStatus === 'saving'
                  ? 'Menyimpan…'
                  : syncStatus === 'error'
                  ? 'Simpan Ulang'
                  : syncStatus === 'saved'
                  ? `Tersimpan${lastSavedLabel ? ` ${lastSavedLabel}` : ''}`
                  : 'Simpan Cloud'}
              </span>
            </button>

            <span
              className="hidden xl:inline text-xs font-medium text-slate-600 max-w-[160px] truncate px-1"
              title={user.email || ''}
            >
              {user.displayName || user.email}
            </span>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Keluar dari akun Google"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {cloudLoading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <div className="w-8 h-8 border-4 border-[#3B1E7A]/20 border-t-[#3B1E7A] rounded-full animate-spin mx-auto" />
              <p className="text-sm font-medium text-slate-600">
                Memuat data sekolah Anda dari cloud…
              </p>
            </div>
          ) : cloudLoadError || !school || !activeData ? (
            <div className="bg-white border border-red-200 rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto">
              <AlertTriangle className="w-8 h-8 text-red-600 mx-auto" />
              <h2 className="text-base font-bold text-[#0F172A]">Gagal Memuat Data Cloud</h2>
              <p className="text-sm text-slate-600">
                {cloudLoadError || 'Data sekolah belum tersedia. Silakan muat ulang.'}
              </p>
              <button
                type="button"
                onClick={() => void loadWorkspaceForUser(user)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#3B1E7A] text-white text-sm font-semibold rounded-lg hover:bg-[#281259]"
              >
                <RefreshCw className="w-4 h-4" />
                Coba Muat Ulang
              </button>
            </div>
          ) : (
            <>
              {section === 'dashboard' && (
                <DashboardView
                  school={school}
                  data={activeData}
                  onNavigate={setSection}
                  isDemoMode={isOnlySampleUpload}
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
                  onDeleteUpload={handleDeleteUpload}
                  onOpenMapping={(uploadId) => {
                    setSelectedMappingUploadId(uploadId);
                    setSection('pemetaan');
                  }}
                  onNavigate={setSection}
                />
              )}
              {section === 'pemetaan' && (
                <RaporMappingView
                  data={activeData}
                  selectedUploadId={selectedMappingUploadId}
                  onSelectUploadId={setSelectedMappingUploadId}
                  onApplyRemappedUpload={handleApplyRemappedUpload}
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
                  onUpdateArkasRefs={handleUpdateArkasRefs}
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
                  onToggleArchive={handleToggleArchive}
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
