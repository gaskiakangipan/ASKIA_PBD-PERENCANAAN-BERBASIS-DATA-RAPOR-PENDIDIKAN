import type {
  AchievementCategory,
  ArkasItem,
  ArkasReferenceItem,
  ColumnMapping,
  CompletenessCheckItem,
  FundingSource,
  PeriodData,
  PriorityItem,
  RaporIndicator,
  RkjmProgram,
  RktActivity,
  SchoolIdentity,
  TrendStatus,
} from '../types/pbd';

const NEGATIVE_DIRECTION_KEYWORDS = [
  'perundungan',
  'kekerasan',
  'intoleransi',
  'rokok',
  'narkoba',
  'putus sekolah',
  'angka mengulang',
  'ketidakhadiran',
  'kasus',
  'pelanggaran',
];

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatNumberId(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function slugifyFilePart(input: string): string {
  return (
    (input || 'SEKOLAH')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'SEKOLAH'
  );
}

export function sanitizeId(raw: string, fallbackPrefix = 'item'): string {
  const clean = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return clean || `${fallbackPrefix}-${Date.now()}`;
}

/**
 * Parse numeric values robustly across Indonesian & English Excel formats
 * (e.g., "72,45", "72.45", "1.234,56", 72.45, "—", "").
 */
const MISSING_NUMERIC_MARKERS = [
  '-',
  '–',
  '−',
  '—',
  'n/a',
  '#n/a',
  'na',
  '#value!',
  '#ref!',
  'null',
  'nihil',
  'kosong',
  'tidak ada',
  'tidak tersedia',
  'tidak mengikuti',
  'tidak relevan',
  'tidak berlaku',
  'belum tersedia',
  'belum ada',
  'belum mengikuti',
  'satuan pendidikan anda tidak',
  'data tidak',
];

export function parseFlexibleNumber(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  const str = String(val).trim();
  if (!str) return null;
  const lower = str.toLowerCase();
  if (MISSING_NUMERIC_MARKERS.some((m) => lower === m || (m.length >= 8 && lower.includes(m)))) {
    return null;
  }
  // Ignore plain descriptive sentences that clearly aren't numeric values
  const strippedLetters = lower.replace(/rp\.?|persen|poin|skor|%/g, '').trim();
  if (/[a-z]{3,}/.test(strippedLetters)) {
    return null;
  }
  // Remove currency prefixes or % suffix
  const cleaned = str.replace(/rp\.?/gi, '').replace(/%/g, '').replace(/\s+/g, '');
  if (!cleaned) return null;

  // Handle Indonesian format with dot thousands and comma decimal
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 3) {
      normalized = cleaned.replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Pick the most suitable worksheet from a multi-sheet Rapor Pendidikan workbook,
 * favoring official report/summary sheets while avoiding guide/template/cover tabs.
 */
export function pickPreferredSheet(sheetNames: string[]): string {
  if (!sheetNames.length) return '';
  let best = sheetNames[0];
  let bestScore = -999;

  for (const name of sheetNames) {
    const lower = name.toLowerCase();
    let score = 0;
    if (/laporan\s*rapor|rapor\s*pendidikan|ringkasan\s*rapor/.test(lower)) score += 30;
    else if (/rapor|ringkasan|capaian|indikator/.test(lower)) score += 18;
    else if (/data/.test(lower)) score += 8;

    if (/panduan|petunjuk|cover|sampul|glosarium|definisi|daftar\s*isi|readme/.test(lower)) score -= 40;
    if (/arkas|rkt|rkjm|penganggaran|anggaran|lembar\s*kerja|rekomendasi\s*prioritas/.test(lower)) score -= 12;

    if (score > bestScore) {
      bestScore = score;
      best = name;
    }
  }
  return best;
}

/**
 * Normalize official Rapor Pendidikan category ONLY from source label text.
 * Never invent arbitrary score thresholds when official label is missing.
 */
export function normalizeCategoryFromLabel(rawLabel: string): AchievementCategory {
  const s = (rawLabel || '').trim().toLowerCase();
  if (!s) return 'Belum Tersedia';
  if (
    s.includes('baik') ||
    s.includes('di atas kompetensi') ||
    s.includes('mencapai kompetensi') ||
    s.includes('membudaya') ||
    s.includes('optimal') ||
    s.includes('aman') && !s.includes('kurang') && !s.includes('rawan') ||
    s.includes('berkembang baik') ||
    s.includes('tinggi') && !s.includes('perlu')
  ) {
    return 'Baik';
  }
  if (
    s.includes('sedang') ||
    s.includes('cukup') ||
    s.includes('berkembang') ||
    s.includes('menerapkan') ||
    s.includes('merintis') ||
    s.includes('waspada')
  ) {
    return 'Sedang';
  }
  if (
    s.includes('kurang') ||
    s.includes('jauh di bawah') ||
    s.includes('di bawah kompetensi') ||
    s.includes('memerlukan perbaikan') ||
    s.includes('perlu intervensi') ||
    s.includes('perlu perhatian') ||
    s.includes('rendah') ||
    s.includes('rawan') ||
    s.includes('belum optimal') ||
    s.includes('pasif')
  ) {
    return 'Kurang';
  }
  return 'Belum Tersedia';
}

export function detectDirection(namaIndikator: string, deskripsi = ''): 'positif' | 'negatif' {
  const combined = `${namaIndikator} ${deskripsi}`.toLowerCase();
  // Official Rapor Pendidikan scores like "Iklim Keamanan Satuan Pendidikan" are positive (higher = safer).
  // Only mark negative if the indicator itself explicitly measures incidence/rate of negative events.
  const isPositiveComposite =
    combined.includes('iklim keamanan') ||
    combined.includes('iklim kebinekaan') ||
    combined.includes('iklim kesetaraan') ||
    combined.includes('iklim inklusivitas') ||
    combined.includes('pencegahan');
  if (isPositiveComposite) return 'positif';

  for (const kw of NEGATIVE_DIRECTION_KEYWORDS) {
    if (combined.includes(`tingkat ${kw}`) || combined.includes(`angka ${kw}`) || combined.includes(`persentase ${kw}`) || combined.includes(`kasus ${kw}`)) {
      return 'negatif';
    }
  }
  return 'positif';
}

export function calculateDelta(
  skorBerjalan: number | null,
  skorSebelumnya: number | null,
): number | null {
  if (skorBerjalan === null || skorSebelumnya === null) return null;
  if (!Number.isFinite(skorBerjalan) || !Number.isFinite(skorSebelumnya)) return null;
  return Number((skorBerjalan - skorSebelumnya).toFixed(2));
}

export function evaluateTrend(
  perubahan: number | null,
  arahPenilaian: 'positif' | 'negatif' = 'positif',
): { statusTren: TrendStatus; isImprovement: boolean | null } {
  if (perubahan === null || !Number.isFinite(perubahan)) {
    return { statusTren: 'Data tahun sebelumnya tidak tersedia', isImprovement: null };
  }
  if (Math.abs(perubahan) < 0.005) {
    return { statusTren: 'Tetap', isImprovement: null };
  }
  if (perubahan > 0) {
    return {
      statusTren: 'Meningkat',
      isImprovement: arahPenilaian === 'positif',
    };
  }
  return {
    statusTren: 'Menurun',
    isImprovement: arahPenilaian === 'negatif',
  };
}

/**
 * Smart Priority score (0–100) for ranking indicators objectively based on:
 * - Official achievement category (Kurang > Sedang > Baik)
 * - Score change (unfavorable drop increases urgency)
 * - Core dimension weight (Literasi/Numerasi/Karakter/Kualitas Pembelajaran/Iklim Keamanan)
 */
export function computePriorityScore(params: {
  kode: string;
  kategori: AchievementCategory;
  perubahan: number | null;
  arahPenilaian: 'positif' | 'negatif';
}): number {
  let score = 0;
  if (params.kategori === 'Kurang') score += 55;
  else if (params.kategori === 'Sedang') score += 32;
  else if (params.kategori === 'Baik') score += 10;
  else score += 20;

  if (params.perubahan !== null) {
    const unfavorableDelta =
      params.arahPenilaian === 'positif' ? -params.perubahan : params.perubahan;
    if (unfavorableDelta > 0) {
      score += Math.min(30, unfavorableDelta * 2.5);
    } else if (unfavorableDelta < 0) {
      score -= Math.min(8, Math.abs(unfavorableDelta) * 0.6);
    }
  }

  const code = (params.kode || '').toUpperCase().trim();
  if (code.startsWith('A.1') || code.startsWith('A.2') || code.startsWith('A.3')) score += 12;
  else if (code.startsWith('D.1') || code.startsWith('D.4') || code.startsWith('D.8')) score += 10;
  else if (code.startsWith('D.2') || code.startsWith('D.3')) score += 7;
  else if (code.startsWith('E.')) score += 5;

  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Flexible Excel header & column detector supporting varied Rapor Pendidikan layouts.
 */
export function detectColumnMapping(
  sheetName: string,
  rows: unknown[][],
): { mapping: ColumnMapping; headers: string[] } {
  let bestHeaderRow = 0;
  let bestScore = -1;

  const keywords = [
    'kode',
    'nomor indikator',
    'indikator',
    'nama indikator',
    'capaian',
    'kategori',
    'label',
    'skor',
    'nilai',
    'tahun lalu',
    'sebelumnya',
    'perubahan',
    'definisi',
    'deskripsi',
    'rekomendasi',
    'benahi',
    'dimensi',
  ];

  const scanLimit = Math.min(rows.length, 25);
  for (let r = 0; r < scanLimit; r++) {
    const row = rows[r] || [];
    const cells = row.map((c) => String(c ?? '').trim().toLowerCase()).filter(Boolean);
    if (cells.length < 2) continue;
    let score = 0;
    for (const cell of cells) {
      for (const kw of keywords) {
        if (cell.includes(kw)) score += 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestHeaderRow = r;
    }
  }

  const rawHeaders = (rows[bestHeaderRow] || []).map((c, idx) => {
    const s = String(c ?? '').trim();
    return s || `Kolom ${idx + 1}`;
  });

  const findHeader = (matchers: string[], exclude: string[] = [], taken?: Set<string>): string => {
    for (const m of matchers) {
      const found = rawHeaders.find((h) => {
        if (taken && taken.has(h)) return false;
        const lower = h.toLowerCase();
        return lower.includes(m) && !exclude.some((ex) => lower.includes(ex));
      });
      if (found) return found;
    }
    return '';
  };

  // Detect columns containing year numbers (e.g. "Skor Rapor 2026" vs "Skor Rapor 2025")
  const scoreExcludeCommon = [
    'perubahan',
    'selisih',
    'delta',
    'kenaikan',
    'penurunan',
    'rentang',
    'dari tahun lalu',
    'peringkat',
    'kuartil',
    'persentil',
    'label',
    'definisi',
    'deskripsi',
    'warna',
    'status',
    'sumber',
    'inspirasi',
    'rekomendasi',
  ];

  const takenScoreCols = new Set<string>();
  const kode = findHeader([
    'kode indikator',
    'no. indikator',
    'nomor indikator',
    'kode',
    'id indikator',
    'no indikator',
  ]);
  const nama = findHeader(
    ['nama indikator', 'indikator prioritas', 'indikator', 'aspek'],
    ['kode', 'nomor', 'no.', 'skor', 'capaian', 'label', 'definisi', 'deskripsi', 'rekomendasi', 'inspirasi', 'kegiatan'],
  );
  const dimensi = findHeader(['dimensi', 'standar', 'kategori indikator', 'pilar', 'sub indikator']);
  const capaianLabel = findHeader(
    ['label capaian', 'capaian tahun berjalan', 'kategori capaian', 'predikat', 'status capaian', 'capaian', 'kategori'],
    ['definisi', 'deskripsi', 'skor', 'perubahan', 'rentang', 'inspirasi', 'rekomendasi'],
  );

  // Pick newest year score column first for skorBerjalan
  let skorBerjalan = '';
  const yearScoreCols = rawHeaders
    .map((h) => {
      const lower = h.toLowerCase();
      if (!/(skor|nilai|capaian)/.test(lower)) return null;
      if (scoreExcludeCommon.some((ex) => lower.includes(ex))) return null;
      if (/(sebelum|lalu)/.test(lower)) return null;
      const yearMatch = lower.match(/\b(202[0-9])\b/);
      return { header: h, year: yearMatch ? Number(yearMatch[1]) : 0 };
    })
    .filter((x): x is { header: string; year: number } => x !== null)
    .sort((a, b) => b.year - a.year);

  if (yearScoreCols.length > 0 && yearScoreCols[0].year > 0) {
    skorBerjalan = yearScoreCols[0].header;
  } else {
    skorBerjalan = findHeader(
      ['skor tahun berjalan', 'skor rapor', 'skor tahun ini', 'skor saat ini', 'nilai tahun berjalan', 'skor akhir', 'skor'],
      [...scoreExcludeCommon, 'sebelum', 'lalu', '2022', '2023', '2024'],
    );
  }
  if (skorBerjalan) takenScoreCols.add(skorBerjalan);

  // Pick previous year score column without colliding with skorBerjalan
  let skorSebelumnya = '';
  const prevByYear = yearScoreCols.find((x) => !takenScoreCols.has(x.header) && x.year > 0);
  if (prevByYear) {
    skorSebelumnya = prevByYear.header;
  } else {
    skorSebelumnya = findHeader(
      [
        'skor tahun sebelumnya',
        'skor tahun lalu',
        'skor sebelumnya',
        'nilai tahun sebelumnya',
        'nilai tahun lalu',
        'tahun lalu',
        'sebelumnya',
      ],
      scoreExcludeCommon,
      takenScoreCols,
    );
  }

  const deskripsi = findHeader(['definisi capaian', 'definisi', 'deskripsi', 'penjelasan', 'uraian indikator', 'makna']);
  const rekomendasiSumber = findHeader(['inspirasi benahi', 'rekomendasi', 'kegiatan benahi', 'benahi']);

  return {
    headers: rawHeaders,
    mapping: {
      sheetName,
      headerRow: bestHeaderRow,
      kode,
      nama,
      dimensi,
      capaianLabel,
      skorBerjalan,
      skorSebelumnya,
      deskripsi,
      rekomendasiSumber,
    },
  };
}

export interface ValidationResult {
  indicators: RaporIndicator[];
  validCount: number;
  warningCount: number;
  errorCount: number;
  issues: string[];
  errorIssues: string[];
  warningIssues: string[];
}

function isFootnoteRow(nama: string): boolean {
  const lower = nama.trim().toLowerCase();
  if (!lower) return true;
  if (
    lower.startsWith('sumber:') ||
    lower.startsWith('catatan:') ||
    lower.startsWith('keterangan:') ||
    lower.startsWith('*)') ||
    lower.startsWith('disclaimer:') ||
    lower === 'nama indikator' ||
    lower === 'indikator'
  ) {
    return true;
  }
  return false;
}

export function parseAndValidateRows(
  rows: unknown[][],
  headers: string[],
  mapping: ColumnMapping,
): ValidationResult {
  const colIndex = (name: string) => (name ? headers.indexOf(name) : -1);
  const idxKode = colIndex(mapping.kode);
  const idxNama = colIndex(mapping.nama);
  const idxDimensi = colIndex(mapping.dimensi);
  const idxCapaian = colIndex(mapping.capaianLabel);
  const idxSkorNow = colIndex(mapping.skorBerjalan);
  const idxSkorPrev = colIndex(mapping.skorSebelumnya);
  const idxDesk = colIndex(mapping.deskripsi);
  const idxRekom = colIndex(mapping.rekomendasiSumber);

  const errorIssues: string[] = [];
  const warningIssues: string[] = [];
  if (idxNama === -1) {
    errorIssues.push('Kolom Nama Indikator belum dipetakan.');
    return {
      indicators: [],
      validCount: 0,
      warningCount: 0,
      errorCount: 1,
      issues: errorIssues,
      errorIssues,
      warningIssues,
    };
  }

  const indicators: RaporIndicator[] = [];
  const seenCodes = new Set<string>();
  let warningCount = 0;
  let errorCount = 0;

  for (let r = mapping.headerRow + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const nama = String(row[idxNama] ?? '').trim();
    if (!nama || isFootnoteRow(nama)) continue;

    const rawKode = idxKode >= 0 ? String(row[idxKode] ?? '').trim() : '';
    const kode = rawKode || `IND.${indicators.length + 1}`;
    const codeKey = kode.toUpperCase();

    if (seenCodes.has(codeKey)) {
      warningCount++;
      warningIssues.push(`Baris ${r + 1}: Indikator duplikat terdeteksi (${kode} – ${nama}).`);
      continue;
    }
    seenCodes.add(codeKey);

    const dimensi = idxDimensi >= 0 ? String(row[idxDimensi] ?? '').trim() : 'Umum';
    const capaianLabel = idxCapaian >= 0 ? String(row[idxCapaian] ?? '').trim() : '';
    const rawNow = idxSkorNow >= 0 ? row[idxSkorNow] : null;
    const rawPrev = idxSkorPrev >= 0 ? row[idxSkorPrev] : null;

    const skorBerjalan = parseFlexibleNumber(rawNow);
    const skorSebelumnya = parseFlexibleNumber(rawPrev);

    const rawNowStr = String(rawNow ?? '').trim();
    const rawNowLower = rawNowStr.toLowerCase();
    const isKnownMissingNow =
      !rawNowStr ||
      MISSING_NUMERIC_MARKERS.some(
        (m) => rawNowLower === m || (m.length >= 8 && rawNowLower.includes(m)),
      );

    if (idxSkorNow >= 0 && rawNowStr && !isKnownMissingNow && skorBerjalan === null) {
      errorCount++;
      errorIssues.push(
        `Baris ${r + 1} (${kode}): Kolom skor berjalan berisi teks "${rawNowStr.slice(0, 48)}" — periksa pemetaan kolom Skor Tahun Berjalan.`,
      );
    }

    const rawPrevStr = String(rawPrev ?? '').trim();
    const rawPrevLower = rawPrevStr.toLowerCase();
    const isKnownMissingPrev =
      !rawPrevStr ||
      MISSING_NUMERIC_MARKERS.some(
        (m) => rawPrevLower === m || (m.length >= 8 && rawPrevLower.includes(m)),
      );
    if (idxSkorPrev >= 0 && rawPrevStr && !isKnownMissingPrev && skorSebelumnya === null) {
      warningCount++;
      warningIssues.push(
        `Baris ${r + 1} (${kode}): Kolom skor sebelumnya berisi teks "${rawPrevStr.slice(0, 48)}" — diperlakukan sebagai data tidak tersedia.`,
      );
    }

    const kategori = normalizeCategoryFromLabel(capaianLabel);
    if (!capaianLabel) {
      warningCount++;
      warningIssues.push(`Baris ${r + 1} (${kode}): Label capaian resmi kosong (kategori diset Belum Tersedia).`);
    }

    const deskripsi = idxDesk >= 0 ? String(row[idxDesk] ?? '').trim() : '';
    const rekomendasiSumber = idxRekom >= 0 ? String(row[idxRekom] ?? '').trim() : '';
    const arahPenilaian = detectDirection(nama, deskripsi);
    const perubahan = calculateDelta(skorBerjalan, skorSebelumnya);
    const { statusTren } = evaluateTrend(perubahan, arahPenilaian);
    const skorPrioritas = computePriorityScore({
      kode,
      kategori,
      perubahan,
      arahPenilaian,
    });

    const hasIssue = kategori === 'Kurang' || kategori === 'Sedang' || (perubahan !== null && ((arahPenilaian === 'positif' && perubahan < 0) || (arahPenilaian === 'negatif' && perubahan > 0)));
    const masalahBukti = hasIssue
      ? `Capaian indikator ${nama} (${kode}) tercatat "${capaianLabel || 'Belum Tersedia'}"${skorBerjalan !== null ? ` dengan skor ${formatNumberId(skorBerjalan)}` : ''}${perubahan !== null ? ` (${statusTren} ${formatNumberId(Math.abs(perubahan))} poin dari tahun sebelumnya)` : ''}.`
      : `Capaian indikator ${nama} (${kode}) sudah berada pada kondisi "${capaianLabel || 'Baik'}" dan perlu dipertahankan.`;

    const akarMasalahDugaan = hasIssue
      ? `[Perlu Verifikasi Sekolah] Dugaan awal yang perlu dikonfirmasi melalui diskusi guru/observer: efektivitas praktik pembelajaran, ketersediaan bahan ajar/sarana pendukung, atau konsistensi program sekolah terkait ${nama.toLowerCase()}.`
      : 'Tidak ditemukan indikasi penurunan utama pada data. Lakukan refleksi rutin untuk menjaga konsistensi mutu.';

    const rekomendasiPembenahan =
      rekomendasiSumber ||
      (hasIssue
        ? `Susun rencana tindak lanjut terukur bersama komunitas belajar guru untuk memperkuat ${nama.toLowerCase()} berdasarkan hasil verifikasi lapangan.`
        : `Pertahankan praktik baik pada ${nama.toLowerCase()} dan bagikan pengalaman melalui komunitas belajar sekolah.`);

    indicators.push({
      id: sanitizeId(`${kode}-${indicators.length + 1}`, 'ind'),
      kode,
      nama,
      dimensi: dimensi || 'Umum',
      capaianLabel: capaianLabel || 'Belum Tersedia',
      kategori,
      skorBerjalan,
      skorSebelumnya,
      perubahan,
      arahPenilaian,
      statusTren,
      deskripsi,
      rekomendasiSumber,
      masalahBukti,
      akarMasalahDugaan,
      buktiPendukung: `Data Rapor Pendidikan (${kode})${skorBerjalan !== null ? `, Skor Berjalan: ${formatNumberId(skorBerjalan)}` : ''}${skorSebelumnya !== null ? `, Skor Sebelumnya: ${formatNumberId(skorSebelumnya)}` : ''}.`,
      rekomendasiPembenahan,
      alasanPemilihan: hasIssue
        ? `Diprioritaskan berdasarkan kategori "${capaianLabel || kategori}" dan tren "${statusTren}".`
        : 'Pemeliharaan mutu dan keberlanjutan praktik baik.',
      sasaranPerubahan: `Meningkatkan capaian dan kualitas layanan pada indikator ${nama}.`,
      indikatorKeberhasilan: `Terlaksananya kegiatan pembenahan dan membaiknya capaian ${nama} pada evaluasi periode berikutnya.`,
      sumberAnalisis: 'aturan',
      skorPrioritas,
      isPrioritas: false,
    });
  }

  const combinedIssues = [...errorIssues, ...warningIssues].slice(0, 60);
  return {
    indicators,
    validCount: indicators.length,
    warningCount,
    errorCount,
    issues: combinedIssues,
    errorIssues: errorIssues.slice(0, 40),
    warningIssues: warningIssues.slice(0, 40),
  };
}

/**
 * Preserve user-selected priority flags when re-mapping an already-analyzed Rapor Pendidikan file.
 */
export function preservePriorityFlags(
  nextIndicators: RaporIndicator[],
  existingIndicators: RaporIndicator[],
): RaporIndicator[] {
  const prioCodes = new Set(
    existingIndicators
      .filter((i) => i.isPrioritas)
      .map((i) => i.kode.trim().toUpperCase()),
  );
  if (prioCodes.size === 0) return nextIndicators;
  return nextIndicators.map((ind) =>
    prioCodes.has(ind.kode.trim().toUpperCase()) ? { ...ind, isPrioritas: true } : ind,
  );
}

/**
 * Deterministic 4-year RKJM generator from approved priorities.
 * Spreads programs evenly across the 4 years without repeating the same activity unnecessarily.
 */
export function generateRkjmFromPriorities(
  priorities: PriorityItem[],
  rkjmYears: number[],
  existingRkjm: RkjmProgram[] = [],
): RkjmProgram[] {
  const approved = priorities.filter((p) => p.statusPersetujuan === 'Disetujui');
  const years = rkjmYears.length === 4 ? rkjmYears : [2027, 2028, 2029, 2030];

  const existingByPriority = new Set(existingRkjm.map((r) => r.priorityId).filter(Boolean));
  const generated: RkjmProgram[] = [...existingRkjm];

  const inferBidang = (kode: string): string => {
    const k = kode.toUpperCase();
    if (k.startsWith('A.')) return 'Standar Kompetensi Lulusan & Mutu Pembelajaran';
    if (k.startsWith('D.1') || k.startsWith('D.2')) return 'Standar Proses & Pengembangan Guru';
    if (k.startsWith('D.3') || k.startsWith('E.')) return 'Standar Pengelolaan & Kepemimpinan';
    if (k.startsWith('D.4') || k.startsWith('D.6') || k.startsWith('D.8') || k.startsWith('D.10')) {
      return 'Iklim Sekolah Aman, Inklusif & Berkebinekaan';
    }
    return 'Pengembangan Mutu Satuan Pendidikan';
  };

  approved.forEach((p, index) => {
    if (existingByPriority.has(p.id)) return;
    // Use chosen execution year if inside rkjmYears; otherwise distribute across 4 years round-robin
    const chosenYear = years.includes(p.tahunPelaksanaan)
      ? p.tahunPelaksanaan
      : years[index % years.length];
    const followUpIdx = years.indexOf(chosenYear);
    const assignedYears =
      p.kategori === 'Kurang' && followUpIdx >= 0 && followUpIdx < years.length - 1
        ? [chosenYear, years[followUpIdx + 1]]
        : [chosenYear];

    generated.push({
      id: sanitizeId(`rkjm-${p.kode}-${Date.now()}-${index}`, 'rkjm'),
      priorityId: p.id,
      kodeIndikator: p.kode,
      bidangProgram: inferBidang(p.kode),
      identifikasiMasalah: p.masalah,
      akarMasalah: p.akarMasalah,
      programStrategis: `Penguatan ${p.nama}`,
      kegiatan: p.kegiatanPembenahan || p.rekomendasi,
      tujuan: `Mengatasi masalah pada ${p.nama} dan meningkatkan mutu layanan belajar.`,
      indikatorKeberhasilan: p.indikatorKeberhasilan,
      target:
        p.kategori === 'Kurang'
          ? 'Peningkatan minimal 1 tingkat kategori capaian dalam 1–2 tahun'
          : 'Peningkatan skor berkelanjutan dan pemeliharaan praktik baik',
      tahunPelaksanaan: assignedYears,
      penanggungJawab: p.penanggungJawab || 'Kepala Sekolah & Tim Pengembang Sekolah',
      estimasiAnggaran: 0, // User fills verified budget in ARKAS / RKJM — never fabricate prices
    });
  });

  return generated;
}

/**
 * Deterministic RKT/RKJP generator pulling approved priorities for a chosen budget year.
 */
export function generateRktFromPriorities(
  priorities: PriorityItem[],
  rkjm: RkjmProgram[],
  tahunAnggaran: number,
  existingRkt: RktActivity[] = [],
): RktActivity[] {
  const approved = priorities.filter((p) => p.statusPersetujuan === 'Disetujui');
  const existingKeys = new Set(existingRkt.map((a) => `${a.priorityId || ''}::${a.tahunAnggaran}`));
  const result: RktActivity[] = [...existingRkt];

  approved.forEach((p, idx) => {
    const key = `${p.id}::${tahunAnggaran}`;
    if (existingKeys.has(key)) return;
    const linkedRkjm = rkjm.find((r) => r.priorityId === p.id);
    // Include if assigned to this budget year or if RKJM covers this year
    const matchesYear =
      p.tahunPelaksanaan === tahunAnggaran ||
      (linkedRkjm && linkedRkjm.tahunPelaksanaan.includes(tahunAnggaran));
    if (!matchesYear && approved.length > 0 && p.tahunPelaksanaan !== tahunAnggaran) {
      // Still skip items strictly scheduled for future years unless no match
      return;
    }

    result.push({
      id: sanitizeId(`rkt-${p.kode}-${tahunAnggaran}-${idx}`, 'rkt'),
      rkjmId: linkedRkjm?.id ?? null,
      priorityId: p.id,
      kodeIndikator: p.kode,
      tahunAnggaran,
      identifikasiMasalah: p.masalah,
      akarMasalah: p.akarMasalah,
      kegiatanPembenahan: p.kegiatanPembenahan || p.rekomendasi,
      implementasi: `Pelaksanaan bertahap melalui perencanaan, pendampingan guru, implementasi kelas, dan evaluasi hasil pada ${p.nama}.`,
      tujuanKegiatan: linkedRkjm?.tujuan || `Meningkatkan capaian indikator ${p.nama}.`,
      sasaran: p.sasaran || 'Pendidik, Tenaga Kependidikan, dan Peserta Didik',
      indikatorKeberhasilan: p.indikatorKeberhasilan,
      target: linkedRkjm?.target || '100% kegiatan terlaksana sesuai jadwal tahun berjalan',
      waktuPelaksanaan: `Semester 1–2 (${tahunAnggaran})`,
      penanggungJawab: p.penanggungJawab || 'Tim Pengembang Sekolah',
      estimasiAnggaran: linkedRkjm?.estimasiAnggaran || 0,
      realisasiTarget: '',
      persentasePelaksanaan: 0,
      buktiKegiatan: '',
      statusTindakLanjut: 'Belum Dimulai',
    });
  });

  return result;
}

export interface ArkasRecap {
  totalAnggaran: number;
  sisaPagu: number;
  persenSerapan: number;
  bySumberDana: { sumberDana: FundingSource; total: number; count: number }[];
  byProgram: { program: string; total: number; count: number }[];
  byKegiatan: { kegiatan: string; program: string; total: number; count: number }[];
}

export function calculateLineTotal(volume: number, hargaSatuan: number): number {
  const v = Number.isFinite(volume) && volume >= 0 ? volume : 0;
  const h = Number.isFinite(hargaSatuan) && hargaSatuan >= 0 ? hargaSatuan : 0;
  return Math.round(v * h);
}

export function buildArkasRecap(items: ArkasItem[], paguAnggaran: number): ArkasRecap {
  let totalAnggaran = 0;
  const sumberMap = new Map<FundingSource, { total: number; count: number }>();
  const progMap = new Map<string, { total: number; count: number }>();
  const kegMap = new Map<string, { program: string; total: number; count: number }>();

  for (const item of items) {
    const lineTotal = calculateLineTotal(item.volume, item.hargaSatuan);
    totalAnggaran += lineTotal;

    const sEntry = sumberMap.get(item.sumberDana) || { total: 0, count: 0 };
    sEntry.total += lineTotal;
    sEntry.count += 1;
    sumberMap.set(item.sumberDana, sEntry);

    const pKey = item.program || 'Tanpa Program';
    const pEntry = progMap.get(pKey) || { total: 0, count: 0 };
    pEntry.total += lineTotal;
    pEntry.count += 1;
    progMap.set(pKey, pEntry);

    const kKey = item.kegiatan || 'Tanpa Kegiatan';
    const kEntry = kegMap.get(kKey) || { program: pKey, total: 0, count: 0 };
    kEntry.total += lineTotal;
    kEntry.count += 1;
    kegMap.set(kKey, kEntry);
  }

  const safePagu = Number.isFinite(paguAnggaran) && paguAnggaran >= 0 ? paguAnggaran : 0;
  const sisaPagu = safePagu - totalAnggaran;
  const persenSerapan = safePagu > 0 ? Math.min(999, Math.round((totalAnggaran / safePagu) * 1000) / 10) : 0;

  return {
    totalAnggaran,
    sisaPagu,
    persenSerapan,
    bySumberDana: Array.from(sumberMap.entries())
      .map(([sumberDana, v]) => ({ sumberDana, ...v }))
      .sort((a, b) => b.total - a.total),
    byProgram: Array.from(progMap.entries())
      .map(([program, v]) => ({ program, ...v }))
      .sort((a, b) => b.total - a.total),
    byKegiatan: Array.from(kegMap.entries())
      .map(([kegiatan, v]) => ({ kegiatan, ...v }))
      .sort((a, b) => b.total - a.total),
  };
}

export function computeArkasByRkt(arkas: ArkasItem[], rktId: string): number {
  return arkas
    .filter((i) => i.rktId === rktId)
    .reduce((acc, i) => acc + calculateLineTotal(i.volume, i.hargaSatuan), 0);
}

/**
 * Document completeness validation checklist for Dashboard & Dokumen PBD.
 */
export function validateCompleteness(
  school: SchoolIdentity,
  data: PeriodData,
): CompletenessCheckItem[] {
  const hasSchool =
    school.nama.trim().length > 0 &&
    school.npsn.trim().length > 0 &&
    school.kepalaSekolah.trim().length > 0;
  const hasUpload = data.uploads.some((u) => u.jenis === 'rapor') || data.indicators.length > 0;
  const hasAnalysis = data.indicators.length > 0 && (Boolean(data.lastAnalyzedAt) || data.indicators.some((i) => i.masalahBukti.trim().length > 0));
  const approvedPriorities = data.priorities.filter((p) => p.statusPersetujuan === 'Disetujui');
  const hasPriorities = approvedPriorities.length > 0;
  const hasRkjm = data.rkjm.length > 0;
  const hasRkt = data.rkt.length > 0;
  const hasArkas = data.arkas.length > 0;
  const hasNarrative =
    data.period.docNarratives.pendahuluan.trim().length > 0 &&
    data.period.docSettings.namaKepalaSekolah.trim().length > 0;

  return [
    {
      id: 'sekolah',
      label: 'Identitas Sekolah',
      status: hasSchool ? 'Selesai' : 'Perlu Ditinjau',
      completed: hasSchool,
      hint: hasSchool ? 'Data satuan pendidikan lengkap.' : 'Lengkapi Nama Sekolah, NPSN, dan Kepala Sekolah.',
      section: 'sekolah',
    },
    {
      id: 'rapor',
      label: 'Rapor Pendidikan',
      status: hasUpload ? 'Selesai' : 'Belum Diunggah',
      completed: hasUpload,
      hint: hasUpload ? `${data.indicators.length} indikator siap dianalisis.` : 'Unggah file Excel Rapor Pendidikan.',
      section: 'rapor',
    },
    {
      id: 'analisis',
      label: 'Hasil Analisis',
      status: !hasUpload ? 'Belum Diproses' : hasAnalysis ? 'Selesai' : 'Dalam Proses',
      completed: hasAnalysis,
      hint: hasAnalysis ? 'Capaian, tren, masalah & rekomendasi tersedia.' : 'Jalankan Analisis Rapor Pendidikan.',
      section: 'analisis',
    },
    {
      id: 'prioritas',
      label: 'Prioritas Pembenahan',
      status: hasPriorities ? 'Selesai' : data.priorities.length > 0 ? 'Perlu Ditinjau' : 'Belum Diproses',
      completed: hasPriorities,
      hint: hasPriorities
        ? `${approvedPriorities.length} prioritas telah disetujui.`
        : 'Pilih dan setujui indikator prioritas pembenahan.',
      section: 'prioritas',
    },
    {
      id: 'rkjm',
      label: 'RKJM (4 Tahun)',
      status: hasRkjm ? 'Selesai' : hasPriorities ? 'Dalam Proses' : 'Belum Diproses',
      completed: hasRkjm,
      hint: hasRkjm ? `${data.rkjm.length} program strategis tersusun.` : 'Generate RKJM Otomatis dari prioritas disetujui.',
      section: 'rkjm',
    },
    {
      id: 'rkt',
      label: 'RKT / RKJP',
      status: hasRkt ? 'Selesai' : hasPriorities ? 'Dalam Proses' : 'Belum Diproses',
      completed: hasRkt,
      hint: hasRkt ? `${data.rkt.length} kegiatan tahunan terjadwal.` : 'Isi RKT otomatis dari prioritas disetujui.',
      section: 'rkt',
    },
    {
      id: 'arkas',
      label: 'Lembar Kerja ARKAS',
      status: hasArkas ? 'Selesai' : hasRkt ? 'Dalam Proses' : 'Belum Diproses',
      completed: hasArkas,
      hint: hasArkas ? `${data.arkas.length} rincian belanja tercatat.` : 'Tambahkan rincian belanja untuk kegiatan RKT.',
      section: 'arkas',
    },
    {
      id: 'dokumen',
      label: 'Dokumen PBD',
      status:
        hasSchool && hasAnalysis && hasRkjm && hasRkt && hasArkas && hasNarrative
          ? 'Selesai'
          : hasAnalysis || hasRkjm
          ? 'Perlu Ditinjau'
          : 'Belum Diproses',
      completed: hasSchool && hasAnalysis && hasRkjm && hasRkt && hasArkas && hasNarrative,
      hint: hasNarrative ? 'Siap pratinjau dan ekspor A4 (PDF/Word).' : 'Lengkapi narasi & lembar pengesahan Dokumen PBD.',
      section: 'dokumen',
    },
  ];
}

export function matchArkasReference(
  uraian: string,
  refs: ArkasReferenceItem[],
): ArkasReferenceItem | null {
  const q = (uraian || '').trim().toLowerCase();
  if (!q || refs.length === 0) return null;
  return (
    refs.find(
      (r) =>
        r.uraianStandar.toLowerCase().includes(q) ||
        r.namaKegiatan.toLowerCase().includes(q) ||
        q.includes(r.uraianStandar.toLowerCase().slice(0, 12)),
    ) || null
  );
}
