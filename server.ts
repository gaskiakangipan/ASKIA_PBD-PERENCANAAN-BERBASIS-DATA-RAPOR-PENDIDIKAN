import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const inline = process.argv.find((arg) => arg.startsWith(`${flag}=`));
  if (inline) {
    return inline.slice(flag.length + 1);
  }
  return undefined;
}

const app = express();
const cliPort = Number(readCliArg('--port'));
const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : Number(process.env.PORT || 3000);
const HOST = readCliArg('--host') || '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '4mb' }));

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sendAiMissingKey(res: Response): void {
  res.status(503).json({
    error:
      'Layanan AI belum dikonfigurasi. Periksa ketersediaan GEMINI_API_KEY pada pengaturan Secrets sebelum menjalankan analisis AI kualitatif.',
  });
}

function extractGeminiError(err: unknown): { status: number; message: string; retryable: boolean } {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Kuota layanan AI sedang penuh. Tunggu beberapa detik lalu coba lagi.',
      retryable: true,
    };
  }
  if (
    msg.includes('403') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID') ||
    lower.includes('api key not valid')
  ) {
    return {
      status: 403,
      message: 'Kunci API Gemini tidak valid atau belum aktif. Periksa pengaturan Secrets.',
      retryable: false,
    };
  }
  if (msg.includes('404') || msg.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'Model layanan AI tidak ditemukan. Silakan hubungi pengelola aplikasi.',
      retryable: false,
    };
  }
  if (
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('INTERNAL') ||
    lower.includes('timeout') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset')
  ) {
    return {
      status: 503,
      message: 'Server AI sedang sibuk atau koneksi sementara terputus. Coba ulangi beberapa saat lagi.',
      retryable: true,
    };
  }
  return {
    status: 500,
    message: `Gagal memproses analisis AI: ${msg.slice(0, 220)}`,
    retryable: false,
  };
}

function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    output_text?: string;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  if (Array.isArray(obj.steps)) {
    const parts: string[] = [];
    for (const step of obj.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === 'text' && typeof block.text === 'string') {
            parts.push(block.text);
          }
        }
      }
    }
    if (parts.length > 0) return parts.join('').trim();
  }
  return '';
}

function parseJsonResponse(rawText: string): unknown {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Respons AI tidak berformat JSON yang valid.');
  }
}

async function runWithRetry<T>(fn: () => Promise<T>, label: string): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const info = extractGeminiError(err);
    if (!info.retryable) throw err;
    console.warn(`[${label}] Transient AI error, retrying once:`, info.message);
    await new Promise((resolve) => setTimeout(resolve, 900));
    return await fn();
  }
}

const clampedStr = (max: number) =>
  z.string().transform((s) => {
    const trimmed = s.trim();
    return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
  });

const optionalClampedStr = (max: number) =>
  z
    .string()
    .nullable()
    .optional()
    .transform((s) => {
      if (!s) return undefined;
      const trimmed = s.trim();
      if (!trimmed) return undefined;
      return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
    });

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
});

const IndicatorSchema = z.object({
  id: clampedStr(160),
  kode: clampedStr(60),
  nama: clampedStr(300),
  capaianLabel: clampedStr(200),
  kategori: clampedStr(60),
  skorBerjalan: z.number().nullable(),
  skorSebelumnya: z.number().nullable(),
  perubahan: z.number().nullable(),
  statusTren: clampedStr(120),
  deskripsi: optionalClampedStr(800),
  rekomendasiSumber: optionalClampedStr(800),
});

const AnalyzeBodySchema = z.object({
  schoolName: clampedStr(240),
  jenjang: clampedStr(60),
  indicators: z.array(IndicatorSchema).min(1).max(15),
});

const AnalyzeOutputSchema = z.object({
  analyses: z.array(
    z.object({
      id: z.string(),
      masalahBukti: z.string().default(''),
      akarMasalahDugaan: z.string().default(''),
      rekomendasiPembenahan: z.string().default(''),
      alasanPemilihan: z.string().default(''),
      sasaranPerubahan: z.string().default(''),
      indikatorKeberhasilan: z.string().default(''),
    }),
  ),
});

app.post('/api/ai/analyze', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    sendAiMissingKey(res);
    return;
  }
  const parsed = AnalyzeBodySchema.safeParse(req.body);
  if (!parsed.success) {
    console.warn('[/api/ai/analyze] Invalid body:', parsed.error.issues.slice(0, 3));
    res.status(400).json({ error: 'Format data indikator tidak valid.' });
    return;
  }
  const { schoolName, jenjang, indicators } = parsed.data;
  try {
    const prompt = [
      `Satuan pendidikan: ${schoolName} (Jenjang: ${jenjang}).`,
      'Tugas: Susun analisis kualitatif Perencanaan Berbasis Data (PBD) dalam bahasa Indonesia baku untuk setiap indikator berikut.',
      'Aturan ketat:',
      '- DILARANG mengarang skor, angka statistik baru, atau fakta sekolah yang tidak tertulis di data.',
      '- Tulis setiap field secara ringkas, jelas, dan padat (1 sampai 2 kalimat efektif).',
      '- Bedakan secara tegas antara masalah yang langsung ditunjukkan data (masalahBukti) dan dugaan akar masalah yang perlu diverifikasi sekolah (awali dengan "[Perlu Verifikasi Sekolah]").',
      '- Jangan menganggap rekomendasi sebagai keputusan final sekolah.',
      '- Pastikan setiap objek pada array analyses menyertakan id persis sesuai data input.',
      'Data indikator (JSON):',
      JSON.stringify(indicators),
    ].join('\n');

    const interaction = await runWithRetry(
      () =>
        ai.interactions.create({
          model: 'gemini-helium',
          input: prompt,
          system_instruction:
            'Anda adalah analis Perencanaan Berbasis Data (PBD) pendidikan Indonesia yang teliti, objektif, ringkas, dan hanya menyimpulkan berdasarkan data yang diberikan. Jawab dalam format JSON sesuai skema.',
          generation_config: { thinking_level: 'minimal' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                analyses: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      masalahBukti: { type: 'string' },
                      akarMasalahDugaan: { type: 'string' },
                      rekomendasiPembenahan: { type: 'string' },
                      alasanPemilihan: { type: 'string' },
                      sasaranPerubahan: { type: 'string' },
                      indikatorKeberhasilan: { type: 'string' },
                    },
                    required: [
                      'id',
                      'masalahBukti',
                      'akarMasalahDugaan',
                      'rekomendasiPembenahan',
                      'alasanPemilihan',
                      'sasaranPerubahan',
                      'indikatorKeberhasilan',
                    ],
                  },
                },
              },
              required: ['analyses'],
            },
          },
        }),
      '/api/ai/analyze',
    );

    const raw = extractInteractionText(interaction);
    if (!raw) {
      res.status(502).json({ error: 'Respons analisis AI kosong. Silakan coba kembali.' });
      return;
    }
    const validated = AnalyzeOutputSchema.safeParse(parseJsonResponse(raw));
    if (!validated.success) {
      console.error('[/api/ai/analyze] Schema mismatch:', validated.error.issues.slice(0, 3));
      res.status(502).json({ error: 'Format hasil analisis AI tidak sesuai. Silakan coba kembali.' });
      return;
    }
    res.json(validated.data);
  } catch (err) {
    console.error('[/api/ai/analyze] Failed:', err instanceof Error ? err.message : err);
    const info = extractGeminiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

const SuggestArkasSchema = z.object({
  schoolName: clampedStr(240),
  kegiatan: clampedStr(400),
  program: clampedStr(400),
  sasaran: optionalClampedStr(300),
});

const SuggestArkasOutputSchema = z.object({
  suggestions: z.array(
    z.object({
      subkegiatan: z.string().default(''),
      komponen: z.string().default(''),
      uraianBelanja: z.string().default(''),
      spesifikasi: z.string().default(''),
      satuan: z.string().default('Paket'),
      keterangan: z.string().default(''),
    }),
  ),
});

app.post('/api/ai/suggest-arkas', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    sendAiMissingKey(res);
    return;
  }
  const parsed = SuggestArkasSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Data kegiatan untuk usulan ARKAS tidak valid.' });
    return;
  }
  const { schoolName, kegiatan, program, sasaran } = parsed.data;
  try {
    const prompt = [
      `Satuan pendidikan: ${schoolName}.`,
      `Program: ${program}.`,
      `Kegiatan RKT: ${kegiatan}.`,
      `Sasaran: ${sasaran || 'Warga sekolah'}.`,
      'Berikan 3 sampai 5 rekomendasi uraian belanja SEMENTARA yang relevan untuk kegiatan ini.',
      'Aturan ketat:',
      '- DILARANG mengarang kode rekening ARKAS, kode kegiatan resmi, atau standar harga satuan resmi.',
      '- Cantumkan satuan dan catatan verifikasi yang jelas.',
    ].join('\n');

    const interaction = await runWithRetry(
      () =>
        ai.interactions.create({
          model: 'gemini-helium',
          input: prompt,
          system_instruction:
            'Anda adalah pendamping perencanaan anggaran sekolah Indonesia. Jangan pernah mengarang kode rekening ARKAS atau harga satuan resmi. Gunakan bahasa Indonesia baku.',
          generation_config: { thinking_level: 'minimal' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                suggestions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      subkegiatan: { type: 'string' },
                      komponen: { type: 'string' },
                      uraianBelanja: { type: 'string' },
                      spesifikasi: { type: 'string' },
                      satuan: { type: 'string' },
                      keterangan: { type: 'string' },
                    },
                    required: [
                      'subkegiatan',
                      'komponen',
                      'uraianBelanja',
                      'spesifikasi',
                      'satuan',
                      'keterangan',
                    ],
                  },
                },
              },
              required: ['suggestions'],
            },
          },
        }),
      '/api/ai/suggest-arkas',
    );

    const raw = extractInteractionText(interaction);
    if (!raw) {
      res.status(502).json({ error: 'Respons usulan ARKAS AI kosong. Silakan coba kembali.' });
      return;
    }
    const validated = SuggestArkasOutputSchema.safeParse(parseJsonResponse(raw));
    if (!validated.success) {
      res.status(502).json({ error: 'Format usulan ARKAS AI tidak sesuai. Silakan coba kembali.' });
      return;
    }
    res.json(validated.data);
  } catch (err) {
    console.error('[/api/ai/suggest-arkas] Failed:', err instanceof Error ? err.message : err);
    const info = extractGeminiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

const DraftNarrativeSchema = z.object({
  schoolName: clampedStr(240),
  jenjang: clampedStr(60),
  periodeLabel: clampedStr(160),
  totalIndikator: z.number(),
  jumlahBaik: z.number(),
  jumlahSedang: z.number(),
  jumlahKurang: z.number(),
  jumlahPrioritas: z.number(),
  totalAnggaran: z.number(),
  topPriorityNames: z.array(clampedStr(260)).max(10),
});

const DraftNarrativeOutputSchema = z.object({
  kataPengantar: z.string().default(''),
  pendahuluan: z.string().default(''),
  gambaranUmum: z.string().default(''),
  rencanaTindakLanjut: z.string().default(''),
  monitoringEvaluasi: z.string().default(''),
  penutup: z.string().default(''),
});

app.post('/api/ai/draft-pbd-narrative', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    sendAiMissingKey(res);
    return;
  }
  const parsed = DraftNarrativeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Ringkasan data dokumen PBD tidak valid.' });
    return;
  }
  const d = parsed.data;
  try {
    const prompt = [
      'Susun draf narasi formal Dokumen Perencanaan Berbasis Data (PBD) dalam bahasa Indonesia baku berdasarkan fakta berikut (jangan mengarang angka atau informasi baru):',
      JSON.stringify(d),
    ].join('\n');

    const interaction = await runWithRetry(
      () =>
        ai.interactions.create({
          model: 'gemini-helium',
          input: prompt,
          system_instruction:
            'Anda adalah penyusun dokumen resmi pendidikan Indonesia. Gunakan bahasa formal baku, akurat sesuai angka yang diberikan, tanpa mengarang fakta sekolah.',
          generation_config: { thinking_level: 'minimal' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                kataPengantar: { type: 'string' },
                pendahuluan: { type: 'string' },
                gambaranUmum: { type: 'string' },
                rencanaTindakLanjut: { type: 'string' },
                monitoringEvaluasi: { type: 'string' },
                penutup: { type: 'string' },
              },
              required: [
                'kataPengantar',
                'pendahuluan',
                'gambaranUmum',
                'rencanaTindakLanjut',
                'monitoringEvaluasi',
                'penutup',
              ],
            },
          },
        }),
      '/api/ai/draft-pbd-narrative',
    );

    const raw = extractInteractionText(interaction);
    if (!raw) {
      res.status(502).json({ error: 'Respons draf narasi AI kosong. Silakan coba kembali.' });
      return;
    }
    const validated = DraftNarrativeOutputSchema.safeParse(parseJsonResponse(raw));
    if (!validated.success) {
      res.status(502).json({ error: 'Format draf narasi AI tidak sesuai. Silakan coba kembali.' });
      return;
    }
    res.json(validated.data);
  } catch (err) {
    console.error('[/api/ai/draft-pbd-narrative] Failed:', err instanceof Error ? err.message : err);
    const info = extractGeminiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

// Ensure unknown /api routes always return JSON rather than SPA index.html
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Return JSON errors for malformed request bodies or oversized payloads
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const anyErr = err as { type?: string; status?: number; message?: string };
  if (anyErr?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Ukuran data yang dikirim terlalu besar.' });
    return;
  }
  if (anyErr?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Format JSON permintaan tidak valid.' });
    return;
  }
  console.error('[server] Unhandled error:', anyErr?.message || err);
  res.status(anyErr?.status && anyErr.status >= 400 ? anyErr.status : 500).json({
    error: 'Terjadi kesalahan pada server.',
  });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    } else {
      console.warn(`[server] dist folder not found at ${distPath}`);
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`ASKIA PBD server listening on http://${HOST}:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
