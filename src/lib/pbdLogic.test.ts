import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArkasRecap,
  calculateDelta,
  calculateLineTotal,
  computePriorityScore,
  detectColumnMapping,
  evaluateTrend,
  generateRkjmFromPriorities,
  generateRktFromPriorities,
  normalizeCategoryFromLabel,
  parseAndValidateRows,
  parseFlexibleNumber,
  pickPreferredSheet,
  preservePriorityFlags,
  validateCompleteness,
} from './pbdLogic';
import type { PriorityItem, PeriodData, SchoolIdentity } from '../types/pbd';

test('parseFlexibleNumber handles Indonesian and English formats safely', () => {
  assert.equal(parseFlexibleNumber('72,45'), 72.45);
  assert.equal(parseFlexibleNumber('72.45'), 72.45);
  assert.equal(parseFlexibleNumber('1.250,50'), 1250.5);
  assert.equal(parseFlexibleNumber('Rp 500.000'), 500);
  assert.equal(parseFlexibleNumber('—'), null);
  assert.equal(parseFlexibleNumber(''), null);
  assert.equal(parseFlexibleNumber(81.2), 81.2);
});

test('normalizeCategoryFromLabel maps official labels without inventing score thresholds', () => {
  assert.equal(normalizeCategoryFromLabel('Baik (80% mencapai kompetensi minimum)'), 'Baik');
  assert.equal(normalizeCategoryFromLabel('Sedang'), 'Sedang');
  assert.equal(normalizeCategoryFromLabel('Kurang (Perlu intervensi khusus)'), 'Kurang');
  assert.equal(normalizeCategoryFromLabel(''), 'Belum Tersedia');
  assert.equal(normalizeCategoryFromLabel('Tidak terukur'), 'Belum Tersedia');
});

test('calculateDelta and evaluateTrend respect indicator direction', () => {
  const up = calculateDelta(78.5, 70.0);
  assert.equal(up, 8.5);
  assert.deepEqual(evaluateTrend(up, 'positif'), { statusTren: 'Meningkat', isImprovement: true });
  assert.deepEqual(evaluateTrend(up, 'negatif'), { statusTren: 'Meningkat', isImprovement: false });

  const down = calculateDelta(61.2, 65.4);
  assert.equal(down, -4.2);
  assert.deepEqual(evaluateTrend(down, 'positif'), { statusTren: 'Menurun', isImprovement: false });
  assert.deepEqual(evaluateTrend(down, 'negatif'), { statusTren: 'Menurun', isImprovement: true });

  assert.deepEqual(evaluateTrend(null, 'positif'), {
    statusTren: 'Data tahun sebelumnya tidak tersedia',
    isImprovement: null,
  });
});

test('computePriorityScore ranks Kurang and declining indicators higher', () => {
  const urgent = computePriorityScore({
    kode: 'A.2',
    kategori: 'Kurang',
    perubahan: -6,
    arahPenilaian: 'positif',
  });
  const moderate = computePriorityScore({
    kode: 'D.2',
    kategori: 'Sedang',
    perubahan: 2,
    arahPenilaian: 'positif',
  });
  const good = computePriorityScore({
    kode: 'E.1',
    kategori: 'Baik',
    perubahan: 4,
    arahPenilaian: 'positif',
  });
  assert.ok(urgent > moderate);
  assert.ok(moderate > good);
});

test('detectColumnMapping and parseAndValidateRows handle offset headers and detect duplicates', () => {
  const rows = [
    ['Laporan Rapor Pendidikan 2026'],
    ['Satuan Pendidikan: SDN Contoh'],
    ['Kode Indikator', 'Nama Indikator', 'Dimensi', 'Capaian', 'Skor Tahun Berjalan', 'Skor Tahun Lalu'],
    ['A.1', 'Kemampuan Literasi', 'Output', 'Sedang', '68,5', '64,0'],
    ['A.1', 'Kemampuan Literasi Duplikat', 'Output', 'Sedang', '68,5', '64,0'],
    ['A.2', 'Kemampuan Numerasi', 'Output', 'Kurang', '52,0', '56,5'],
  ];
  const { mapping, headers } = detectColumnMapping('Ringkasan', rows);
  assert.equal(mapping.headerRow, 2);
  assert.equal(mapping.kode, 'Kode Indikator');
  assert.equal(mapping.nama, 'Nama Indikator');
  assert.equal(mapping.skorBerjalan, 'Skor Tahun Berjalan');

  const res = parseAndValidateRows(rows, headers, mapping);
  assert.equal(res.indicators.length, 2);
  assert.equal(res.warningCount, 1);
  assert.equal(res.indicators[0].perubahan, 4.5);
  assert.equal(res.indicators[1].statusTren, 'Menurun');
});

test('generateRkjmFromPriorities and generateRktFromPriorities link only approved priorities without duplicates', () => {
  const priorities: PriorityItem[] = [
    {
      id: 'p1',
      indicatorId: 'ind1',
      kode: 'A.2',
      nama: 'Kemampuan Numerasi',
      urutan: 1,
      capaianLabel: 'Kurang',
      kategori: 'Kurang',
      masalah: 'Skor numerasi menurun',
      akarMasalah: 'Dugaan perlu verifikasi: kurang latihan kontekstual',
      rekomendasi: 'Penguatan numerasi lintas mapel',
      kegiatanPembenahan: 'Workshop Numerasi Kontekstual',
      sasaran: 'Guru kelas',
      indikatorKeberhasilan: 'Skor meningkat',
      penanggungJawab: 'Kepala Sekolah',
      tahunPelaksanaan: 2027,
      catatan: '',
      statusPersetujuan: 'Disetujui',
    },
    {
      id: 'p2',
      indicatorId: 'ind2',
      kode: 'A.1',
      nama: 'Kemampuan Literasi',
      urutan: 2,
      capaianLabel: 'Sedang',
      kategori: 'Sedang',
      masalah: 'Belum optimal',
      akarMasalah: 'Perlu verifikasi',
      rekomendasi: 'Pojok baca kelas',
      kegiatanPembenahan: 'Revitalisasi Perpustakaan',
      sasaran: 'Siswa',
      indikatorKeberhasilan: 'Minat baca naik',
      penanggungJawab: 'Guru',
      tahunPelaksanaan: 2028,
      catatan: '',
      statusPersetujuan: 'Draf',
    },
  ];

  const rkjm = generateRkjmFromPriorities(priorities, [2027, 2028, 2029, 2030]);
  assert.equal(rkjm.length, 1);
  assert.equal(rkjm[0].estimasiAnggaran, 0); // never fabricate unit prices
  assert.deepEqual(rkjm[0].tahunPelaksanaan, [2027, 2028]);

  const rkjmRepeat = generateRkjmFromPriorities(priorities, [2027, 2028, 2029, 2030], rkjm);
  assert.equal(rkjmRepeat.length, 1); // no duplicate

  const rkt = generateRktFromPriorities(priorities, rkjm, 2027);
  assert.equal(rkt.length, 1);
  assert.equal(rkt[0].rkjmId, rkjm[0].id);
});

test('buildArkasRecap computes totals, recaps, and remaining budget accurately', () => {
  assert.equal(calculateLineTotal(5, 150000), 750000);
  const recap = buildArkasRecap(
    [
      {
        id: '1',
        rktId: 'r1',
        program: 'Mutu Belajar',
        kegiatan: 'Pelatihan',
        subkegiatan: 'Workshop',
        kodeReferensi: '',
        komponen: 'Narasumber',
        uraianBelanja: 'Honor',
        spesifikasi: 'OJ',
        volume: 4,
        satuan: 'OJ',
        hargaSatuan: 250000,
        jumlah: 1000000,
        sumberDana: 'BOSP Reguler',
        waktuPelaksanaan: 'Maret 2027',
        keterangan: '',
        isVerifiedRef: false,
      },
      {
        id: '2',
        rktId: 'r1',
        program: 'Mutu Belajar',
        kegiatan: 'Buku',
        subkegiatan: 'Pengadaan',
        kodeReferensi: '',
        komponen: 'Literasi',
        uraianBelanja: 'Buku pengayaan',
        spesifikasi: 'Eksemplar',
        volume: 20,
        satuan: 'Eks',
        hargaSatuan: 50000,
        jumlah: 1000000,
        sumberDana: 'BOSDA',
        waktuPelaksanaan: 'April 2027',
        keterangan: '',
        isVerifiedRef: false,
      },
    ],
    5000000,
  );
  assert.equal(recap.totalAnggaran, 2000000);
  assert.equal(recap.sisaPagu, 3000000);
  assert.equal(recap.persenSerapan, 40);
  assert.equal(recap.bySumberDana.length, 2);
  assert.equal(recap.byProgram[0].total, 2000000);
});

test('validateCompleteness reports accurate status across workflow stages', () => {
  const school: SchoolIdentity = {
    id: 's1',
    ownerId: 'u1',
    nama: 'SDN Nusantara',
    npsn: '20210001',
    nss: '',
    jenjang: 'SD/MI',
    status: 'Negeri',
    alamat: 'Jl. Pendidikan No. 1',
    desa: 'Suka Maju',
    kecamatan: 'Cibinong',
    kabupaten: 'Bogor',
    provinsi: 'Jawa Barat',
    kodePos: '16911',
    kepalaSekolah: 'Drs. Budi Santoso',
    nipKepalaSekolah: '',
    ketuaTps: 'Siti Aminah',
    email: 'sdn@example.sch.id',
    telepon: '021123456',
    logoUrl: '',
  };
  const emptyPeriod: PeriodData = {
    period: {
      id: 'p1',
      schoolId: 's1',
      ownerId: 'u1',
      label: 'Periode 2027–2030',
      tahunPelajaran: '2026/2027',
      tahunAnggaran: 2027,
      paguAnggaran: 150000000,
      rkjmYears: [2027, 2028, 2029, 2030],
      archived: false,
      docSettings: {
        namaPenyusun: '',
        namaKepalaSekolah: '',
        nipKepalaSekolah: '',
        tempat: '',
        tanggal: '',
        tahunPerencanaan: '2027–2030',
      },
      docNarratives: {
        kataPengantar: '',
        pendahuluan: '',
        gambaranUmum: '',
        rencanaTindakLanjut: '',
        monitoringEvaluasi: '',
        penutup: '',
      },
    },
    indicators: [],
    priorities: [],
    rkjm: [],
    rkt: [],
    arkas: [],
    arkasRefs: [],
    uploads: [],
    activityLogs: [],
    lastAnalyzedAt: null,
  };
  const checklist = validateCompleteness(school, emptyPeriod);
  assert.equal(checklist.find((c) => c.id === 'sekolah')?.completed, true);
  assert.equal(checklist.find((c) => c.id === 'rapor')?.status, 'Belum Diunggah');
  assert.equal(checklist.find((c) => c.id === 'arkas')?.completed, false);
});

test('pickPreferredSheet and Kemendikbud placeholder markers avoid false mapping errors', () => {
  const sheets = ['Panduan', 'Laporan Rapor Pendidikan', 'Lembar Kerja ARKAS', 'Rekomendasi Prioritas'];
  assert.equal(pickPreferredSheet(sheets), 'Laporan Rapor Pendidikan');

  assert.equal(parseFlexibleNumber('Data tidak tersedia'), null);
  assert.equal(parseFlexibleNumber('Tidak mengikuti asesmen'), null);
  assert.equal(parseFlexibleNumber('–'), null);
  assert.equal(parseFlexibleNumber('#N/A'), null);
  assert.equal(parseFlexibleNumber('Tidak Ada'), null);

  const rows = [
    ['No. Indikator', 'Nama Indikator', 'Capaian', 'Skor Rapor 2026', 'Skor Rapor 2025', 'Perubahan Skor dari Tahun Lalu', 'Definisi Capaian', 'Inspirasi Benahi'],
    ['A.1', 'Kemampuan Literasi', 'Baik (75% mencapai kompetensi)', '75,2', '68,4', '+6,8', 'Deskripsi literasi', 'Gunakan buku bacaan'],
    ['A.2', 'Kemampuan Numerasi', 'Sedang', 'Tidak tersedia', '55,0', 'Data tidak tersedia', 'Deskripsi numerasi', 'Latihan kontekstual'],
    ['Sumber: Rapor Pendidikan 2026', '', '', '', '', '', '', ''],
  ];
  const { mapping, headers } = detectColumnMapping('Laporan Rapor Pendidikan', rows);
  assert.equal(mapping.skorBerjalan, 'Skor Rapor 2026');
  assert.equal(mapping.skorSebelumnya, 'Skor Rapor 2025');
  assert.equal(mapping.deskripsi, 'Definisi Capaian');
  assert.equal(mapping.rekomendasiSumber, 'Inspirasi Benahi');

  const parsed = parseAndValidateRows(rows, headers, mapping);
  assert.equal(parsed.indicators.length, 2);
  assert.equal(parsed.errorCount, 0);

  const merged = preservePriorityFlags(parsed.indicators, [
    { ...parsed.indicators[1], isPrioritas: true },
  ]);
  assert.equal(merged[0].isPrioritas, false);
  assert.equal(merged[1].isPrioritas, true);
});

