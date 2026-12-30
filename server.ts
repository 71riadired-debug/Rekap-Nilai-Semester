import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';
import {
  generateExcelWorkbookBuffer,
  type ExcelTemplateRequest,
} from './server/excelTemplate.ts';
import {
  authenticateUser,
  changeOwnPassword,
  createManagedUser,
  deleteManagedUser,
  isAuthInitialized,
  listPublicUsers,
  requireAuth,
  requireRole,
  revokeSession,
  setupFirstAdmin,
  updateManagedUser,
  type AuthedRequest,
  type UserRole,
} from './server/authStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_GOOGLE_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
  'docs.google.com',
]);

function validateGoogleUrl(rawUrl: string): URL {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('URL wajib diisi.');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Format URL tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Hanya URL dengan protokol https:// yang diizinkan.');
  }
  if (!ALLOWED_GOOGLE_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      'Host tidak diizinkan. Gunakan URL resmi Google Apps Script (script.google.com) atau Google Sheet (docs.google.com).'
    );
  }
  return parsed;
}

function isAppsScriptHtmlLogin(contentType: string, text: string): boolean {
  const lowerType = contentType.toLowerCase();
  const trimmed = text.trimStart();
  if (lowerType.includes('text/html') || trimmed.startsWith('<!DOCTYPE html') || trimmed.startsWith('<html')) {
    return true;
  }
  return false;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 20000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      redirect: 'follow',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));
  app.use(
    (
      err: { status?: number; type?: string },
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (req.path.startsWith('/api') && err && (err.type === 'entity.parse.failed' || err.status === 400)) {
        res.status(400).json({
          ok: false,
          error: 'Format data permintaan (JSON) tidak valid.',
        });
        return;
      }
      next(err);
    }
  );

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // -------------------------------------------------------------------------
  // AUTHENTICATION & ROLE-BASED ACCESS (Admin & Guru)
  // -------------------------------------------------------------------------
  app.get('/api/auth/status', (_req, res) => {
    res.json({ ok: true, ...isAuthInitialized() });
  });

  app.post('/api/auth/setup-admin', (req, res) => {
    try {
      const { username, nama, password } = req.body as {
        username?: string;
        nama?: string;
        password?: string;
      };
      const result = setupFirstAdmin({
        username: username ?? '',
        nama: nama ?? '',
        password: password ?? '',
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal membuat akun Administrator.',
      });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { username, password } = req.body as {
        username?: string;
        password?: string;
      };
      const rateKey = `${req.ip || 'unknown'}:${String(username || '').toLowerCase()}`;
      const result = authenticateUser(username ?? '', password ?? '', rateKey);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(401).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Username atau password salah.',
      });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    revokeSession(req.headers.authorization);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ ok: true, user: req.authUser });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
    try {
      const { currentPassword, newPassword } = req.body as {
        currentPassword?: string;
        newPassword?: string;
      };
      changeOwnPassword(req.authUser?.id ?? '', currentPassword ?? '', newPassword ?? '');
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal mengganti password.',
      });
    }
  });

  // Admin-only user management (Guru & Admin accounts)
  app.get('/api/users', requireAuth, requireRole('admin'), (_req, res) => {
    res.json({ ok: true, users: listPublicUsers() });
  });

  app.post('/api/users', requireAuth, requireRole('admin'), (req, res) => {
    try {
      const { username, nama, password, role, kelasAjar, mapelAjar } = req.body as {
        username?: string;
        nama?: string;
        password?: string;
        role?: UserRole;
        kelasAjar?: string;
        mapelAjar?: string;
      };
      const created = createManagedUser({
        username: username ?? '',
        nama: nama ?? '',
        password: password ?? '',
        role: role === 'admin' ? 'admin' : 'guru',
        kelasAjar,
        mapelAjar,
      });
      res.status(201).json({ ok: true, user: created });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menambah pengguna.',
      });
    }
  });

  app.patch('/api/users/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    try {
      const userId = String(req.params.id || '');
      const patch = req.body as {
        nama?: string;
        role?: UserRole;
        kelasAjar?: string;
        mapelAjar?: string;
        aktif?: boolean;
        newPassword?: string;
      };
      const updated = updateManagedUser(userId, patch, req.authUser?.id ?? '');
      res.json({ ok: true, user: updated });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal memperbarui pengguna.',
      });
    }
  });

  app.delete('/api/users/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    try {
      const userId = String(req.params.id || '');
      deleteManagedUser(userId, req.authUser?.id ?? '');
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menghapus pengguna.',
      });
    }
  });

  // Generate multi-sheet styled Excel (.xlsx) workbook with live formulas
  app.post('/api/template/excel', requireAuth, async (req, res) => {
    try {
      const body = req.body as Partial<ExcelTemplateRequest>;
      if (!body.config || !Array.isArray(body.subjects)) {
        res.status(400).json({ ok: false, error: 'Konfigurasi sekolah dan daftar mapel wajib dikirim.' });
        return;
      }

      const buffer = await generateExcelWorkbookBuffer({
        config: body.config,
        subjects: body.subjects,
        students: body.students,
        semesters: body.semesters,
        includeData: Boolean(body.includeData),
      });

      const filename = body.includeData
        ? 'Rekap_Nilai_Semester_I-VI.xlsx'
        : 'Template_Rekap_Nilai_Semester_I-VI.xlsx';

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal membuat file template Excel.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // Proxy GET requests to Google Apps Script Web App or published Google Sheet CSV
  app.post('/api/gas/fetch', requireAuth, async (req, res) => {
    try {
      const { url, action, semester } = req.body as {
        url?: string;
        action?: string;
        semester?: number;
      };

      const parsed = validateGoogleUrl(url ?? '');

      if (parsed.hostname.toLowerCase() === 'script.google.com' && action) {
        parsed.searchParams.set('action', action);
        if (semester && Number.isInteger(semester) && semester >= 1 && semester <= 6) {
          parsed.searchParams.set('s', String(semester));
        }
      }

      const upstream = await fetchWithTimeout(parsed.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json, text/csv, text/plain;q=0.9',
        },
      });

      const contentType = upstream.headers.get('content-type') || '';
      const rawText = await upstream.text();

      if (!upstream.ok) {
        res.status(502).json({
          ok: false,
          error: `Google mengembalikan status HTTP ${upstream.status}. Pastikan URL benar dan akses publik diaktifkan.`,
        });
        return;
      }

      if (isAppsScriptHtmlLogin(contentType, rawText)) {
        res.status(403).json({
          ok: false,
          error:
            'Respon berupa halaman HTML/login Google, bukan data JSON/CSV. Pada Google Apps Script, pastikan saat Deploy sebagai Aplikasi Web opsi "Yang memiliki akses" diatur ke "Siapa saja" (Anyone). Untuk Google Sheet CSV, gunakan "File > Bagikan > Publikasikan ke web".',
        });
        return;
      }

      if (parsed.hostname.toLowerCase() === 'docs.google.com' || contentType.includes('text/csv')) {
        res.json({
          ok: true,
          format: 'csv',
          data: rawText,
          fetchedAt: new Date().toISOString(),
        });
        return;
      }

      try {
        const json = JSON.parse(rawText);
        res.json({
          ok: true,
          format: 'json',
          data: json,
          fetchedAt: new Date().toISOString(),
        });
      } catch {
        res.json({
          ok: true,
          format: 'csv',
          data: rawText,
          fetchedAt: new Date().toISOString(),
        });
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.name === 'AbortError'
            ? 'Permintaan ke Google timeout (lebih dari 20 detik). Silakan coba lagi.'
            : error.message
          : 'Gagal mengambil data dari Google.';
      res.status(400).json({ ok: false, error: message });
    }
  });

  // Proxy POST requests to Google Apps Script Web App (doPost)
  app.post('/api/gas/save', requireAuth, async (req, res) => {
    try {
      const { url, payload } = req.body as {
        url?: string;
        payload?: Record<string, unknown>;
      };

      const parsed = validateGoogleUrl(url ?? '');
      if (parsed.hostname.toLowerCase() !== 'script.google.com') {
        res.status(400).json({
          ok: false,
          error: 'Penyimpanan data hanya mendukung URL Web App Google Apps Script (script.google.com).',
        });
        return;
      }

      const upstream = await fetchWithTimeout(parsed.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
          Accept: 'application/json, text/plain',
        },
        body: JSON.stringify(payload ?? {}),
      });

      const contentType = upstream.headers.get('content-type') || '';
      const rawText = await upstream.text();

      if (!upstream.ok) {
        res.status(502).json({
          ok: false,
          error: `Gagal menyimpan ke Apps Script (HTTP ${upstream.status}).`,
        });
        return;
      }

      if (isAppsScriptHtmlLogin(contentType, rawText)) {
        res.status(403).json({
          ok: false,
          error:
            'Izin ditolak oleh Google Apps Script. Pastikan deployment terbaru aktif dengan akses "Siapa saja" (Anyone).',
        });
        return;
      }

      try {
        const json = JSON.parse(rawText);
        res.json({ ok: true, data: json, savedAt: new Date().toISOString() });
      } catch {
        res.json({ ok: true, data: { message: rawText }, savedAt: new Date().toISOString() });
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.name === 'AbortError'
            ? 'Permintaan simpan ke Google timeout. Periksa koneksi dan coba lagi.'
            : error.message
          : 'Gagal menyimpan data ke Google Apps Script.';
      res.status(400).json({ ok: false, error: message });
    }
  });

  // Ensure unmatched /api routes always return JSON instead of SPA index.html
  app.use('/api', (_req, res) => {
    res.status(404).json({
      ok: false,
      error: 'Endpoint API tidak ditemukan.',
    });
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (req.path.startsWith('/api')) {
        res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Terjadi kesalahan pada server.',
        });
        return;
      }
      next(err);
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
  });
}

startServer();
