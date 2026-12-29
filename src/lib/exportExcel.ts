import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import type { PeriodData, SchoolIdentity } from '../types/pbd';
import { buildArkasRecap, calculateLineTotal, slugifyFilePart } from './pbdLogic';

function saveWorkbook(wb: XLSX.WorkBook, fileName: string): void {
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, fileName);
}

/**
 * Generates an official-style sample Rapor Pendidikan template Excel file
 * so users can understand supported columns and test the full upload pipeline.
 */
export function downloadRaporTemplate(): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    ['TEMPLATE RAPOR PENDIDIKAN – ASKIA PBD'],
    ['Catatan: Ganti baris data di bawah dengan data aktual dari Rapor Pendidikan satuan pendidikan Anda.'],
    [],
    [
      'Kode Indikator',
      'Nama Indikator',
      'Dimensi',
      'Label Capaian',
      'Skor Tahun Berjalan',
      'Skor Tahun Sebelumnya',
      'Deskripsi Indikator',
      'Rekomendasi Rapor Pendidikan',
    ],
    [
      'A.1',
      'Kemampuan Literasi',
      'Output',
      'Sedang',
      58.3,
      54.1,
      'Persentase peserta didik yang mampu memahami dan mengevaluasi teks fiksi serta informasi.',
      'Penguatan pembelajaran literasi lintas mata pelajaran dan buku bacaan bermutu.',
    ],
    [
      'A.2',
      'Kemampuan Numerasi',
      'Output',
      'Kurang',
      38.6,
      43.2,
      'Persentase peserta didik yang mampu berpikir menggunakan konsep matematika dalam masalah nyata.',
      'Pelatihan guru numerasi kontekstual dan penyediaan alat peraga.',
    ],
    [
      'A.3',
      'Karakter',
      'Output',
      'Baik',
      61.4,
      59.0,
      'Perkembangan nilai karakter Pancasila peserta didik.',
      'Pertahankan pembiasaan baik dan proyek kolaboratif siswa.',
    ],
    [
      'D.1',
      'Kualitas Pembelajaran',
      'Proses',
      'Sedang',
      63.2,
      65.0,
      'Pengelolaan kelas, dukungan afektif, dan aktivasi kognitif.',
      'Refleksi praktik mengajar dan observasi teman sejawat.',
    ],
    [
      'D.4',
      'Iklim Keamanan Satuan Pendidikan',
      'Proses',
      'Kurang',
      56.4,
      61.9,
      'Rasa aman, kesejahteraan psikologis, serta pencegahan perundungan.',
      'Aktivasi TPPK dan sosialisasi anti-perundungan.',
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 15 },
    { wch: 32 },
    { wch: 12 },
    { wch: 16 },
    { wch: 20 },
    { wch: 22 },
    { wch: 48 },
    { wch: 45 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Ringkasan_Rapor');

  const guide = XLSX.utils.aoa_to_sheet([
    ['PANDUAN PENGGUNAAN TEMPLATE RAPOR PENDIDIKAN'],
    [],
    ['1. Gunakan format .xlsx atau .xls.'],
    ['2. Kolom wajib minimal: Nama Indikator. Kolom sangat dianjurkan: Kode, Label Capaian, Skor Berjalan, Skor Sebelumnya.'],
    ['3. Anda dapat menggunakan file Rapor Pendidikan asli langsung; ASKIA PBD menyediakan pemetaan kolom fleksibel.'],
    ['4. Jangan mengubah satuan skor resmi agar perhitungan selisih tetap akurat.'],
  ]);
  guide['!cols'] = [{ wch: 90 }];
  XLSX.utils.book_append_sheet(wb, guide, 'Panduan');

  saveWorkbook(wb, 'TEMPLATE_RAPOR_PENDIDIKAN_ASKIA.xlsx');
}

/**
 * Exports processed Rapor Pendidikan workbook, preserving original uploaded sheets
 * whenever available and appending structured analysis/priority/recommendation sheets.
 */
export function exportProcessedRaporExcel(
  school: SchoolIdentity,
  data: PeriodData,
  originalBytes?: ArrayBuffer | null,
): void {
  let wb: XLSX.WorkBook;
  if (originalBytes) {
    try {
      wb = XLSX.read(originalBytes, { type: 'array' });
    } catch {
      wb = XLSX.utils.book_new();
    }
  } else {
    wb = XLSX.utils.book_new();
  }

  const safeSheetName = (base: string): string => {
    const clean = base.slice(0, 28);
    if (!wb.SheetNames.includes(clean)) return clean;
    return `${clean.slice(0, 24)}_ASK`;
  };

  // Identitas
  const idRows = [
    ['HASIL PENGOLAHAN RAPOR PENDIDIKAN – ASKIA PBD'],
    ['Nama Sekolah', school.nama],
    ['NPSN', school.npsn],
    ['Jenjang / Status', `${school.jenjang} / ${school.status}`],
    ['Alamat', `${school.alamat}, ${school.kecamatan}, ${school.kabupaten}, ${school.provinsi}`],
    ['Kepala Sekolah', school.kepalaSekolah],
    ['Periode Perencanaan', data.period.label],
    ['Tahun Anggaran', data.period.tahunAnggaran],
    ['Diekspor Pada', new Date().toLocaleDateString('id-ID')],
  ];
  const wsId = XLSX.utils.aoa_to_sheet(idRows);
  wsId['!cols'] = [{ wch: 24 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsId, safeSheetName('Identitas_ASKIA'));

  // Hasil Analisis
  const anRows = [
    [
      'No',
      'Kode',
      'Nama Indikator',
      'Dimensi',
      'Capaian Resmi',
      'Kategori',
      'Skor Berjalan',
      'Skor Sebelumnya',
      'Perubahan',
      'Status Tren',
      'Prioritas',
      'Skor Urgensi',
      'Masalah (Berbasis Data)',
      'Akar Masalah (Dugaan Perlu Verifikasi)',
      'Rekomendasi Pembenahan',
    ],
    ...data.indicators.map((ind, idx) => [
      idx + 1,
      ind.kode,
      ind.nama,
      ind.dimensi,
      ind.capaianLabel,
      ind.kategori,
      ind.skorBerjalan ?? '',
      ind.skorSebelumnya ?? '',
      ind.perubahan ?? '',
      ind.statusTren,
      ind.isPrioritas ? 'Ya' : 'Tidak',
      ind.skorPrioritas,
      ind.masalahBukti,
      ind.akarMasalahDugaan,
      ind.rekomendasiPembenahan,
    ]),
  ];
  const wsAn = XLSX.utils.aoa_to_sheet(anRows);
  wsAn['!cols'] = [
    { wch: 5 },
    { wch: 10 },
    { wch: 30 },
    { wch: 12 },
    { wch: 24 },
    { wch: 12 },
    { wch: 14 },
    { wch: 15 },
    { wch: 12 },
    { wch: 22 },
    { wch: 10 },
    { wch: 12 },
    { wch: 44 },
    { wch: 44 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAn, safeSheetName('Hasil_Analisis'));

  // Daftar Prioritas
  const prRows = [
    [
      'Urutan',
      'Kode',
      'Indikator',
      'Capaian',
      'Masalah',
      'Akar Masalah',
      'Kegiatan Pembenahan',
      'Sasaran',
      'Indikator Keberhasilan',
      'Penanggung Jawab',
      'Tahun Pelaksanaan',
      'Status Persetujuan',
      'Catatan',
    ],
    ...data.priorities.map((p) => [
      p.urutan,
      p.kode,
      p.nama,
      p.capaianLabel,
      p.masalah,
      p.akarMasalah,
      p.kegiatanPembenahan,
      p.sasaran,
      p.indikatorKeberhasilan,
      p.penanggungJawab,
      p.tahunPelaksanaan,
      p.statusPersetujuan,
      p.catatan,
    ]),
  ];
  const wsPr = XLSX.utils.aoa_to_sheet(prRows);
  wsPr['!cols'] = Array(13).fill({ wch: 22 });
  XLSX.utils.book_append_sheet(wb, wsPr, safeSheetName('Daftar_Prioritas'));

  const name = `RAPOR_PENDIDIKAN_HASIL_ANALISIS_${slugifyFilePart(school.nama)}_${data.period.tahunAnggaran}.xlsx`;
  saveWorkbook(wb, name);
}

export function exportRkjmExcel(school: SchoolIdentity, data: PeriodData): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    [`RENCANA KERJA JANGKA MENENGAH (RKJM) – ${school.nama}`],
    [`NPSN: ${school.npsn} | Periode: ${data.period.rkjmYears.join(', ')}`],
    [],
    [
      'No',
      'Bidang / Program',
      'Kode Indikator',
      'Identifikasi Masalah',
      'Akar Masalah',
      'Program Strategis',
      'Kegiatan',
      'Tujuan',
      'Indikator Keberhasilan',
      'Target',
      'Tahun Pelaksanaan',
      'Penanggung Jawab',
      'Estimasi Anggaran (Rp)',
    ],
    ...data.rkjm.map((r, i) => [
      i + 1,
      r.bidangProgram,
      r.kodeIndikator,
      r.identifikasiMasalah,
      r.akarMasalah,
      r.programStrategis,
      r.kegiatan,
      r.tujuan,
      r.indikatorKeberhasilan,
      r.target,
      r.tahunPelaksanaan.join(', '),
      r.penanggungJawab,
      r.estimasiAnggaran,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 26 },
    { wch: 12 },
    { wch: 32 },
    { wch: 32 },
    { wch: 28 },
    { wch: 32 },
    { wch: 28 },
    { wch: 28 },
    { wch: 24 },
    { wch: 18 },
    { wch: 24 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'RKJM_4_Tahun');
  saveWorkbook(
    wb,
    `RKJM_${slugifyFilePart(school.nama)}_${data.period.rkjmYears[0]}-${data.period.rkjmYears[3]}.xlsx`,
  );
}

export function exportRktExcel(school: SchoolIdentity, data: PeriodData): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    [`RENCANA KERJA TAHUNAN (RKT/RKJP) – ${school.nama}`],
    [`NPSN: ${school.npsn} | Tahun Anggaran: ${data.period.tahunAnggaran}`],
    [],
    [
      'No',
      'Identifikasi Masalah',
      'Akar Masalah',
      'Kegiatan Pembenahan',
      'Implementasi',
      'Tujuan Kegiatan',
      'Sasaran',
      'Indikator Keberhasilan',
      'Target',
      'Waktu Pelaksanaan',
      'Penanggung Jawab',
      'Estimasi Anggaran (Rp)',
      'Realisasi (%)',
      'Status Tindak Lanjut',
    ],
    ...data.rkt.map((r, i) => [
      i + 1,
      r.identifikasiMasalah,
      r.akarMasalah,
      r.kegiatanPembenahan,
      r.implementasi,
      r.tujuanKegiatan,
      r.sasaran,
      r.indikatorKeberhasilan,
      r.target,
      r.waktuPelaksanaan,
      r.penanggungJawab,
      r.estimasiAnggaran,
      r.persentasePelaksanaan,
      r.statusTindakLanjut,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = Array(14).fill({ wch: 24 });
  XLSX.utils.book_append_sheet(wb, ws, `RKT_${data.period.tahunAnggaran}`);
  saveWorkbook(
    wb,
    `RKT_RKJP_${slugifyFilePart(school.nama)}_${data.period.tahunAnggaran}.xlsx`,
  );
}

export function exportArkasExcel(school: SchoolIdentity, data: PeriodData): void {
  const wb = XLSX.utils.book_new();
  const recap = buildArkasRecap(data.arkas, data.period.paguAnggaran);

  const headerRows = [
    [`LEMBAR KERJA PERENCANAAN ANGGARAN (REFERENSI ARKAS) – ${school.nama}`],
    [`NPSN: ${school.npsn} | Tahun Anggaran: ${data.period.tahunAnggaran} | Pagu Anggaran: Rp ${data.period.paguAnggaran.toLocaleString('id-ID')}`],
    ['CATATAN PENTING: File ini adalah lembar kerja perencanaan ASKIA PBD dan BUKAN file impor resmi ARKAS sebelum kode rekening, nomenklatur, dan standar harga diverifikasi terhadap aplikasi/referensi resmi ARKAS.'],
    [],
    [
      'No',
      'Program',
      'Kegiatan',
      'Subkegiatan',
      'Kode Referensi',
      'Komponen',
      'Uraian Belanja',
      'Spesifikasi',
      'Volume',
      'Satuan',
      'Harga Satuan (Rp)',
      'Jumlah (Rp)',
      'Sumber Dana',
      'Waktu Pelaksanaan',
      'Keterangan',
    ],
  ];

  const dataRows = data.arkas.map((a, i) => [
    i + 1,
    a.program,
    a.kegiatan,
    a.subkegiatan,
    a.kodeReferensi || 'Perlu Verifikasi',
    a.komponen,
    a.uraianBelanja,
    a.spesifikasi,
    a.volume,
    a.satuan,
    a.hargaSatuan,
    calculateLineTotal(a.volume, a.hargaSatuan),
    a.sumberDana,
    a.waktuPelaksanaan,
    a.keterangan,
  ]);

  const ws = XLSX.utils.aoa_to_sheet([
    ...headerRows,
    ...dataRows,
    ['', '', '', '', '', '', '', '', '', '', 'TOTAL ANGGARAN', recap.totalAnggaran, '', '', ''],
    ['', '', '', '', '', '', '', '', '', '', 'SISA PAGU', recap.sisaPagu, '', '', ''],
  ]);
  // Attach real Excel formulas for Jumlah (col L = Volume I * Harga K)
  const startRow = 6;
  data.arkas.forEach((_, idx) => {
    const r = startRow + idx;
    ws[`L${r}`] = { t: 'n', f: `I${r}*K${r}`, v: calculateLineTotal(data.arkas[idx].volume, data.arkas[idx].hargaSatuan) };
  });
  if (data.arkas.length > 0) {
    const endRow = startRow + data.arkas.length - 1;
    ws[`L${endRow + 1}`] = { t: 'n', f: `SUM(L${startRow}:L${endRow})`, v: recap.totalAnggaran };
  }

  ws['!cols'] = [
    { wch: 5 },
    { wch: 24 },
    { wch: 26 },
    { wch: 22 },
    { wch: 16 },
    { wch: 20 },
    { wch: 32 },
    { wch: 24 },
    { wch: 10 },
    { wch: 10 },
    { wch: 16 },
    { wch: 18 },
    { wch: 22 },
    { wch: 16 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Lembar_Kerja_ARKAS');

  const wsRecapSumber = XLSX.utils.aoa_to_sheet([
    ['REKAP ANGGARAN PER SUMBER DANA'],
    ['Sumber Dana', 'Jumlah Rincian', 'Total Anggaran (Rp)'],
    ...recap.bySumberDana.map((s) => [s.sumberDana, s.count, s.total]),
    ['TOTAL', data.arkas.length, recap.totalAnggaran],
  ]);
  wsRecapSumber['!cols'] = [{ wch: 30 }, { wch: 16 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsRecapSumber, 'Rekap_Sumber_Dana');

  const wsRecapProg = XLSX.utils.aoa_to_sheet([
    ['REKAP ANGGARAN PER PROGRAM'],
    ['Program', 'Jumlah Rincian', 'Total Anggaran (Rp)'],
    ...recap.byProgram.map((p) => [p.program, p.count, p.total]),
    ['TOTAL', data.arkas.length, recap.totalAnggaran],
  ]);
  wsRecapProg['!cols'] = [{ wch: 36 }, { wch: 16 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsRecapProg, 'Rekap_Program');

  saveWorkbook(
    wb,
    `LEMBAR_KERJA_ARKAS_${slugifyFilePart(school.nama)}_${data.period.tahunAnggaran}.xlsx`,
  );
}
