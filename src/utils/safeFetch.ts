import type { AuthUser } from '../types/grades';

export type FetchErrorContext = 'api' | 'gas';

/**
 * Helper parsing respons HTTP JSON dengan aman agar error HTML/teks biasa
 * (seperti "The page could not be found" dari proxy/server) tidak memunculkan
 * pesan SyntaxError mentah "Unexpected token ... is not valid JSON".
 */
export async function readJsonSafely<T>(
  res: Response,
  context: FetchErrorContext = 'api'
): Promise<T> {
  const rawText = await res.text();
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const trimmed = rawText.trim();

  if (!trimmed) {
    throw new Error(
      res.ok
        ? 'Server mengembalikan respons kosong.'
        : context === 'gas'
          ? `Google Apps Script gagal merespons (HTTP ${res.status}). Pastikan deployment Web App /exec aktif.`
          : `Permintaan gagal (HTTP ${res.status}). Silakan coba lagi.`
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const looksLikeNotFound = res.status === 404 || /^the page c/i.test(trimmed);

    if (looksLikeNotFound) {
      if (context === 'gas') {
        throw new Error(
          'URL Web App Google Apps Script (/exec) tidak ditemukan (HTTP 404). Pastikan URL disalin lengkap dari deployment terbaru (Terapkan → Aplikasi Web → akses "Siapa saja").'
        );
      }
      throw new Error(
        'Layanan login server (/api) tidak aktif di alamat ini (HTTP 404). Gunakan tab Google Apps Script (/exec) atau klik Masuk Tanpa URL (Pratinjau).'
      );
    }

    if (
      contentType.includes('text/html') ||
      trimmed.startsWith('<!DOCTYPE') ||
      trimmed.startsWith('<html')
    ) {
      if (context === 'gas') {
        throw new Error(
          `Google Apps Script mengembalikan halaman HTML/login, bukan JSON (HTTP ${res.status}). Pastikan opsi "Yang memiliki akses" pada Deployment Aplikasi Web diatur ke "Siapa saja" (Anyone), lalu buat versi deployment baru.`
        );
      }
      throw new Error(
        `Server mengembalikan halaman HTML, bukan data JSON (HTTP ${res.status}). Jika Anda membuka versi pratinjau tanpa server, gunakan tab Google Apps Script (/exec) atau Masuk Tanpa URL (Pratinjau).`
      );
    }

    const preview = trimmed.replace(/\s+/g, ' ').slice(0, 80);
    throw new Error(`Respons server tidak valid (HTTP ${res.status}): ${preview}`);
  }
}

/**
 * Membentuk daftar kandidat URL API (mendukung root "/" maupun subpath proxy).
 */
export function buildApiCandidates(apiPath: string): string[] {
  const clean = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const candidates = [clean];
  if (typeof window !== 'undefined') {
    const pathname = window.location.pathname || '/';
    if (pathname !== '/' && pathname !== '/index.html') {
      const dir = pathname.endsWith('/')
        ? pathname
        : pathname.slice(0, pathname.lastIndexOf('/') + 1);
      const relative = `${dir}${clean.slice(1)}`;
      if (relative !== clean) {
        candidates.unshift(relative);
      }
    }
  }
  return candidates;
}

/**
 * Fetch ke endpoint API Express dengan deteksi otomatis prefix subpath jika root mengembalikan 404.
 */
export async function fetchApi(
  apiPath: string,
  init?: RequestInit
): Promise<{ response: Response; url: string }> {
  const candidates = buildApiCandidates(apiPath);
  let lastRes: Response | null = null;
  let lastUrl = candidates[0];

  for (const url of candidates) {
    const res = await fetch(url, init);
    lastRes = res;
    lastUrl = url;
    if (res.status !== 404) {
      return { response: res, url };
    }
  }

  return { response: lastRes!, url: lastUrl };
}

/**
 * Validasi ketat URL Web App Google Apps Script (hanya HTTPS pada script.google.com).
 */
export function validateGasWebAppUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Masukkan URL Web App Google Apps Script yang berakhiran /exec.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL tidak valid. Pastikan diawali https://script.google.com/macros/s/...');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL Google Apps Script wajib menggunakan https://.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'docs.google.com') {
    throw new Error(
      'Itu tautan Google Sheet, bukan URL Web App. Buka Sheet → Ekstensi → Apps Script → Terapkan → Deployment baru → Aplikasi Web, lalu salin URL yang berakhiran /exec.'
    );
  }
  if (host !== 'script.google.com') {
    throw new Error('Gunakan URL resmi dari script.google.com (berakhiran /exec).');
  }
  if (parsed.pathname.includes('/home/projects/') || parsed.pathname.endsWith('/edit')) {
    throw new Error(
      'Itu tautan editor Apps Script, bukan URL Web App. Klik Terapkan → Deployment baru → Aplikasi Web → akses "Siapa saja", lalu salin URL /exec.'
    );
  }
  if (parsed.pathname.endsWith('/dev')) {
    throw new Error(
      'Gunakan URL deployment /exec (bukan /dev) agar dapat diakses oleh Admin dan Guru.'
    );
  }
  if (!parsed.pathname.includes('/macros/s/') || !parsed.pathname.endsWith('/exec')) {
    throw new Error(
      'URL Web App Apps Script harus berbentuk https://script.google.com/macros/s/.../exec.'
    );
  }
  // Bersihkan query/hash seperti ?authuser=0 agar POST redirect Apps Script stabil
  return `${parsed.origin}${parsed.pathname}`;
}

/**
 * Kirim aksi POST langsung ke Google Apps Script Web App (/exec) menggunakan
 * Content-Type text/plain agar terhindar dari CORS preflight.
 */
export async function callGasAction<T = Record<string, unknown>>(
  rawUrl: string,
  payload: Record<string, unknown>
): Promise<T> {
  const url = validateGasWebAppUrl(rawUrl);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });
  } catch {
    throw new Error(
      'Tidak dapat terhubung ke Google Apps Script. Periksa koneksi internet, pastikan URL /exec benar, dan akses Deployment diatur ke "Siapa saja" (Anyone).'
    );
  }
  return readJsonSafely<T>(res, 'gas');
}

/**
 * Normalisasi objek pengguna dari respons Apps Script agar sesuai tipe AuthUser.
 */
export function normalizeGasUser(raw: {
  id?: string;
  username?: string;
  nama?: string;
  role?: string;
  kelasAjar?: string;
  mapelAjar?: string;
  aktif?: boolean;
  createdAt?: string;
}): AuthUser {
  const username = String(raw.username || '').trim();
  return {
    id: raw.id || username,
    username,
    nama: String(raw.nama || username).trim(),
    role: String(raw.role || 'guru').toLowerCase() === 'admin' ? 'admin' : 'guru',
    kelasAjar: String(raw.kelasAjar || '*').trim() || '*',
    mapelAjar: String(raw.mapelAjar || '*').trim().toUpperCase() || '*',
    aktif: raw.aktif !== false,
    createdAt: raw.createdAt || new Date().toISOString(),
    source: 'store',
  };
}
