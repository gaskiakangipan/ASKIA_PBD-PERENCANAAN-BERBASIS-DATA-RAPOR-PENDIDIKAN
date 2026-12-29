import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import type { PeriodData, SchoolIdentity } from '../types/pbd';
import { buildArkasRecap, formatNumberId, formatRupiah, slugifyFilePart } from './pbdLogic';

const FONT = 'Times New Roman';

function h1(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 280, after: 120 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 26,
        font: FONT,
        color: '281259',
      }),
    ],
  });
}

function p(text: string, opts?: { bold?: boolean; italic?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; spaceAfter?: number }): Paragraph {
  return new Paragraph({
    alignment: opts?.align ?? AlignmentType.JUSTIFIED,
    spacing: { after: opts?.spaceAfter ?? 120, line: 300 },
    children: [
      new TextRun({
        text: text || '—',
        bold: opts?.bold,
        italics: opts?.italic,
        size: 22,
        font: FONT,
        color: '0F172A',
      }),
    ],
  });
}

function makeTable(headers: string[], rows: string[][]): Table {
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
  const borders = { top: border, bottom: border, left: border, right: border };

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map(
          (text) =>
            new TableCell({
              borders,
              shading: { fill: '3B1E7A' },
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text, bold: true, size: 18, font: FONT, color: 'FFFFFF' }),
                  ],
                }),
              ],
            }),
        ),
      }),
      ...rows.map(
        (r) =>
          new TableRow({
            children: r.map(
              (cell) =>
                new TableCell({
                  borders,
                  margins: { top: 60, bottom: 60, left: 100, right: 100 },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: cell || '—', size: 18, font: FONT, color: '0F172A' })],
                    }),
                  ],
                }),
            ),
          }),
      ),
    ],
  });
}

async function saveDoc(doc: Document, filename: string): Promise<void> {
  const blob = await Packer.toBlob(doc);
  saveAs(blob, filename);
}

function a4Section(children: (Paragraph | Table)[]) {
  return {
    properties: {
      page: {
        size: { width: 11906, height: 16838 }, // A4 twips
        margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 },
      },
    },
    footers: {
      default: new Footer({
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({ text: 'Halaman ', size: 18, font: FONT, color: '64748B' }),
              new TextRun({ children: [PageNumber.CURRENT], size: 18, font: FONT, color: '64748B' }),
              new TextRun({ text: ' dari ', size: 18, font: FONT, color: '64748B' }),
              new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, font: FONT, color: '64748B' }),
            ],
          }),
        ],
      }),
    },
    children,
  };
}

export async function exportFullPbdDocx(school: SchoolIdentity, data: PeriodData): Promise<void> {
  const recap = buildArkasRecap(data.arkas, data.period.paguAnggaran);
  const ds = data.period.docSettings;
  const dn = data.period.docNarratives;

  const children: (Paragraph | Table)[] = [
    // A. SAMPUL
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 1200, after: 200 },
      children: [new TextRun({ text: 'DOKUMEN PERENCANAAN BERBASIS DATA (PBD)', bold: true, size: 36, font: FONT, color: '281259' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
      children: [new TextRun({ text: school.nama.toUpperCase(), bold: true, size: 32, font: FONT, color: '0F172A' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [new TextRun({ text: `NPSN: ${school.npsn} | Jenjang: ${school.jenjang} (${school.status})`, size: 24, font: FONT })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 1400 },
      children: [new TextRun({ text: `Periode Perencanaan: ${ds.tahunPerencanaan || data.period.label} | Tahun Anggaran ${data.period.tahunAnggaran}`, size: 24, font: FONT })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 100 },
      children: [new TextRun({ text: `${school.alamat}`, size: 20, font: FONT, color: '475569' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 600 },
      pageBreakBefore: false,
      children: [new TextRun({ text: `${school.kecamatan}, ${school.kabupaten}, ${school.provinsi}`, size: 20, font: FONT, color: '475569' })],
    }),

    // B. IDENTITAS SATUAN PENDIDIKAN
    new Paragraph({ pageBreakBefore: true, children: [] }),
    h1('A. Identitas Satuan Pendidikan'),
    makeTable(
      ['Komponen', 'Keterangan'],
      [
        ['Nama Satuan Pendidikan', school.nama],
        ['NPSN / NSS', `${school.npsn} / ${school.nss || '—'}`],
        ['Jenjang / Status', `${school.jenjang} / ${school.status}`],
        ['Alamat Lengkap', `${school.alamat}, Desa/Kel. ${school.desa}, Kec. ${school.kecamatan}, ${school.kabupaten}, ${school.provinsi} ${school.kodePos}`],
        ['Kepala Sekolah', `${school.kepalaSekolah}${school.nipKepalaSekolah ? ` (NIP: ${school.nipKepalaSekolah})` : ''}`],
        ['Ketua Tim Pengembang Sekolah', school.ketuaTps || '—'],
        ['Email / Telepon', `${school.email || '—'} / ${school.telepon || '—'}`],
        ['Tahun Pelajaran / Tahun Anggaran', `${data.period.tahunPelajaran} / ${data.period.tahunAnggaran}`],
        ['Pagu Anggaran Tahunan', formatRupiah(data.period.paguAnggaran)],
      ],
    ),

    h1('B. Kata Pengantar'),
    p(dn.kataPengantar),

    h1('C. Pendahuluan'),
    p(dn.pendahuluan),

    h1('D. Gambaran Umum Kondisi Sekolah'),
    p(dn.gambaranUmum),

    h1('E. Analisis Rapor Pendidikan'),
    makeTable(
      ['No', 'Kode', 'Indikator', 'Capaian', 'Skor Berjalan', 'Skor Sebelumnya', 'Perubahan', 'Tren'],
      data.indicators.map((ind, i) => [
        String(i + 1),
        ind.kode,
        ind.nama,
        ind.capaianLabel,
        formatNumberId(ind.skorBerjalan),
        formatNumberId(ind.skorSebelumnya),
        formatNumberId(ind.perubahan),
        ind.statusTren,
      ]),
    ),

    h1('F. Identifikasi Masalah & Analisis Akar Masalah'),
    makeTable(
      ['Kode', 'Indikator', 'Masalah (Didukung Data)', 'Akar Masalah (Dugaan Perlu Verifikasi)'],
      data.indicators
        .filter((i) => i.isPrioritas || i.kategori !== 'Baik')
        .map((i) => [i.kode, i.nama, i.masalahBukti, i.akarMasalahDugaan]),
    ),

    h1('G. Penentuan Prioritas Pembenahan & Rekomendasi Program'),
    makeTable(
      ['Urutan', 'Kode', 'Indikator', 'Kegiatan Pembenahan', 'Tahun', 'Penanggung Jawab', 'Status'],
      data.priorities.map((pr) => [
        String(pr.urutan),
        pr.kode,
        pr.nama,
        pr.kegiatanPembenahan,
        String(pr.tahunPelaksanaan),
        pr.penanggungJawab,
        pr.statusPersetujuan,
      ]),
    ),

    h1('H. Rencana Kerja Jangka Menengah (RKJM 4 Tahun)'),
    makeTable(
      ['No', 'Bidang/Program', 'Program Strategis', 'Kegiatan', 'Target', 'Tahun', 'Estimasi (Rp)'],
      data.rkjm.map((r, i) => [
        String(i + 1),
        r.bidangProgram,
        r.programStrategis,
        r.kegiatan,
        r.target,
        r.tahunPelaksanaan.join(', '),
        formatRupiah(r.estimasiAnggaran),
      ]),
    ),

    h1(`I. Rencana Kerja Tahunan (RKT/RKJP) TA ${data.period.tahunAnggaran}`),
    makeTable(
      ['No', 'Kegiatan Pembenahan', 'Sasaran', 'Waktu', 'Penanggung Jawab', 'Estimasi (Rp)'],
      data.rkt.map((r, i) => [
        String(i + 1),
        r.kegiatanPembenahan,
        r.sasaran,
        r.waktuPelaksanaan,
        r.penanggungJawab,
        formatRupiah(r.estimasiAnggaran),
      ]),
    ),

    h1(`J. Ringkasan Rencana Anggaran (Lembar Kerja ARKAS)`),
    p(`Total Anggaran Direncanakan: ${formatRupiah(recap.totalAnggaran)} | Pagu: ${formatRupiah(data.period.paguAnggaran)} | Sisa Pagu: ${formatRupiah(recap.sisaPagu)}. Catatan: Kode rekening, nomenklatur, dan harga satuan wajib diverifikasi terhadap referensi resmi ARKAS sebelum pengimporan.`, { italic: true }),
    makeTable(
      ['No', 'Program', 'Uraian Belanja', 'Vol', 'Satuan', 'Harga Satuan', 'Jumlah', 'Sumber Dana'],
      data.arkas.map((a, i) => [
        String(i + 1),
        a.program,
        a.uraianBelanja,
        String(a.volume),
        a.satuan,
        formatRupiah(a.hargaSatuan),
        formatRupiah(a.volume * a.hargaSatuan),
        a.sumberDana,
      ]),
    ),

    h1('K. Rencana Tindak Lanjut'),
    p(dn.rencanaTindakLanjut),

    h1('L. Monitoring dan Evaluasi'),
    p(dn.monitoringEvaluasi),

    h1('M. Penutup'),
    p(dn.penutup),

    h1('N. Lembar Pengesahan'),
    p(`Ditetapkan di ${ds.tempat || school.kabupaten || '—'}, pada tanggal ${ds.tanggal || '—'}.`, { align: AlignmentType.CENTER }),
    makeTable(
      ['Mengetahui, Kepala Sekolah', 'Ketua Tim Pengembang Sekolah / Penyusun'],
      [
        ['\n\n\n', '\n\n\n'],
        [
          `${ds.namaKepalaSekolah || school.kepalaSekolah || '____________________'}\nNIP. ${ds.nipKepalaSekolah || school.nipKepalaSekolah || '—'}`,
          `${ds.namaPenyusun || school.ketuaTps || '____________________'}`,
        ],
      ],
    ),
  ];

  const doc = new Document({
    sections: [a4Section(children)],
  });

  await saveDoc(
    doc,
    `DOKUMEN_PBD_LENGKAP_${slugifyFilePart(school.nama)}_${data.period.tahunAnggaran}.docx`,
  );
}

export async function exportRkjmDocx(school: SchoolIdentity, data: PeriodData): Promise<void> {
  const doc = new Document({
    sections: [
      a4Section([
        h1(`Rencana Kerja Jangka Menengah (RKJM) – ${school.nama}`),
        p(`NPSN: ${school.npsn} · Periode: ${data.period.rkjmYears.join('–')}`, { align: AlignmentType.LEFT }),
        makeTable(
          ['No', 'Bidang / Program', 'Program Strategis', 'Kegiatan', 'Target', 'Tahun', 'PJ', 'Estimasi'],
          data.rkjm.map((r, i) => [
            String(i + 1),
            r.bidangProgram,
            r.programStrategis,
            r.kegiatan,
            r.target,
            r.tahunPelaksanaan.join(', '),
            r.penanggungJawab,
            formatRupiah(r.estimasiAnggaran),
          ]),
        ),
      ]),
    ],
  });
  await saveDoc(doc, `RKJM_${slugifyFilePart(school.nama)}_${data.period.rkjmYears[0]}-${data.period.rkjmYears[3]}.docx`);
}

export async function exportRktDocx(school: SchoolIdentity, data: PeriodData): Promise<void> {
  const doc = new Document({
    sections: [
      a4Section([
        h1(`Rencana Kerja Tahunan (RKT/RKJP) – ${school.nama}`),
        p(`NPSN: ${school.npsn} · Tahun Anggaran: ${data.period.tahunAnggaran}`, { align: AlignmentType.LEFT }),
        makeTable(
          ['No', 'Kegiatan Pembenahan', 'Implementasi', 'Sasaran', 'Target', 'Waktu', 'PJ', 'Estimasi'],
          data.rkt.map((r, i) => [
            String(i + 1),
            r.kegiatanPembenahan,
            r.implementasi,
            r.sasaran,
            r.target,
            r.waktuPelaksanaan,
            r.penanggungJawab,
            formatRupiah(r.estimasiAnggaran),
          ]),
        ),
      ]),
    ],
  });
  await saveDoc(doc, `RKT_RKJP_${slugifyFilePart(school.nama)}_${data.period.tahunAnggaran}.docx`);
}
