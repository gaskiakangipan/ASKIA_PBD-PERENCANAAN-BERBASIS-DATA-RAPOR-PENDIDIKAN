import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  PeriodData,
  PlanningPeriod,
  SchoolIdentity,
  UserRole,
} from '../types/pbd';
import { sanitizeId } from './pbdLogic';

export type SubColName =
  | 'indicators'
  | 'priorities'
  | 'rkjm'
  | 'rkt'
  | 'arkas'
  | 'arkasRefs'
  | 'uploads'
  | 'activityLogs';

const ALL_SUBCOLS: SubColName[] = [
  'indicators',
  'priorities',
  'rkjm',
  'rkt',
  'arkas',
  'arkasRefs',
  'uploads',
  'activityLogs',
];

/**
 * Remove undefined properties recursively because Firestore rejects `undefined` values
 * inside maps/objects/arrays.
 */
function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string,
): Promise<{ role: UserRole; activeSchoolId?: string }> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        role: (data.role as UserRole) || 'kepala_sekolah',
        activeSchoolId: data.activeSchoolId as string | undefined,
      };
    }
    const defaultRole: UserRole = 'kepala_sekolah';
    await setDoc(ref, {
      uid,
      displayName: (displayName || 'Pengguna ASKIA').slice(0, 120),
      email: (email || '').slice(0, 200),
      role: defaultRole,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { role: defaultRole };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserSchools(uid: string): Promise<SchoolIdentity[]> {
  const path = 'schools';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        nama: String(data.nama || ''),
        npsn: String(data.npsn || ''),
        nss: String(data.nss || ''),
        jenjang: (data.jenjang || 'SD/MI') as SchoolIdentity['jenjang'],
        status: (data.status || 'Negeri') as SchoolIdentity['status'],
        alamat: String(data.alamat || ''),
        desa: String(data.desa || ''),
        kecamatan: String(data.kecamatan || ''),
        kabupaten: String(data.kabupaten || ''),
        provinsi: String(data.provinsi || ''),
        kodePos: String(data.kodePos || ''),
        kepalaSekolah: String(data.kepalaSekolah || ''),
        nipKepalaSekolah: String(data.nipKepalaSekolah || ''),
        ketuaTps: String(data.ketuaTps || ''),
        email: String(data.email || ''),
        telepon: String(data.telepon || ''),
        logoUrl: String(data.logoUrl || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSchool(uid: string, school: SchoolIdentity): Promise<SchoolIdentity> {
  const safeId = sanitizeId(school.id || `school-${uid.slice(0, 12)}`, 'school');
  const path = `schools/${safeId}`;
  try {
    const ref = doc(db, 'schools', safeId);
    const snap = await getDoc(ref);
    const safeLogo =
      (school.logoUrl || '').length <= 295000 ? school.logoUrl || '' : '';

    const baseFields = {
      id: safeId,
      ownerId: uid,
      nama: (school.nama || 'Satuan Pendidikan').slice(0, 200),
      npsn: (school.npsn || '').slice(0, 20),
      nss: (school.nss || '').slice(0, 30),
      jenjang: school.jenjang || 'SD/MI',
      status: school.status || 'Negeri',
      alamat: (school.alamat || '').slice(0, 300),
      desa: (school.desa || '').slice(0, 100),
      kecamatan: (school.kecamatan || '').slice(0, 100),
      kabupaten: (school.kabupaten || '').slice(0, 100),
      provinsi: (school.provinsi || '').slice(0, 100),
      kodePos: (school.kodePos || '').slice(0, 15),
      kepalaSekolah: (school.kepalaSekolah || '').slice(0, 150),
      nipKepalaSekolah: (school.nipKepalaSekolah || '').slice(0, 40),
      ketuaTps: (school.ketuaTps || '').slice(0, 150),
      email: (school.email || '').slice(0, 160),
      telepon: (school.telepon || '').slice(0, 40),
      logoUrl: safeLogo,
    };

    if (snap.exists()) {
      await setDoc(ref, {
        ...baseFields,
        createdAt: snap.data().createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { ...school, id: safeId, ownerId: uid, logoUrl: safeLogo };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSchoolPeriods(
  uid: string,
  schoolId: string,
): Promise<{ period: PlanningPeriod; lastAnalyzedAt: string | null }[]> {
  const path = `schools/${schoolId}/periods`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const period: PlanningPeriod = {
        id: d.id,
        schoolId,
        ownerId: uid,
        label: String(data.label || 'Periode Perencanaan'),
        tahunPelajaran: String(data.tahunPelajaran || ''),
        tahunAnggaran: Number(data.tahunAnggaran || 2027),
        paguAnggaran: Number(data.paguAnggaran || 0),
        rkjmYears: Array.isArray(data.rkjmYears) ? data.rkjmYears : [2027, 2028, 2029, 2030],
        archived: Boolean(data.archived),
        docSettings: {
          namaPenyusun: String(data.docSettings?.namaPenyusun || ''),
          namaKepalaSekolah: String(data.docSettings?.namaKepalaSekolah || ''),
          nipKepalaSekolah: String(data.docSettings?.nipKepalaSekolah || ''),
          tempat: String(data.docSettings?.tempat || ''),
          tanggal: String(data.docSettings?.tanggal || ''),
          tahunPerencanaan: String(data.docSettings?.tahunPerencanaan || ''),
        },
        docNarratives: {
          kataPengantar: String(data.docNarratives?.kataPengantar || ''),
          pendahuluan: String(data.docNarratives?.pendahuluan || ''),
          gambaranUmum: String(data.docNarratives?.gambaranUmum || ''),
          rencanaTindakLanjut: String(data.docNarratives?.rencanaTindakLanjut || ''),
          monitoringEvaluasi: String(data.docNarratives?.monitoringEvaluasi || ''),
          penutup: String(data.docNarratives?.penutup || ''),
        },
      };
      const lastAnalyzedAt =
        typeof data.lastAnalyzedAt === 'string' && data.lastAnalyzedAt.trim()
          ? data.lastAnalyzedAt
          : null;
      return { period, lastAnalyzedAt };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePeriodMeta(
  uid: string,
  schoolId: string,
  period: PlanningPeriod,
  lastAnalyzedAt?: string | null,
): Promise<PlanningPeriod> {
  const safeId = sanitizeId(period.id, 'period');
  const safeSchoolId = sanitizeId(schoolId, 'school');
  const path = `schools/${safeSchoolId}/periods/${safeId}`;
  try {
    const ref = doc(db, 'schools', safeSchoolId, 'periods', safeId);
    const snap = await getDoc(ref);
    const tahunNum = Number(period.tahunAnggaran);
    const validTahun =
      Number.isFinite(tahunNum) && tahunNum >= 2020 && tahunNum <= 2100 ? Math.round(tahunNum) : 2027;
    const payload: Record<string, unknown> = {
      id: safeId,
      schoolId: safeSchoolId,
      ownerId: uid,
      label: (period.label || 'Periode').slice(0, 100),
      tahunPelajaran: (period.tahunPelajaran || '').slice(0, 30),
      tahunAnggaran: validTahun,
      paguAnggaran: Math.max(0, Number(period.paguAnggaran || 0)),
      rkjmYears: (period.rkjmYears || []).slice(0, 6).map((y) => Number(y) || validTahun),
      archived: Boolean(period.archived),
      docSettings: stripUndefined(period.docSettings || {}),
      docNarratives: stripUndefined(period.docNarratives || {}),
    };
    if (typeof lastAnalyzedAt === 'string' && lastAnalyzedAt.trim()) {
      payload.lastAnalyzedAt = lastAnalyzedAt.slice(0, 60);
    } else if (snap.exists() && typeof snap.data().lastAnalyzedAt === 'string') {
      payload.lastAnalyzedAt = String(snap.data().lastAnalyzedAt).slice(0, 60);
    }

    if (snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: snap.data().createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { ...period, id: safeId, schoolId: safeSchoolId, ownerId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSubCollection<T>(
  uid: string,
  schoolId: string,
  periodId: string,
  subCol: SubColName,
): Promise<T[]> {
  const path = `schools/${schoolId}/periods/${periodId}/${subCol}`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data().payload as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncSubCollection<T extends { id: string }>(
  uid: string,
  schoolId: string,
  periodId: string,
  subCol: SubColName,
  items: T[],
): Promise<void> {
  const safeSchoolId = sanitizeId(schoolId, 'school');
  const safePeriodId = sanitizeId(periodId, 'period');
  const path = `schools/${safeSchoolId}/periods/${safePeriodId}/${subCol}`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(500));
    const existingSnap = await getDocs(q);

    // Ensure unique sanitized IDs per subcollection item
    const prepared: { safeId: string; payload: T }[] = [];
    const seenIds = new Set<string>();
    items.slice(0, 400).forEach((item, idx) => {
      let safeId = sanitizeId(item.id || `${subCol}-${idx + 1}`, subCol);
      if (seenIds.has(safeId)) {
        safeId = sanitizeId(`${safeId}-${idx + 1}`, subCol);
      }
      seenIds.add(safeId);
      prepared.push({ safeId, payload: stripUndefined({ ...item, id: item.id || safeId }) });
    });

    type Op =
      | { kind: 'delete'; ref: ReturnType<typeof doc> }
      | { kind: 'set'; ref: ReturnType<typeof doc>; payload: T };

    const ops: Op[] = [];
    existingSnap.docs.forEach((d) => {
      if (!seenIds.has(d.id)) {
        ops.push({ kind: 'delete', ref: d.ref });
      }
    });
    prepared.forEach(({ safeId, payload }) => {
      ops.push({
        kind: 'set',
        ref: doc(db, 'schools', safeSchoolId, 'periods', safePeriodId, subCol, safeId),
        payload,
      });
    });

    // Commit in safe chunks well under Firestore's 500-op batch limit
    const CHUNK = 350;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = writeBatch(db);
      ops.slice(i, i + CHUNK).forEach((op) => {
        if (op.kind === 'delete') {
          batch.delete(op.ref);
        } else {
          batch.set(op.ref, {
            ownerId: uid,
            schoolId: safeSchoolId,
            periodId: safePeriodId,
            payload: op.payload,
            updatedAt: serverTimestamp(),
          });
        }
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadFullPeriodData(
  uid: string,
  schoolId: string,
  entry: { period: PlanningPeriod; lastAnalyzedAt: string | null },
): Promise<PeriodData> {
  const { period, lastAnalyzedAt } = entry;
  const [indicators, priorities, rkjm, rkt, arkas, arkasRefs, uploads, activityLogs] =
    await Promise.all([
      loadSubCollection<PeriodData['indicators'][number]>(uid, schoolId, period.id, 'indicators'),
      loadSubCollection<PeriodData['priorities'][number]>(uid, schoolId, period.id, 'priorities'),
      loadSubCollection<PeriodData['rkjm'][number]>(uid, schoolId, period.id, 'rkjm'),
      loadSubCollection<PeriodData['rkt'][number]>(uid, schoolId, period.id, 'rkt'),
      loadSubCollection<PeriodData['arkas'][number]>(uid, schoolId, period.id, 'arkas'),
      loadSubCollection<PeriodData['arkasRefs'][number]>(uid, schoolId, period.id, 'arkasRefs'),
      loadSubCollection<PeriodData['uploads'][number]>(uid, schoolId, period.id, 'uploads'),
      loadSubCollection<PeriodData['activityLogs'][number]>(uid, schoolId, period.id, 'activityLogs'),
    ]);
  return {
    period,
    indicators: indicators.sort((a, b) => a.kode.localeCompare(b.kode)),
    priorities: priorities.sort((a, b) => a.urutan - b.urutan),
    rkjm,
    rkt,
    arkas,
    arkasRefs,
    uploads: uploads.sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || '')),
    activityLogs: activityLogs.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || '')),
    lastAnalyzedAt: lastAnalyzedAt ?? (indicators.length > 0 ? new Date().toISOString() : null),
  };
}

export async function saveFullPeriodSnapshot(
  uid: string,
  school: SchoolIdentity,
  data: PeriodData,
): Promise<{ school: SchoolIdentity; period: PlanningPeriod }> {
  const savedSchool = await saveSchool(uid, school);
  const savedPeriod = await savePeriodMeta(uid, savedSchool.id, data.period, data.lastAnalyzedAt);
  await Promise.all([
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'indicators', data.indicators),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'priorities', data.priorities),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'rkjm', data.rkjm),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'rkt', data.rkt),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'arkas', data.arkas),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'arkasRefs', data.arkasRefs),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'uploads', data.uploads),
    syncSubCollection(
      uid,
      savedSchool.id,
      savedPeriod.id,
      'activityLogs',
      data.activityLogs.slice(0, 50),
    ),
  ]);
  return { school: savedSchool, period: savedPeriod };
}

export async function deletePeriodFromCloud(
  uid: string,
  schoolId: string,
  periodId: string,
): Promise<void> {
  const path = `schools/${schoolId}/periods/${periodId}`;
  try {
    // Clean up child subcollections before removing period doc
    for (const subCol of ALL_SUBCOLS) {
      const subPath = `${path}/${subCol}`;
      const snap = await getDocs(query(collection(db, subPath), where('ownerId', '==', uid), limit(500)));
      if (!snap.empty) {
        const CHUNK = 350;
        for (let i = 0; i < snap.docs.length; i += CHUNK) {
          const batch = writeBatch(db);
          snap.docs.slice(i, i + CHUNK).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
    }
    await deleteDoc(doc(db, 'schools', schoolId, 'periods', periodId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
