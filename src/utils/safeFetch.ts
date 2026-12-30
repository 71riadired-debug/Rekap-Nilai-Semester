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
