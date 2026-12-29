import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { PeriodData, SchoolIdentity } from '../types/pbd';
import { buildArkasRecap, formatNumberId, formatRupiah, slugifyFilePart } from './pbdLogic';

function addHeader(doc: jsPDF, title: string, school: SchoolIdentity, subtitle: string) {
  doc.setFillColor(59, 30, 122);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(title, 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${school.nama} (NPSN: ${school.npsn}) · ${subtitle}`, 14, 18);
  doc.setTextColor(15, 23, 42);
}

export function exportAnalisisPdf(school: SchoolIdentity, data: PeriodData): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  addHeader(doc, 'LAPORAN ANALISIS RAPOR PENDIDIKAN – ASKIA PBD', school, data.period.label);
  autoTable(doc, {
    startY: 30,
    head: [['No', 'Kode', 'Nama Indikator', 'Capaian', 'Berjalan', 'Sebelumnya', 'Perubahan', 'Tren', 'Prioritas', 'Rekomendasi']],
    body: data.indicators.map((ind, i) => [
      String(i + 1),
      ind.kode,
      ind.nama,
      ind.capaianLabel,
      formatNumberId(ind.skorBerjalan),
      formatNumberId(ind.skorSebelumnya),
      formatNumberId(ind.perubahan),
      ind.statusTren,
      ind.isPrioritas ? 'Ya' : 'Tidak',
      ind.rekomendasiPembenahan,
    ]),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [59, 30, 122] },
  });
  doc.save(`ANALISIS_RAPOR_${slugifyFilePart(school.nama)}_${data.period.tahunAnggaran}.pdf`);
}

export function exportRkjmPdf(school: SchoolIdentity, data: PeriodData): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  addHeader(doc, 'RENCANA KERJA JANGKA MENENGAH (RKJM)', school, `Periode ${data.period.rkjmYears.join('–')}`);
  autoTable(doc, {
    startY: 30,
    head: [['No', 'Bidang/Program', 'Masalah', 'Program Strategis', 'Kegiatan', 'Target', 'Tahun', 'PJ', 'Estimasi']],
    body: data.rkjm.map((r, i) => [
      String(i + 1),
      r.bidangProgram,
      r.identifikasiMasalah,
      r.programStrategis,
      r.kegiatan,
      r.target,
      r.tahunPelaksanaan.join(', '),
      r.penanggungJawab,
      formatRupiah(r.estimasiAnggaran),
    ]),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [59, 30, 122] },
  });
  doc.save(`RKJM_${slugifyFilePart(school.nama)}_${data.period.rkjmYears[0]}-${data.period.rkjmYears[3]}.pdf`);
}

export function exportRktPdf(school: SchoolIdentity, data: PeriodData): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  addHeader(doc, 'RENCANA KERJA TAHUNAN (RKT / RKJP)', school, `Tahun Anggaran ${data.period.tahunAnggaran}`);
  autoTable(doc, {
    startY: 30,
    head: [['No', 'Masalah', 'Kegiatan Pembenahan', 'Sasaran', 'Target', 'Waktu', 'PJ', 'Estimasi', 'Progres']],
    body: data.rkt.map((r, i) => [
      String(i + 1),
      r.identifikasiMasalah,
      r.kegiatanPembenahan,
      r.sasaran,
      r.target,
      r.waktuPelaksanaan,
      r.penanggungJawab,
      formatRupiah(r.estimasiAnggaran),
      `${r.persentasePelaksanaan}%`,
    ]),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [59, 30, 122] },
  });
  doc.save(`RKT_RKJP_${slugifyFilePart(school.nama)}_${data.period.tahunAnggaran}.pdf`);
}

export function exportArkasPdf(school: SchoolIdentity, data: PeriodData): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const recap = buildArkasRecap(data.arkas, data.period.paguAnggaran);
  addHeader(
    doc,
    'LEMBAR KERJA ANGGARAN (REFERENSI ARKAS)',
    school,
    `TA ${data.period.tahunAnggaran} · Total: ${formatRupiah(recap.totalAnggaran)} · Sisa Pagu: ${formatRupiah(recap.sisaPagu)}`,
  );
  autoTable(doc, {
    startY: 30,
    head: [['No', 'Program', 'Kegiatan', 'Komponen', 'Uraian Belanja', 'Vol', 'Satuan', 'Harga Satuan', 'Jumlah', 'Sumber Dana']],
    body: data.arkas.map((a, i) => [
      String(i + 1),
      a.program,
      a.kegiatan,
      a.komponen,
      a.uraianBelanja,
      String(a.volume),
      a.satuan,
      formatRupiah(a.hargaSatuan),
      formatRupiah(a.volume * a.hargaSatuan),
      a.sumberDana,
    ]),
    styles: { fontSize: 7.2, cellPadding: 2 },
    headStyles: { fillColor: [59, 30, 122] },
  });
  doc.save(`LEMBAR_KERJA_ARKAS_${slugifyFilePart(school.nama)}_${data.period.tahunAnggaran}.pdf`);
}

export function exportLaporanPbdPdf(school: SchoolIdentity, data: PeriodData): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const recap = buildArkasRecap(data.arkas, data.period.paguAnggaran);
  addHeader(doc, 'LAPORAN RINGKASAN PERENCANAAN BERBASIS DATA', school, data.period.label);

  autoTable(doc, {
    startY: 30,
    head: [['Ringkasan Perencanaan', 'Nilai']],
    body: [
      ['Total Indikator Dianalisis', String(data.indicators.length)],
      ['Indikator Baik / Sedang / Kurang', `${data.indicators.filter((i) => i.kategori === 'Baik').length} / ${data.indicators.filter((i) => i.kategori === 'Sedang').length} / ${data.indicators.filter((i) => i.kategori === 'Kurang').length}`],
      ['Prioritas Pembenahan (Disetujui)', `${data.priorities.length} (${data.priorities.filter((p) => p.statusPersetujuan === 'Disetujui').length} disetujui)`],
      ['Program RKJM (4 Tahun)', String(data.rkjm.length)],
      ['Kegiatan RKT/RKJP', String(data.rkt.length)],
      ['Rincian Belanja ARKAS', String(data.arkas.length)],
      ['Total Anggaran Direncanakan', formatRupiah(recap.totalAnggaran)],
      ['Pagu Anggaran', formatRupiah(data.period.paguAnggaran)],
      ['Sisa Pagu', formatRupiah(recap.sisaPagu)],
    ],
    headStyles: { fillColor: [59, 30, 122] },
    styles: { fontSize: 9 },
  });

  doc.save(`LAPORAN_PBD_${slugifyFilePart(school.nama)}_${data.period.tahunAnggaran}.pdf`);
}
