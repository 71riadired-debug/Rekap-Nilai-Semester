import type { AuthUser } from '../types/grades';

/**
 * Helper parsing respons HTTP JSON dengan aman agar error HTML/teks biasa
 * (seperti "The page could not be found" dari proxy/server) tidak memunculkan
 * pesan SyntaxError mentah "Unexpected token ... is not valid JSON".
 */
export async function readJsonSafely<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const trimmed = rawText.trim();

  if (!trimmed) {
    throw new Error(
      res.ok
        ? 'Server mengembalikan respons kosong.'
        : `Permintaan gagal (HTTP ${res.status}). Silakan coba lagi.`
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const looksLikeNotFound =
      res.status === 404 ||
      /^the page c/i.test(trimmed) ||
      /not found/i.test(trimmed);

    if (looksLikeNotFound) {
      throw new Error(
        'Alamat layanan login tidak ditemukan (HTTP 404). Muat ulang halaman, atau pastikan aplikasi dibuka melalui server aktif / URL Web App (/exec) yang benar.'
      );
    }

    if (contentType.includes('text/html') || trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
      throw new Error(
        `Server mengembalikan halaman HTML, bukan data JSON (HTTP ${res.status}). Periksa status server atau izin akses deployment Web App ("Siapa saja").`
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
    throw new Error('Masukkan URL Web App Google Apps Script (/exec).');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL Google Apps Script wajib menggunakan https://.');
  }
  if (parsed.hostname.toLowerCase() !== 'script.google.com') {
    throw new Error('Gunakan URL resmi dari script.google.com (berakhiran /exec).');
  }
  return parsed.toString();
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
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  return readJsonSafely<T>(res);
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
