import { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import type { AuthUser } from '../types/grades';
import type { AuthBackendMode } from './LoginScreen';
import { callGasAction, fetchApi, readJsonSafely } from '../utils/safeFetch';

interface ChangePasswordModalProps {
  isOpen: boolean;
  user: AuthUser;
  authToken: string | null;
  authBackend: AuthBackendMode;
  gasAuthUrl?: string;
  onClose: () => void;
}

export function ChangePasswordModal({
  isOpen,
  user,
  authToken,
  authBackend,
  gasAuthUrl,
  onClose,
}: ChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const isEnvAdmin = user.source === 'env';
  const isPreview = authBackend === 'preview';

  const resetAndClose = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
    setSuccess(null);
    setShowPassword(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }
    if (currentPassword === newPassword) {
      setError('Password baru harus berbeda dari password saat ini.');
      return;
    }

    setSaving(true);
    try {
      if (authBackend === 'gas') {
        if (!gasAuthUrl || !authToken) {
          throw new Error('Sesi Google Apps Script tidak aktif. Silakan masuk ulang.');
        }
        const json = await callGasAction<{ ok?: boolean; error?: string }>(gasAuthUrl, {
          action: 'changePassword',
          token: authToken,
          currentPassword,
          newPassword,
        });
        if (!json.ok) {
          throw new Error(json.error || 'Gagal mengganti password di Google Sheet.');
        }
      } else {
        const { response: res } = await fetchApi('/api/auth/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const json = await readJsonSafely<{ ok?: boolean; error?: string }>(res, 'api');
        if (!res.ok || !json.ok) {
          throw new Error(json.error || 'Gagal mengganti password.');
        }
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Password berhasil diperbarui. Gunakan password baru pada login berikutnya.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat mengganti password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
      <div
        className="absolute inset-0 bg-slate-900/45"
        onClick={resetAndClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-t-xl sm:rounded-lg overflow-hidden pb-safe">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <KeyRound className="w-4 h-4 text-slate-700 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">Ganti Password</h3>
              <p className="text-[11px] text-slate-500 truncate">
                Akun: <span className="font-mono">{user.username}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
            aria-label="Tutup modal ganti password"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {isEnvAdmin ? (
            <div className="p-3.5 border border-sky-200 bg-sky-50 text-sky-900 rounded-md leading-relaxed">
              Akun Administrator default ini dikonfigurasi melalui rahasia server (
              <code className="font-mono">ADMIN_PASSWORD</code>). Untuk mengubah password, perbarui
              nilai tersebut di menu <strong>Settings → Secrets</strong>.
            </div>
          ) : isPreview ? (
            <div className="p-3.5 border border-amber-200 bg-amber-50 text-amber-900 rounded-md leading-relaxed">
              Fitur ganti password tidak aktif pada mode Pratinjau. Hubungkan aplikasi ke server
              aktif atau URL Web App Google Apps Script (<code className="font-mono">/exec</code>).
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {error && (
                <div className="flex items-start gap-2 p-3 border border-rose-200 bg-rose-50 text-rose-800 rounded-md">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
              {success && (
                <div className="flex items-start gap-2 p-3 border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-md">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{success}</span>
                </div>
              )}

              <label className="block">
                <span className="font-medium text-slate-700">Password Saat Ini</span>
                <div className="relative mt-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Masukkan password saat ini"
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

              <label className="block">
                <span className="font-medium text-slate-700">Password Baru</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-600/20"
                />
              </label>

              <label className="block">
                <span className="font-medium text-slate-700">Konfirmasi Password Baru</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password baru"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-600/20"
                />
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Password'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
