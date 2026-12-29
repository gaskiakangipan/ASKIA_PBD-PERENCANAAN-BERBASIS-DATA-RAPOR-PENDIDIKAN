import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '2mb' }));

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

function extractGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Kuota layanan AI sedang penuh. Coba beberapa saat lagi.',
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Kunci API Gemini tidak valid atau belum aktif. Periksa pengaturan Secrets.',
    };
  }
  return {
    status: 500,
    message: `Gagal memproses analisis AI: ${msg.slice(0, 220)}`,
  };
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
});

const IndicatorSchema = z.object({
  id: z.string().max(128),
  kode: z.string().max(40),
  nama: z.string().max(240),
  capaianLabel: z.string().max(160),
  kategori: z.string().max(40),
  skorBerjalan: z.number().nullable(),
  skorSebelumnya: z.number().nullable(),
  perubahan: z.number().nullable(),
  statusTren: z.string().max(80),
  deskripsi: z.string().max(600).optional(),
  rekomendasiSumber: z.string().max(600).optional(),
});

const AnalyzeBodySchema = z.object({
  schoolName: z.string().max(200),
  jenjang: z.string().max(40),
  indicators: z.array(IndicatorSchema).min(1).max(30),
});

app.post('/api/ai/analyze', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    sendAiMissingKey(res);
    return;
  }
  const parsed = AnalyzeBodySchema.safeParse(req.body);
  if (!parsed.success) {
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
      '- Bedakan secara tegas antara masalah yang langsung ditunjukkan data (masalahBukti) dan dugaan akar masalah yang perlu diverifikasi sekolah (awall dengan "[Perlu Verifikasi Sekolah]").',
      '- Jangan menganggap rekomendasi sebagai keputusan final sekolah.',
      'Data indikator (JSON):',
      JSON.stringify(indicators),
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'Anda adalah analis Perencanaan Berbasis Data (PBD) pendidikan Indonesia yang teliti, objektif, dan hanya menyimpulkan berdasarkan data yang diberikan. Jawab dalam format JSON sesuai skema.',
      generation_config: { thinking_level: 'low' },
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
    });

    const raw = interaction.output_text?.trim() || '{"analyses":[]}';
    const data = JSON.parse(raw);
    res.json(data);
  } catch (err) {
    const info = extractGeminiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

const SuggestArkasSchema = z.object({
  schoolName: z.string().max(200),
  kegiatan: z.string().max(300),
  program: z.string().max(300),
  sasaran: z.string().max(240).optional(),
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
      '- Berikan hargaSatuan = 0 agar diisi sendiri oleh sekolah sesuai SSH/SBM/SIPLah resmi.',
      '- Cantumkan satuan dan catatan verifikasi yang jelas.',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'Anda adalah pendamping perencanaan anggaran sekolah Indonesia. Jangan pernah mengarang kode rekening ARKAS atau harga satuan resmi. Gunakan bahasa Indonesia baku.',
      generation_config: { thinking_level: 'low' },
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
                required: ['subkegiatan', 'komponen', 'uraianBelanja', 'spesifikasi', 'satuan', 'keterangan'],
              },
            },
          },
          required: ['suggestions'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{"suggestions":[]}';
    res.json(JSON.parse(raw));
  } catch (err) {
    const info = extractGeminiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

const DraftNarrativeSchema = z.object({
  schoolName: z.string().max(200),
  jenjang: z.string().max(40),
  periodeLabel: z.string().max(120),
  totalIndikator: z.number(),
  jumlahBaik: z.number(),
  jumlahSedang: z.number(),
  jumlahKurang: z.number(),
  jumlahPrioritas: z.number(),
  totalAnggaran: z.number(),
  topPriorityNames: z.array(z.string().max(200)).max(10),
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

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'Anda adalah penyusun dokumen resmi pendidikan Indonesia. Gunakan bahasa formal baku, akurat sesuai angka yang diberikan, tanpa mengarang fakta sekolah.',
      generation_config: { thinking_level: 'low' },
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
    });

    const raw = interaction.output_text?.trim() || '{}';
    res.json(JSON.parse(raw));
  } catch (err) {
    const info = extractGeminiError(err);
    res.status(info.status).json({ error: info.message });
  }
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
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ASKIA PBD server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
