import { useEffect, useState } from 'react';
import { Plus, Trash2, KeyRound, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { AuthUser, UserRole } from '../types/grades';
import {
  callGasAction,
  fetchApi,
  normalizeGasUser,
  readJsonSafely,
} from '../utils/safeFetch';

interface UsersViewProps {
  authToken: string;
  authBackend: 'server' | 'gas';
  gasAuthUrl?: string;
  currentUser: AuthUser;
  classOptions: string[];
  subjectCodes: string[];
  onUnauthorized: () => void;
}

export function UsersView({
  authToken,
  authBackend,
  gasAuthUrl = '',
  currentUser,
  classOptions,
  subjectCodes,
  onUnauthorized,
}: UsersViewProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add form state
  const [username, setUsername] = useState('');
  const [nama, setNama] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('guru');
  const [kelasAjar, setKelasAjar] = useState('*');
  const [mapelAjar, setMapelAjar] = useState('*');
  const [submitting, setSubmitting] = useState(false);

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [newPassword, setNewPassword] = useState('');

  // Confirm delete state
  const [deleteTarget, setDeleteTarget] = useState<AuthUser | null>(null);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${authToken}`,
  };

  const fetchUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      if (authBackend === 'gas') {
        const json = await callGasAction<{
          ok: boolean;
          users?: Partial<AuthUser>[];
          error?: string;
        }>(gasAuthUrl, { action: 'listUsers', token: authToken });
        if (!json.ok) {
          if (/sesi/i.test(json.error || '')) {
            onUnauthorized();
            return;
          }
          throw new Error(json.error || 'Gagal memuat daftar pengguna.');
        }
        setUsers((json.users || []).map(normalizeGasUser));
        return;
      }

      const { response: res } = await fetchApi('/api/users', { headers: authHeaders });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const json = await readJsonSafely<{ ok: boolean; users?: AuthUser[]; error?: string }>(res);
      if (!res.ok || !json.ok || !json.users) {
        throw new Error(json.error || 'Gagal memuat daftar pengguna.');
      }
      setUsers(json.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengguna.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [authToken, authBackend, gasAuthUrl]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const payload = {
        username: username.trim(),
        nama: nama.trim(),
        password,
        role,
        kelasAjar: role === 'admin' ? '*' : kelasAjar.trim() || '*',
        mapelAjar: role === 'admin' ? '*' : mapelAjar.trim() || '*',
      };

      if (authBackend === 'gas') {
        const json = await callGasAction<{
          ok: boolean;
          users?: Partial<AuthUser>[];
          error?: string;
        }>(gasAuthUrl, { action: 'addUser', token: authToken, ...payload });
        if (!json.ok) {
          if (/sesi/i.test(json.error || '')) {
            onUnauthorized();
            return;
          }
          throw new Error(json.error || 'Gagal menambah pengguna.');
        }
        if (Array.isArray(json.users)) {
          setUsers(json.users.map(normalizeGasUser));
        } else {
          await fetchUsers();
        }
      } else {
        const { response: res } = await fetchApi('/api/users', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify(payload),
        });
        if (res.status === 401) {
          onUnauthorized();
          return;
        }
        const json = await readJsonSafely<{ ok: boolean; user?: AuthUser; error?: string }>(res);
        if (!res.ok || !json.ok) {
          throw new Error(json.error || 'Gagal menambah pengguna.');
        }
        await fetchUsers();
      }

      setNotice(`Akun ${role === 'admin' ? 'Admin' : 'Guru'} "${username.trim()}" berhasil ditambahkan.`);
      setUsername('');
      setNama('');
      setPassword('');
      setRole('guru');
      setKelasAjar('*');
      setMapelAjar('*');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah pengguna.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (target: AuthUser) => {
    setError(null);
    setNotice(null);
    try {
      if (authBackend === 'gas') {
        const json = await callGasAction<{
          ok: boolean;
          users?: Partial<AuthUser>[];
          error?: string;
        }>(gasAuthUrl, { action: 'toggleUser', token: authToken, username: target.username });
        if (!json.ok) {
          if (/sesi/i.test(json.error || '')) {
            onUnauthorized();
            return;
          }
          throw new Error(json.error || 'Gagal mengubah status akun.');
        }
        if (Array.isArray(json.users)) {
          setUsers(json.users.map(normalizeGasUser));
        } else {
          await fetchUsers();
        }
      } else {
        const { response: res } = await fetchApi(`/api/users/${target.id}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ aktif: !target.aktif }),
        });
        if (res.status === 401) {
          onUnauthorized();
          return;
        }
        const json = await readJsonSafely<{ ok: boolean; error?: string }>(res);
        if (!res.ok || !json.ok) throw new Error(json.error || 'Gagal mengubah status akun.');
        await fetchUsers();
      }
      setNotice(`Status akun "${target.username}" berhasil diperbarui.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status.');
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    setError(null);
    setNotice(null);
    try {
      if (authBackend === 'gas') {
        const json = await callGasAction<{ ok: boolean; error?: string }>(gasAuthUrl, {
          action: 'resetUserPassword',
          token: authToken,
          username: resetTarget.username,
          newPassword,
        });
        if (!json.ok) {
          if (/sesi/i.test(json.error || '')) {
            onUnauthorized();
            return;
          }
          throw new Error(json.error || 'Gagal mengatur ulang password.');
        }
      } else {
        const { response: res } = await fetchApi(`/api/users/${resetTarget.id}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ newPassword }),
        });
        if (res.status === 401) {
          onUnauthorized();
          return;
        }
        const json = await readJsonSafely<{ ok: boolean; error?: string }>(res);
        if (!res.ok || !json.ok) throw new Error(json.error || 'Gagal mengatur ulang password.');
      }
      setNotice(`Password akun "${resetTarget.username}" berhasil diperbarui.`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengatur ulang password.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setError(null);
    setNotice(null);
    try {
      if (authBackend === 'gas') {
        const json = await callGasAction<{
          ok: boolean;
          users?: Partial<AuthUser>[];
          error?: string;
        }>(gasAuthUrl, { action: 'deleteUser', token: authToken, username: deleteTarget.username });
        if (!json.ok) {
          if (/sesi/i.test(json.error || '')) {
            onUnauthorized();
            return;
          }
          throw new Error(json.error || 'Gagal menghapus pengguna.');
        }
        if (Array.isArray(json.users)) {
          setUsers(json.users.map(normalizeGasUser));
        } else {
          await fetchUsers();
        }
      } else {
        const { response: res } = await fetchApi(`/api/users/${deleteTarget.id}`, {
          method: 'DELETE',
          headers: authHeaders,
        });
        if (res.status === 401) {
          onUnauthorized();
          return;
        }
        const json = await readJsonSafely<{ ok: boolean; error?: string }>(res);
        if (!res.ok || !json.ok) throw new Error(json.error || 'Gagal menghapus pengguna.');
        await fetchUsers();
      }
      setNotice(`Akun "${deleteTarget.username}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pengguna.');
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2.5 p-3.5 border border-rose-200 bg-rose-50 text-rose-800 rounded-lg text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2.5 p-3.5 border border-emerald-200 bg-emerald-50 text-emerald-800 rounded-lg text-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Create account form */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Tambah Akun Guru atau Admin
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Guru dapat melihat rekap serta menginput nilai sesuai kelas atau mata pelajaran yang
            ditugaskan. Gunakan tanda <code className="font-mono">*</code> untuk memberi akses ke
            semua kelas / mapel.
          </p>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          <label className="block">
            <span className="font-medium text-slate-700">Username *</span>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="guru.mtk"
              className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block">
            <span className="font-medium text-slate-700">Nama Lengkap *</span>
            <input
              type="text"
              required
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Budi Santoso, S.Pd."
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <label className="block">
            <span className="font-medium text-slate-700">Password Awal *</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <label className="block">
            <span className="font-medium text-slate-700">Peran (Role)</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
            >
              <option value="guru">Guru</option>
              <option value="admin">Administrator</option>
            </select>
          </label>
          {role === 'guru' && (
            <>
              <label className="block">
                <span className="font-medium text-slate-700">Kelas Ajar (* = Semua)</span>
                <input
                  type="text"
                  list="kelas-options"
                  value={kelasAjar}
                  onChange={(e) => setKelasAjar(e.target.value)}
                  placeholder="* atau XII IPA 1"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                />
                <datalist id="kelas-options">
                  <option value="*" />
                  {classOptions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>
              <label className="block">
                <span className="font-medium text-slate-700">Kode Mapel (* = Semua)</span>
                <input
                  type="text"
                  list="mapel-options"
                  value={mapelAjar}
                  onChange={(e) => setMapelAjar(e.target.value)}
                  placeholder="MTK,IPA atau *"
                  className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md"
                />
                <datalist id="mapel-options">
                  <option value="*" />
                  {subjectCodes.map((k) => (
                    <option key={k} value={k} />
                  ))}
                </datalist>
              </label>
            </>
          )}
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {submitting ? 'Menyimpan...' : 'Tambah Akun'}
            </button>
          </div>
        </form>
      </div>

      {/* Users list */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Daftar Akun Terdaftar ({users.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">Username</th>
                <th className="py-2.5 px-4">Nama Lengkap</th>
                <th className="py-2.5 px-4">Peran</th>
                <th className="py-2.5 px-4">Kelas</th>
                <th className="py-2.5 px-4">Mapel</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                    Memuat daftar akun...
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const isEnv = u.source === 'env';
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">
                        {u.username}
                        {isSelf && <span className="ml-1.5 text-[11px] text-slate-400">(Anda)</span>}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">{u.nama}</td>
                      <td className="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                        <span className={u.role === 'admin' ? 'text-sky-800' : 'text-slate-700'}>
                          {u.role === 'admin' ? 'Administrator' : 'Guru'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {u.kelasAjar === '*' ? 'Semua Kelas' : u.kelasAjar}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono text-slate-600 whitespace-nowrap">
                        {u.mapelAjar === '*' ? 'Semua Mapel' : u.mapelAjar}
                      </td>
                      <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                        <span className={u.aktif ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                          {u.aktif ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {isEnv ? (
                          <span className="text-[11px] text-slate-400">Dikelola server</span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(u);
                                setNewPassword('');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100 rounded"
                              title="Reset password"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              Reset
                            </button>
                            {!isSelf && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleToggleActive(u)}
                                  className="px-2 py-1 text-xs text-sky-700 hover:bg-sky-50 rounded"
                                >
                                  {u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(u)}
                                  className="p-1 text-slate-400 hover:text-rose-700 rounded"
                                  aria-label={`Hapus akun ${u.username}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reset password dialog */}
      {resetTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setResetTarget(null)} />
          <div className="relative z-10 w-full max-w-sm bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h4 className="text-sm font-semibold text-slate-900">
              Reset Password: <span className="font-mono">{resetTarget.username}</span>
            </h4>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Password Baru (min. 6 karakter)</span>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-md"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={newPassword.length < 6}
                onClick={handleResetPassword}
                className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md disabled:opacity-50"
              >
                Simpan Password
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setDeleteTarget(null)} />
          <div className="relative z-10 w-full max-w-sm bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h4 className="text-sm font-semibold text-slate-900">Hapus Akun?</h4>
            <p className="text-xs text-slate-600">
              Akun <strong className="font-mono">{deleteTarget.username}</strong> ({deleteTarget.nama})
              akan dihapus dan sesinya langsung berakhir.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-md"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3 py-1.5 text-xs font-medium text-white bg-rose-700 rounded-md hover:bg-rose-800"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
