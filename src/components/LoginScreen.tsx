import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Link2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AuthUser, SchoolConfig, Subject } from '../types/grades';
import { generateAppsScriptCode } from '../utils/appsScriptGenerator';
import { downloadTextFile } from '../utils/gradeCalculations';
import {
  callGasAction,
  fetchApi,
  normalizeGasUser,
  readJsonSafely,
  validateGasWebAppUrl,
} from '../utils/safeFetch';
import { SchoolLogo } from './SchoolLogo';

export type AuthBackendMode = 'server' | 'gas' | 'preview';

interface LoginScreenProps {
  initialized: boolean;
  envAdminConfigured: boolean;
  serverApiUnavailable?: boolean;
  defaultGasUrl?: string;
  config: SchoolConfig;
  subjects: Subject[];
  schoolName: string;
  logoUrl?: string;
  statusError?: string | null;
  onRetryStatus?: () => void;
  onServerUnavailable?: () => void;
  onEnterPreview?: () => void;
  onAuthenticated: (
    user: AuthUser,
    token: string,
    backend: AuthBackendMode,
    gasUrl?: string
  ) => void;
}

export function LoginScreen({
  initialized,
  envAdminConfigured,
  serverApiUnavailable = false,
  defaultGasUrl = '',
  config,
  subjects,
  schoolName,
  logoUrl,
  statusError,
  onRetryStatus,
  onServerUnavailable,
  onEnterPreview,
  onAuthenticated,
}: LoginScreenProps) {
  const [backend, setBackend] = useState<'server' | 'gas'>(
    serverApiUnavailable ? 'gas' : 'server'
  );
  const [mode, setMode] = useState<'login' | 'setup'>(initialized ? 'login' : 'setup');

  // Google Apps Script direct auth state
  const [gasUrl, setGasUrl] = useState(defaultGasUrl);
  const [gasChecking, setGasChecking] = useState(false);
  const [gasInitialized, setGasInitialized] = useState<boolean | null>(null);
  const [gasInfo, setGasInfo] = useState<string | null>(null);

  // Built-in Code.gs helper modal (so users can grab Code.gs before logging in)
  const [showScriptModal, setShowScriptModal] = useState(false);
  const [scriptCopied, setScriptCopied] = useState(false);

  const [username, setUsername] = useState('');
  const [nama, setNama] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const gasScriptCode = useMemo(
    () => (showScriptModal ? generateAppsScriptCode(config, subjects) : ''),
    [showScriptModal, config, subjects]
  );

  useEffect(() => {
    if (serverApiUnavailable) {
      setBackend('gas');
    } else {
      setBackend('server');
    }
  }, [serverApiUnavailable]);

  useEffect(() => {
    if (backend === 'server') {
      setMode(!initialized && !envAdminConfigured ? 'setup' : 'login');
    } else if (gasInitialized === false) {
      setMode('setup');
    } else if (gasInitialized === true) {
      setMode('login');
    }
  }, [backend, initialized, envAdminConfigured, gasInitialized]);

  const effectiveMode =
    backend === 'server'
      ? !initialized && !envAdminConfigured
        ? 'setup'
        : mode
      : gasInitialized === false
        ? 'setup'
        : mode;

  useEffect(() => {
    if (effectiveMode === 'setup') {
      setUsername((prev) => prev || 'admin');
      setNama((prev) => prev || 'Administrator Sekolah');
    }
  }, [effectiveMode]);

  const handleUseDefaultUsername = () => {
    setUsername('admin');
    setError(null);
    passwordInputRef.current?.focus();
  };

  const handlePasswordKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState('CapsLock'));
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(gasScriptCode);
      setScriptCopied(true);
      setTimeout(() => setScriptCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCheckGasStatus = async () => {
    setError(null);
    setGasInfo(null);
    setGasChecking(true);
    try {
      const validUrl = validateGasWebAppUrl(gasUrl);
      const json = await callGasAction<{
        ok?: boolean;
        initialized?: boolean;
        error?: string;
      }>(validUrl, { action: 'authStatus' });
      if (!json.ok) {
        throw new Error(json.error || 'Gagal memeriksa status Google Apps Script.');
      }
      const hasAdmin = Boolean(json.initialized);
      setGasInitialized(hasAdmin);
      setMode(hasAdmin ? 'login' : 'setup');
      setGasInfo(
        hasAdmin
          ? 'Terhubung ke Google Sheet. Silakan masuk dengan akun Admin atau Guru.'
          : 'Terhubung ke Google Sheet. Belum ada akun Admin — silakan buat akun Admin pertama.'
      );
    } catch (err) {
      setGasInitialized(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Tidak dapat terhubung ke URL Google Apps Script.'
      );
    } finally {
      setGasChecking(false);
    }
  };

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
      if (backend === 'gas') {
        const validUrl = validateGasWebAppUrl(gasUrl);
        const action = effectiveMode === 'setup' ? 'setupAdmin' : 'login';
        const payload =
          effectiveMode === 'setup'
            ? { action, username: username.trim(), nama: nama.trim(), password }
            : { action, username: username.trim(), password };
        const json = await callGasAction<{
          ok: boolean;
          user?: Partial<AuthUser>;
          token?: string;
          error?: string;
        }>(validUrl, payload);
        if (!json.ok || !json.user || !json.token) {
          throw new Error(json.error || 'Gagal masuk melalui Google Apps Script.');
        }
        onAuthenticated(normalizeGasUser(json.user), json.token, 'gas', validUrl);
        return;
      }

      const endpoint = effectiveMode === 'setup' ? '/api/auth/setup-admin' : '/api/auth/login';
      const body =
        effectiveMode === 'setup'
          ? { username: username.trim(), nama: nama.trim(), password }
          : { username: username.trim(), password };

      const { response: res } = await fetchApi(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.status === 404) {
        onServerUnavailable?.();
        setBackend('gas');
        setError(
          'Layanan login server (/api) tidak aktif di alamat ini (HTTP 404). Silakan masuk melalui tab Google Apps Script (/exec) atau pilih Masuk Tanpa URL (Pratinjau).'
        );
        return;
      }
      const json = await readJsonSafely<{
        ok: boolean;
        user?: AuthUser;
        token?: string;
        error?: string;
      }>(res, 'api');
      if (!res.ok || !json.ok || !json.user || !json.token) {
        throw new Error(json.error || 'Gagal memproses login.');
      }
      onAuthenticated(json.user, json.token, 'server');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat masuk.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-slate-50 flex flex-col items-center justify-center p-4 pb-safe">
      <div className="w-full max-w-md space-y-6">
        {/* Brand header */}
        <div className="text-center space-y-2.5">
          <div className="flex justify-center">
            <SchoolLogo logoUrl={logoUrl} schoolName={schoolName} size="lg" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Rekap Nilai Semester I–VI
          </h1>
          <p className="text-xs text-slate-500">{schoolName}</p>
        </div>

        {/* Auth Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-7 space-y-5">
          {/* Backend selector */}
          <div className="flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setBackend('server');
                setError(null);
              }}
              className={`flex-1 py-1.5 px-2 rounded transition-colors ${
                backend === 'server'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Server Aplikasi
            </button>
            <button
              type="button"
              onClick={() => {
                setBackend('gas');
                setError(null);
              }}
              className={`flex-1 py-1.5 px-2 rounded transition-colors ${
                backend === 'gas'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Google Apps Script
            </button>
          </div>

          {effectiveMode === 'setup' ? (
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-800">
                <ShieldCheck className="w-4 h-4" />
                Login Default Administrator
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                Aktifkan Akun Default & Password
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Akun default <code className="font-mono font-semibold text-slate-700">admin</code>{' '}
                siap digunakan. Tentukan password Anda sekarang (tersimpan terenkripsi dengan salt
                dan terkunci setelah pengaturan awal selesai).
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                Masuk dengan Username & Password
              </h2>
              <p className="text-xs text-slate-500">
                {backend === 'gas'
                  ? 'Masuk menggunakan akun default Admin atau akun Guru di tab Pengguna Google Sheet.'
                  : 'Gunakan akun default Admin atau akun Guru yang telah dibuat Administrator.'}
              </p>
            </div>
          )}

          {backend === 'server' && statusError && !serverApiUnavailable && (
            <div className="p-3 border border-amber-200 bg-amber-50 text-amber-900 rounded-md text-xs space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{statusError}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {onRetryStatus && (
                  <button
                    type="button"
                    onClick={onRetryStatus}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 bg-white border border-amber-300 rounded hover:bg-amber-100 transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Cek Ulang Server
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setBackend('gas');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-white bg-sky-800 rounded hover:bg-sky-900 transition-colors"
                >
                  <Link2 className="w-3 h-3" />
                  Gunakan Apps Script
                </button>
                {onEnterPreview && (
                  <button
                    type="button"
                    onClick={onEnterPreview}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-800 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors"
                  >
                    Masuk Tanpa URL (Pratinjau)
                  </button>
                )}
              </div>
            </div>
          )}

          {backend === 'gas' && serverApiUnavailable && !gasInfo && (
            <div className="p-3.5 border border-sky-200 bg-sky-50 text-sky-900 rounded-md text-xs space-y-2.5">
              <div className="font-semibold">Cara Mendapatkan URL Web App (/exec)</div>
              <p className="leading-relaxed text-sky-800">
                Buka Google Sheet → <strong>Ekstensi</strong> → <strong>Apps Script</strong> →
                tempel <strong>Code.gs</strong> → jalankan <code className="font-mono">setupStrukturSheet</code>{' '}
                → klik <strong>Terapkan</strong> → <strong>Aplikasi Web</strong> (akses:{' '}
                <strong>Siapa saja</strong>) → salin URL berakhiran{' '}
                <code className="font-mono">/exec</code>.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowScriptModal(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-white bg-sky-800 rounded hover:bg-sky-900 transition-colors"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  Ambil Kode Code.gs
                </button>
                {onEnterPreview && (
                  <button
                    type="button"
                    onClick={onEnterPreview}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-sky-900 bg-white border border-sky-300 rounded hover:bg-sky-100 transition-colors"
                  >
                    Masuk Tanpa URL (Pratinjau)
                  </button>
                )}
              </div>
            </div>
          )}

          {backend === 'gas' && gasInfo && (
            <div className="p-3 border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-md text-xs">
              {gasInfo}
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 border border-rose-200 bg-rose-50 text-rose-800 rounded-md text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {backend === 'server' && serverApiUnavailable ? (
            <div className="p-4 border border-amber-200 bg-amber-50 rounded-md text-xs text-amber-900 space-y-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  {statusError ||
                    'Layanan login Server Aplikasi (/api) tidak aktif di alamat ini (HTTP 404). Silakan masuk melalui Google Apps Script (/exec) atau buka mode Pratinjau.'}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBackend('gas');
                    setError(null);
                  }}
                  className="flex-1 py-2 px-3 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
                >
                  Masuk via Apps Script
                </button>
                {onEnterPreview && (
                  <button
                    type="button"
                    onClick={onEnterPreview}
                    className="flex-1 py-2 px-3 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors"
                  >
                    Masuk Tanpa URL (Pratinjau)
                  </button>
                )}
              </div>
              {onRetryStatus && (
                <button
                  type="button"
                  onClick={onRetryStatus}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-900 hover:underline"
                >
                  <RefreshCw className="w-3 h-3" />
                  Cek ulang server aplikasi
                </button>
              )}
            </div>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {backend === 'gas' && (
              <div className="space-y-2">
                <label className="block">
                  <span className="text-xs font-medium text-slate-700">
                    URL Web App Google Apps Script (/exec)
                  </span>
                  <input
                    type="url"
                    required
                    value={gasUrl}
                    onChange={(e) => {
                      setGasUrl(e.target.value);
                      setGasInitialized(null);
                      setGasInfo(null);
                    }}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="mt-1 w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-600/20"
                  />
                  <span className="mt-1 block text-[11px] text-slate-400">
                    Harus dari hasil Deploy Aplikasi Web (berakhiran <code className="font-mono">/exec</code>), bukan tautan Google Sheet atau <code className="font-mono">/dev</code>.
                  </span>
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={gasChecking || !gasUrl.trim()}
                      onClick={handleCheckGasStatus}
                      className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${gasChecking ? 'animate-spin' : ''}`} />
                      {gasChecking ? 'Memeriksa...' : 'Cek Status Sheet'}
                    </button>
                    {!serverApiUnavailable && (
                      <button
                        type="button"
                        onClick={() => setShowScriptModal(true)}
                        className="text-slate-500 hover:text-slate-800 hover:underline"
                      >
                        Kode Code.gs
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setMode((m) => (m === 'login' ? 'setup' : 'login'))}
                    className="text-slate-500 hover:text-slate-800 hover:underline"
                  >
                    {effectiveMode === 'setup' ? 'Sudah punya akun?' : 'Buat Admin pertama?'}
                  </button>
                </div>
              </div>
            )}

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
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">Username</span>
                {effectiveMode === 'login' && (
                  <button
                    type="button"
                    onClick={handleUseDefaultUsername}
                    className="text-[11px] font-medium text-sky-700 hover:underline"
                  >
                    Isi default: admin
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={effectiveMode === 'setup' ? 'admin' : 'Masukkan username (mis. admin)'}
                className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-600/20"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                {effectiveMode === 'setup' ? 'Buat Password Admin' : 'Password'}
              </span>
              <div className="relative mt-1">
                <input
                  ref={passwordInputRef}
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={effectiveMode === 'setup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={handlePasswordKeyEvent}
                  onKeyUp={handlePasswordKeyEvent}
                  onBlur={() => setCapsLockOn(false)}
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
              {capsLockOn && (
                <span className="mt-1 block text-[11px] text-amber-700">
                  Perhatian: Caps Lock sedang aktif.
                </span>
              )}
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
                  ? 'Aktifkan Akun Default & Masuk'
                  : 'Masuk'}
            </button>
          </form>
          )}

          {/* Default login info (no hardcoded passwords) */}
          <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800">Info Login Default</div>
            <p className="leading-relaxed">
              Username default: <code className="font-mono font-semibold text-slate-900">admin</code>.
              Password awal dibuat pada layar aktivasi pertama (atau diatur permanen di{' '}
              <strong>Settings → Secrets</strong> dengan nama{' '}
              <code className="font-mono">ADMIN_USERNAME</code> dan{' '}
              <code className="font-mono">ADMIN_PASSWORD</code>).
            </p>
          </div>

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

          {backend === 'server' && initialized && effectiveMode === 'setup' && (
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

        <footer className="pt-2 text-center">
          <p className="text-xs font-medium text-slate-500">@Riadi, S.Pd, CHT, CT, CP</p>
        </footer>
      </div>

      {/* Inline Code.gs setup modal */}
      {showScriptModal && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="absolute inset-0 bg-slate-900/50"
            onClick={() => setShowScriptModal(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-3xl bg-white border border-slate-200 rounded-t-xl sm:rounded-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Panduan Cepat & Kode Code.gs
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Disesuaikan otomatis untuk {schoolName} ({subjects.filter((s) => s.aktif).length}{' '}
                  mapel aktif).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScriptModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                aria-label="Tutup modal kode Apps Script"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 text-xs">
              <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-slate-600">
                <li className="p-3 rounded-md bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-slate-900">1. Tempel Code.gs</div>
                  <p className="mt-1 leading-relaxed">
                    Buka Google Sheet baru → <strong>Ekstensi</strong> →{' '}
                    <strong>Apps Script</strong>, lalu tempel kode di bawah.
                  </p>
                </li>
                <li className="p-3 rounded-md bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-slate-900">2. Jalankan Setup</div>
                  <p className="mt-1 leading-relaxed">
                    Pilih fungsi <code className="font-mono">setupStrukturSheet</code> lalu klik{' '}
                    <strong>Jalankan</strong> 1 kali.
                  </p>
                </li>
                <li className="p-3 rounded-md bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-slate-900">3. Deploy Web App</div>
                  <p className="mt-1 leading-relaxed">
                    Klik <strong>Terapkan</strong> → <strong>Aplikasi Web</strong>, atur akses{' '}
                    <strong>Siapa saja</strong>, lalu salin URL <code className="font-mono">/exec</code>.
                  </p>
                </li>
              </ol>

              <div className="bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-slate-300">
                    Code.gs · {gasScriptCode.split('\n').length} baris
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyScript}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-100 bg-slate-800 border border-slate-700 rounded hover:bg-slate-700"
                    >
                      {scriptCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {scriptCopied ? 'Tersalin' : 'Salin'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile('Code.gs', gasScriptCode, 'text/plain;charset=utf-8;')
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-950 bg-white rounded hover:bg-slate-100"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh
                    </button>
                  </div>
                </div>
                <pre className="p-3.5 overflow-x-auto max-h-72 text-[11px] leading-relaxed font-mono text-slate-200 select-all">
                  <code>{gasScriptCode}</code>
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
