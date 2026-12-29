export interface AiRequestResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  aborted?: boolean;
  status?: number;
}

export async function postAiJson<T>(
  url: string,
  payload: unknown,
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<AiRequestResult<T>> {
  const timeoutMs = options?.timeoutMs ?? 65000;
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (options?.signal) {
    if (options.signal.aborted) {
      return { ok: false, aborted: true };
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      credentials: 'same-origin',
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const rawText = await res.text();
    let parsed: Record<string, unknown> | null = null;
    if (rawText.trim()) {
      try {
        const candidate = JSON.parse(rawText);
        if (candidate && typeof candidate === 'object') {
          parsed = candidate as Record<string, unknown>;
        }
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const serverMessage =
        parsed && typeof parsed.error === 'string' && parsed.error.trim()
          ? parsed.error.trim()
          : '';
      if (serverMessage) {
        return { ok: false, status: res.status, error: serverMessage };
      }
      if (res.status === 502 || res.status === 504) {
        return {
          ok: false,
          status: res.status,
          error: `Waktu tunggu server AI habis (HTTP ${res.status}). Coba jalankan kembali dalam jumlah indikator lebih kecil.`,
        };
      }
      if (res.status === 413) {
        return {
          ok: false,
          status: res.status,
          error: 'Ukuran data indikator terlalu besar untuk dikirim sekaligus.',
        };
      }
      if (res.status === 404) {
        let backendAlive = false;
        try {
          const probe = await fetch('/api/health', {
            method: 'GET',
            headers: { Accept: 'application/json' },
            credentials: 'same-origin',
          });
          if (probe.ok) {
            const ct = probe.headers.get('content-type') || '';
            backendAlive = ct.includes('application/json');
          }
        } catch {
          backendAlive = false;
        }
        return {
          ok: false,
          status: res.status,
          error: backendAlive
            ? `Endpoint ${url} tidak tersedia pada server aktif (HTTP 404). Muat ulang halaman lalu coba lagi.`
            : 'Backend layanan AI (/api) belum aktif pada alamat aplikasi yang sedang dibuka. Pastikan Anda mengakses aplikasi melalui server penuh (bukan halaman statis) atau lakukan muat ulang/deploy ulang.',
        };
      }
      return {
        ok: false,
        status: res.status,
        error: `Server analisis AI mengembalikan galat (HTTP ${res.status}).`,
      };
    }

    if (!parsed) {
      return {
        ok: false,
        status: res.status,
        error: 'Respons server analisis AI tidak berformat JSON yang valid. Coba ulangi beberapa saat lagi.',
      };
    }

    return { ok: true, status: res.status, data: parsed as T };
  } catch (err) {
    if (timedOut) {
      return {
        ok: false,
        error: 'Permintaan ke server analisis AI melewati batas waktu. Coba lagi atau analisis per indikator.',
      };
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, aborted: true };
    }
    return {
      ok: false,
      error: 'Koneksi ke server analisis AI terputus. Periksa jaringan internet Anda lalu coba kembali.',
    };
  } finally {
    window.clearTimeout(timer);
    if (options?.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function truncateText(value: string | undefined, max: number): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}
