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

type SubColName =
  | 'indicators'
  | 'priorities'
  | 'rkjm'
  | 'rkt'
  | 'arkas'
  | 'uploads'
  | 'activityLogs';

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
  const safeId = sanitizeId(school.id || `school-${uid.slice(0, 8)}`, 'school');
  const path = `schools/${safeId}`;
  try {
    const ref = doc(db, 'schools', safeId);
    const snap = await getDoc(ref);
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
      // Skip storing huge base64 strings exceeding Firestore rules maxLength
      logoUrl: (school.logoUrl || '').length <= 290000 ? school.logoUrl || '' : '',
    };

    if (snap.exists()) {
      await setDoc(
        ref,
        {
          ...baseFields,
          createdAt: snap.data().createdAt,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } else {
      await setDoc(ref, {
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { ...school, id: safeId, ownerId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSchoolPeriods(uid: string, schoolId: string): Promise<PlanningPeriod[]> {
  const path = `schools/${schoolId}/periods`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        schoolId,
        ownerId: uid,
        label: String(data.label || 'Periode Perencanaan'),
        tahunPelajaran: String(data.tahunPelajaran || ''),
        tahunAnggaran: Number(data.tahunAnggaran || 2027),
        paguAnggaran: Number(data.paguAnggaran || 0),
        rkjmYears: Array.isArray(data.rkjmYears) ? data.rkjmYears : [2027, 2028, 2029, 2030],
        archived: Boolean(data.archived),
        docSettings: (data.docSettings || {}) as PlanningPeriod['docSettings'],
        docNarratives: (data.docNarratives || {}) as PlanningPeriod['docNarratives'],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePeriodMeta(
  uid: string,
  schoolId: string,
  period: PlanningPeriod,
): Promise<PlanningPeriod> {
  const safeId = sanitizeId(period.id, 'period');
  const path = `schools/${schoolId}/periods/${safeId}`;
  try {
    const ref = doc(db, 'schools', schoolId, 'periods', safeId);
    const snap = await getDoc(ref);
    const payload = {
      id: safeId,
      schoolId,
      ownerId: uid,
      label: (period.label || 'Periode').slice(0, 100),
      tahunPelajaran: (period.tahunPelajaran || '').slice(0, 30),
      tahunAnggaran: Number(period.tahunAnggaran || 2027),
      paguAnggaran: Math.max(0, Number(period.paguAnggaran || 0)),
      rkjmYears: period.rkjmYears.slice(0, 6),
      archived: Boolean(period.archived),
      docSettings: period.docSettings,
      docNarratives: period.docNarratives,
    };
    if (snap.exists()) {
      await setDoc(ref, { ...payload, createdAt: snap.data().createdAt, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    return { ...period, id: safeId, schoolId, ownerId: uid };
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
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(250));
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
  const path = `schools/${schoolId}/periods/${periodId}/${subCol}`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(250));
    const existingSnap = await getDocs(q);
    const keepIds = new Set(items.map((i) => sanitizeId(i.id, subCol)));

    const batch = writeBatch(db);
    existingSnap.docs.forEach((d) => {
      if (!keepIds.has(d.id)) {
        batch.delete(d.ref);
      }
    });
    items.slice(0, 150).forEach((item) => {
      const safeId = sanitizeId(item.id, subCol);
      const ref = doc(db, 'schools', schoolId, 'periods', periodId, subCol, safeId);
      batch.set(ref, {
        ownerId: uid,
        schoolId,
        periodId,
        payload: item,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadFullPeriodData(
  uid: string,
  schoolId: string,
  period: PlanningPeriod,
): Promise<PeriodData> {
  const [indicators, priorities, rkjm, rkt, arkas, uploads, activityLogs] = await Promise.all([
    loadSubCollection<PeriodData['indicators'][number]>(uid, schoolId, period.id, 'indicators'),
    loadSubCollection<PeriodData['priorities'][number]>(uid, schoolId, period.id, 'priorities'),
    loadSubCollection<PeriodData['rkjm'][number]>(uid, schoolId, period.id, 'rkjm'),
    loadSubCollection<PeriodData['rkt'][number]>(uid, schoolId, period.id, 'rkt'),
    loadSubCollection<PeriodData['arkas'][number]>(uid, schoolId, period.id, 'arkas'),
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
    arkasRefs: [],
    uploads,
    activityLogs: activityLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    lastAnalyzedAt: indicators.length > 0 ? new Date().toISOString() : null,
  };
}

export async function saveFullPeriodSnapshot(
  uid: string,
  school: SchoolIdentity,
  data: PeriodData,
): Promise<void> {
  const savedSchool = await saveSchool(uid, school);
  const savedPeriod = await savePeriodMeta(uid, savedSchool.id, data.period);
  await Promise.all([
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'indicators', data.indicators),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'priorities', data.priorities),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'rkjm', data.rkjm),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'rkt', data.rkt),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'arkas', data.arkas),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'uploads', data.uploads),
    syncSubCollection(uid, savedSchool.id, savedPeriod.id, 'activityLogs', data.activityLogs.slice(0, 50)),
  ]);
}

export async function deletePeriodFromCloud(schoolId: string, periodId: string): Promise<void> {
  const path = `schools/${schoolId}/periods/${periodId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'periods', periodId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
