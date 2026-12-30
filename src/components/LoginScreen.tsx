import { useEffect, useState } from 'react';
import { BookOpen, Eye, EyeOff, AlertCircle, ShieldCheck, RefreshCw } from 'lucide-react';
import type { AuthUser } from '../types/grades';
import { readJsonSafely } from '../utils/safeFetch';

interface LoginScreenProps {
  initialized: boolean;
  envAdminConfigured: boolean;
  schoolName: string;
  statusError?: string | null;
  onRetryStatus?: () => void;
  onAuthenticated: (user: AuthUser, token: string) => void;
}

export function LoginScreen({
  initialized,
  envAdminConfigured,
  schoolName,
  statusError,
  onRetryStatus,
  onAuthenticated,
}: LoginScreenProps) {
  const [mode, setMode] = useState<'login' | 'setup'>(initialized ? 'login' : 'setup');
  const [username, setUsername] = useState('');
  const [nama, setNama] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMode(!initialized && !envAdminConfigured ? 'setup' : 'login');
  }, [initialized, envAdminConfigured]);

  const effectiveMode = !initialized && !envAdminConfigured ? 'setup' : mode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (effectiveMode === 'setup') {
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }
      if (password.length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = effectiveMode === 'setup' ? '/api/auth/setup-admin' : '/api/auth/login';
      const body =
        effectiveMode === 'setup'
          ? { username: username.trim(), nama: nama.trim(), password }
          : { username: username.trim(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await readJsonSafely<{
        ok: boolean;
        user?: AuthUser;
        token?: string;
        error?: string;
      }>(res);
      if (!res.ok || !json.ok || !json.user || !json.token) {
        throw new Error(json.error || 'Gagal memproses login.');
      }
      onAuthenticated(json.user, json.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat masuk.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        {/* Brand header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-slate-900 text-white">
            <BookOpen className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Rekap Nilai Semester I–VI
          </h1>
          <p className="text-xs text-slate-500">{schoolName}</p>
        </div>

        {/* Auth Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-7 space-y-5">
          {effectiveMode === 'setup' ? (
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-800">
                <ShieldCheck className="w-4 h-4" />
                Pengaturan Awal Administrator
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                Buat Akun Admin Pertama
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Akun ini memiliki akses penuh untuk mengelola struktur Google Sheet, Apps Script,
                serta menambahkan akun <strong>Guru</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">Masuk ke Sistem</h2>
              <p className="text-xs text-slate-500">
                Gunakan akun <strong>Administrator</strong> atau <strong>Guru</strong> yang telah
                terdaftar.
              </p>
            </div>
          )}

          {statusError && (
            <div className="p-3 border border-amber-200 bg-amber-50 text-amber-900 rounded-md text-xs space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{statusError}</span>
              </div>
              {onRetryStatus && (
                <button
                  type="button"
                  onClick={onRetryStatus}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-amber-900 bg-white border border-amber-300 rounded hover:bg-amber-100 transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  Muat Ulang Status Server
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 border border-rose-200 bg-rose-50 text-rose-800 rounded-md text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {effectiveMode === 'setup' && (
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Nama Lengkap Admin</span>
                <input
                  type="text"
                  required
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: Kepala Tata Usaha"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-600/20"
                />
              </label>
            )}

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Username</span>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={effectiveMode === 'setup' ? 'admin' : 'Masukkan username'}
                className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-600/20"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Password</span>
              <div className="relative mt-1">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={effectiveMode === 'setup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={effectiveMode === 'setup' ? 'Minimal 6 karakter' : 'Masukkan password'}
                  className="w-full pl-3 pr-10 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-600/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            {effectiveMode === 'setup' && (
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Konfirmasi Password</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-600/20"
                />
              </label>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              {loading
                ? 'Memproses...'
                : effectiveMode === 'setup'
                  ? 'Buat Akun Admin & Masuk'
                  : 'Masuk'}
            </button>
          </form>

          {/* Role access explanation */}
          <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-[11px] text-slate-500">
            <div>
              <div className="font-semibold text-slate-800">Admin</div>
              <p className="mt-0.5 leading-relaxed">
                Akses penuh: rekap, konfigurasi Sheet, Apps Script, dan kelola akun guru.
              </p>
            </div>
            <div>
              <div className="font-semibold text-slate-800">Guru</div>
              <p className="mt-0.5 leading-relaxed">
                Lihat rekap dan input nilai semester sesuai kelas atau mapel yang ditugaskan.
              </p>
            </div>
          </div>

          {initialized && effectiveMode === 'setup' && (
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full text-xs text-sky-700 hover:underline"
            >
              Kembali ke halaman Masuk
            </button>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-400">
          Kata sandi disimpan terenkripsi dengan salt dan sesi diamankan menggunakan token bertanda
          tangan.
        </p>
      </div>
    </div>
  );
}
