const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const SAFE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/;
const MAX_UPLOAD_BYTES = 1.5 * 1024 * 1024; // 1.5 MB
const MAX_DIM_PX = 256;

/**
 * Validasi URL logo sekolah agar hanya mengizinkan https://, http://,
 * atau data URL gambar raster (png/jpeg/webp/gif) yang aman.
 */
export function sanitizeLogoUrl(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('data:')) {
    return SAFE_DATA_URL_REGEX.test(trimmed) ? trimmed : '';
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Membaca file logo dari perangkat dan mengecilkan dimensinya (maks 256x256)
 * agar ringan disimpan di pengaturan lokal browser.
 */
export function readLogoFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_IMAGE_MIME.has(file.type)) {
      reject(new Error('Format file harus PNG, JPG, WebP, atau GIF.'));
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      reject(new Error('Ukuran file logo maksimal 1,5 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('File gambar kosong.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        try {
          const scale = Math.min(1, MAX_DIM_PX / Math.max(img.width, img.height, 1));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(sanitizeLogoUrl(result));
            return;
          }
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const out = canvas.toDataURL('image/png');
          resolve(sanitizeLogoUrl(out));
        } catch {
          resolve(sanitizeLogoUrl(result));
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
