export type NavSection =
  | 'dashboard'
  | 'sekolah'
  | 'rapor'
  | 'pemetaan'
  | 'analisis'
  | 'prioritas'
  | 'rkjm'
  | 'rkt'
  | 'arkas'
  | 'dokumen'
  | 'laporan'
  | 'download'
  | 'periode'
  | 'bantuan';

export type UserRole = 'admin' | 'kepala_sekolah' | 'tim_pengembang' | 'operator';

export type DocStatus =
  | 'Belum Diunggah'
  | 'Belum Diproses'
  | 'Dalam Proses'
  | 'Perlu Ditinjau'
  | 'Selesai';

export type AchievementCategory = 'Baik' | 'Sedang' | 'Kurang' | 'Belum Tersedia';

export type TrendStatus =
  | 'Meningkat'
  | 'Menurun'
  | 'Tetap'
  | 'Data tahun sebelumnya tidak tersedia';

export type ApprovalStatus = 'Draf' | 'Perlu Ditinjau' | 'Disetujui' | 'Ditolak';

export type FundingSource =
  | 'BOSP Reguler'
  | 'BOSP Kinerja'
  | 'BOSDA'
  | 'Komite / Partisipasi Masyarakat'
  | 'Sumber Lainnya';

export interface SchoolIdentity {
  id: string;
  ownerId: string;
  nama: string;
  npsn: string;
  nss: string;
  jenjang: 'PAUD' | 'SD/MI' | 'SMP/MTs' | 'SMA/MA' | 'SMK' | 'SLB';
  status: 'Negeri' | 'Swasta';
  alamat: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  kodePos: string;
  kepalaSekolah: string;
  nipKepalaSekolah: string;
  ketuaTps: string;
  email: string;
  telepon: string;
  logoUrl: string;
}

export interface RaporIndicator {
  id: string;
  kode: string;
  nama: string;
  dimensi: string;
  capaianLabel: string; // As stated in the source Excel (official label)
  kategori: AchievementCategory; // Normalized only from official source labels when present
  skorBerjalan: number | null;
  skorSebelumnya: number | null;
  perubahan: number | null;
  arahPenilaian: 'positif' | 'negatif'; // negatif = lower is better (e.g. jika indikator tingkat insiden/kasus)
  statusTren: TrendStatus;
  deskripsi: string;
  rekomendasiSumber: string; // Rekomendasi bawaan dari Rapor Pendidikan bila ada
  // Analysis fields (editable, optionally enriched by AI)
  masalahBukti: string; // Masalah yang langsung didukung data
  akarMasalahDugaan: string; // Dugaan penyebab yang perlu verifikasi sekolah
  buktiPendukung: string;
  rekomendasiPembenahan: string;
  alasanPemilihan: string;
  sasaranPerubahan: string;
  indikatorKeberhasilan: string;
  sumberAnalisis: 'aturan' | 'ai' | 'manual';
  skorPrioritas: number;
  isPrioritas: boolean;
}

export interface PriorityItem {
  id: string;
  indicatorId: string;
  kode: string;
  nama: string;
  urutan: number;
  capaianLabel: string;
  kategori: AchievementCategory;
  masalah: string;
  akarMasalah: string;
  rekomendasi: string;
  kegiatanPembenahan: string;
  sasaran: string;
  indikatorKeberhasilan: string;
  penanggungJawab: string;
  tahunPelaksanaan: number;
  catatan: string;
  statusPersetujuan: ApprovalStatus;
}

export interface RkjmProgram {
  id: string;
  priorityId: string | null;
  kodeIndikator: string;
  bidangProgram: string;
  identifikasiMasalah: string;
  akarMasalah: string;
  programStrategis: string;
  kegiatan: string;
  tujuan: string;
  indikatorKeberhasilan: string;
  target: string;
  tahunPelaksanaan: number[]; // e.g. [2027, 2028]
  penanggungJawab: string;
  estimasiAnggaran: number;
}

export interface RktActivity {
  id: string;
  rkjmId: string | null;
  priorityId: string | null;
  kodeIndikator: string;
  tahunAnggaran: number;
  identifikasiMasalah: string;
  akarMasalah: string;
  kegiatanPembenahan: string;
  implementasi: string;
  tujuanKegiatan: string;
  sasaran: string;
  indikatorKeberhasilan: string;
  target: string;
  waktuPelaksanaan: string; // e.g. "Januari - Juni 2027"
  penanggungJawab: string;
  estimasiAnggaran: number;
  // Monitoring Program fields
  realisasiTarget: string;
  persentasePelaksanaan: number;
  buktiKegiatan: string;
  statusTindakLanjut: 'Belum Dimulai' | 'Berjalan' | 'Tercapai' | 'Perlu Evaluasi';
}

export interface ArkasItem {
  id: string;
  rktId: string | null;
  program: string;
  kegiatan: string;
  subkegiatan: string;
  kodeReferensi: string; // Blank or sourced from uploaded ARKAS reference
  komponen: string;
  uraianBelanja: string;
  spesifikasi: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
  jumlah: number; // volume * hargaSatuan
  sumberDana: FundingSource;
  waktuPelaksanaan: string;
  keterangan: string;
  isVerifiedRef: boolean; // True only if linked to user-uploaded official ARKAS ref
}

export interface ArkasReferenceItem {
  id: string;
  kodeKegiatan: string;
  kodeRekening: string;
  namaKegiatan: string;
  uraianStandar: string;
  satuan: string;
  hargaStandar: number | null;
}

export interface UploadRecord {
  id: string;
  fileName: string;
  fileSize: number;
  uploadedAt: string;
  sheetNames: string[];
  rowCount: number;
  validCount: number;
  warningCount: number;
  errorCount: number;
  status: 'Valid' | 'Perlu Pemetaan' | 'Gagal';
  jenis: 'rapor' | 'arkas_ref';
  issues: string[];
  mapping?: ColumnMapping;
}

export interface ColumnMapping {
  sheetName: string;
  headerRow: number; // 0-indexed
  kode: string;
  nama: string;
  dimensi: string;
  capaianLabel: string;
  skorBerjalan: string;
  skorSebelumnya: string;
  deskripsi: string;
  rekomendasiSumber: string;
}

export interface DocumentSettings {
  namaPenyusun: string;
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  tempat: string;
  tanggal: string;
  tahunPerencanaan: string;
}

export interface DocumentNarratives {
  kataPengantar: string;
  pendahuluan: string;
  gambaranUmum: string;
  rencanaTindakLanjut: string;
  monitoringEvaluasi: string;
  penutup: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  detail: string;
}

export interface PlanningPeriod {
  id: string;
  schoolId: string;
  ownerId: string;
  label: string;
  tahunPelajaran: string;
  tahunAnggaran: number;
  paguAnggaran: number;
  rkjmYears: number[]; // length 4
  archived: boolean;
  docSettings: DocumentSettings;
  docNarratives: DocumentNarratives;
}

export interface PeriodData {
  period: PlanningPeriod;
  indicators: RaporIndicator[];
  priorities: PriorityItem[];
  rkjm: RkjmProgram[];
  rkt: RktActivity[];
  arkas: ArkasItem[];
  arkasRefs: ArkasReferenceItem[];
  uploads: UploadRecord[];
  activityLogs: ActivityLog[];
  lastAnalyzedAt: string | null;
}

export interface CompletenessCheckItem {
  id: string;
  label: string;
  status: DocStatus;
  completed: boolean;
  hint: string;
  section: NavSection;
}
