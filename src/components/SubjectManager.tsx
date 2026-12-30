import { useState } from 'react';
import {
  Check,
  Edit3,
  Plus,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import { Subject } from '../types/grades';

interface SubjectManagerProps {
  subjects: Subject[];
  defaultKkm: number;
  scoreCountsByKode: Record<string, number>;
  onAdd: (subject: Subject) => void;
  onUpdate: (originalKode: string, updated: Subject) => void;
  onDelete: (kode: string) => void;
}

const KELOMPOK_OPTIONS: Subject['kelompok'][] = [
  'Umum',
  'Peminatan',
  'Kejuruan',
  'Muatan Lokal',
];

export function SubjectManager({
  subjects,
  defaultKkm,
  scoreCountsByKode,
  onAdd,
  onUpdate,
  onDelete,
}: SubjectManagerProps) {
  // Add form state
  const [newKode, setNewKode] = useState('');
  const [newNama, setNewNama] = useState('');
  const [newKelompok, setNewKelompok] = useState<Subject['kelompok']>('Umum');
  const [newKkm, setNewKkm] = useState(String(defaultKkm));
  const [addError, setAddError] = useState<string | null>(null);

  // Edit modal state
  const [editingOriginalKode, setEditingOriginalKode] = useState<string | null>(null);
  const [editKode, setEditKode] = useState('');
  const [editNama, setEditNama] = useState('');
  const [editKelompok, setEditKelompok] = useState<Subject['kelompok']>('Umum');
  const [editKkm, setEditKkm] = useState('75');
  const [editAktif, setEditAktif] = useState(true);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);

  const sanitizeKode = (raw: string) =>
    raw.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const kode = sanitizeKode(newKode);
    const nama = newNama.trim();
    const kkmVal = Number(newKkm);

    if (!kode) {
      setAddError('Kode mapel wajib diisi (huruf/angka, contoh: FIS).');
      return;
    }
    if (!nama) {
      setAddError('Nama mata pelajaran wajib diisi.');
      return;
    }
    if (subjects.some((s) => s.kode === kode)) {
      setAddError(`Kode "${kode}" sudah digunakan.`);
      return;
    }
    if (Number.isNaN(kkmVal) || kkmVal < 0 || kkmVal > 100) {
      setAddError('KKM harus berupa angka antara 0 dan 100.');
      return;
    }

    setAddError(null);
    onAdd({
      kode,
      nama,
      kelompok: newKelompok,
      kkm: Math.round(kkmVal),
      aktif: true,
    });
    setNewKode('');
    setNewNama('');
    setNewKelompok('Umum');
    setNewKkm(String(defaultKkm));
  };

  const openEdit = (subj: Subject) => {
    setEditingOriginalKode(subj.kode);
    setEditKode(subj.kode);
    setEditNama(subj.nama);
    setEditKelompok(subj.kelompok);
    setEditKkm(String(subj.kkm));
    setEditAktif(subj.aktif);
    setEditError(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOriginalKode) return;

    const kode = sanitizeKode(editKode);
    const nama = editNama.trim();
    const kkmVal = Number(editKkm);

    if (!kode) {
      setEditError('Kode mapel wajib diisi.');
      return;
    }
    if (!nama) {
      setEditError('Nama mata pelajaran wajib diisi.');
      return;
    }
    if (kode !== editingOriginalKode && subjects.some((s) => s.kode === kode)) {
      setEditError(`Kode "${kode}" sudah digunakan oleh mapel lain.`);
      return;
    }
    if (Number.isNaN(kkmVal) || kkmVal < 0 || kkmVal > 100) {
      setEditError('KKM harus berupa angka antara 0 dan 100.');
      return;
    }

    const activeCount = subjects.filter((s) => s.aktif).length;
    const wasActive = subjects.find((s) => s.kode === editingOriginalKode)?.aktif;
    if (!editAktif && wasActive && activeCount <= 1) {
      setEditError('Minimal harus ada 1 mata pelajaran yang aktif.');
      return;
    }

    onUpdate(editingOriginalKode, {
      kode,
      nama,
      kelompok: editKelompok,
      kkm: Math.round(kkmVal),
      aktif: editAktif,
    });
    setEditingOriginalKode(null);
  };

  const handleToggleActive = (subj: Subject) => {
    const activeCount = subjects.filter((s) => s.aktif).length;
    if (subj.aktif && activeCount <= 1) {
      return;
    }
    onUpdate(subj.kode, { ...subj, aktif: !subj.aktif });
  };

  const activeCount = subjects.filter((s) => s.aktif).length;

  return (
    <div className="space-y-6">
      {/* Add Subject Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Tambah Mata Pelajaran Baru
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Mapel yang ditambahkan otomatis muncul pada tabel Semester I–VI, struktur Google Sheet,
            template Excel, dan kode <code className="font-mono">Code.gs</code>.
          </p>
        </div>

        {addError && (
          <div className="flex items-start gap-2 p-3 border border-rose-200 bg-rose-50 text-rose-800 rounded-md text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{addError}</span>
          </div>
        )}

        <form onSubmit={handleAddSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end">
          <label className="sm:col-span-2 block">
            <span className="font-medium text-slate-700">Kode *</span>
            <input
              type="text"
              value={newKode}
              onChange={(e) => setNewKode(e.target.value)}
              placeholder="FIS"
              maxLength={12}
              className="mt-1 w-full px-3 py-2 text-sm font-mono uppercase border border-slate-200 rounded-md"
            />
          </label>
          <label className="sm:col-span-4 block">
            <span className="font-medium text-slate-700">Nama Mata Pelajaran *</span>
            <input
              type="text"
              value={newNama}
              onChange={(e) => setNewNama(e.target.value)}
              placeholder="Fisika"
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <label className="sm:col-span-2 block">
            <span className="font-medium text-slate-700">Kelompok</span>
            <select
              value={newKelompok}
              onChange={(e) => setNewKelompok(e.target.value as Subject['kelompok'])}
              className="mt-1 w-full px-2.5 py-2 text-sm border border-slate-200 rounded-md bg-white"
            >
              {KELOMPOK_OPTIONS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label className="sm:col-span-2 block">
            <span className="font-medium text-slate-700">KKM (0–100)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={newKkm}
              onChange={(e) => setNewKkm(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md"
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah
            </button>
          </div>
        </form>
      </div>

      {/* Subject List Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Daftar Mata Pelajaran ({subjects.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {activeCount} aktif · {subjects.length - activeCount} nonaktif
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4 w-24">Kode</th>
                <th className="py-2.5 px-4 min-w-[220px]">Nama Mata Pelajaran</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Kelompok</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">KKM</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Nilai Terisi</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subjects.map((subj) => {
                const count = scoreCountsByKode[subj.kode] ?? 0;
                const isLastActive = subj.aktif && activeCount <= 1;
                const isLastSubject = subjects.length <= 1;
                return (
                  <tr
                    key={subj.kode}
                    className={`hover:bg-slate-50/70 ${subj.aktif ? '' : 'opacity-65'}`}
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {subj.kode}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800">{subj.nama}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {subj.kelompok}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {subj.kkm}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500">
                      {count > 0 ? `${count} entri` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                      <button
                        type="button"
                        disabled={isLastActive}
                        onClick={() => handleToggleActive(subj)}
                        title={
                          isLastActive
                            ? 'Minimal 1 mapel harus aktif'
                            : 'Klik untuk mengubah status aktif'
                        }
                        className={`font-medium transition-colors disabled:cursor-not-allowed ${
                          subj.aktif
                            ? 'text-emerald-700 hover:text-emerald-900'
                            : 'text-slate-400 hover:text-slate-700'
                        }`}
                      >
                        {subj.aktif ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(subj)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50 rounded transition-colors"
                          aria-label={`Edit mapel ${subj.nama}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isLastSubject}
                          onClick={() => setDeleteTarget(subj)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          aria-label={`Hapus mapel ${subj.nama}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Subject Modal */}
      {editingOriginalKode && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 no-print">
          <div
            className="absolute inset-0 bg-slate-900/40"
            onClick={() => setEditingOriginalKode(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSaveEdit}
            className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900">
                Edit Mata Pelajaran ({editingOriginalKode})
              </h4>
              <button
                type="button"
                onClick={() => setEditingOriginalKode(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
                aria-label="Tutup modal edit mapel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              {editError && (
                <div className="flex items-start gap-2 p-2.5 border border-rose-200 bg-rose-50 text-rose-800 rounded-md">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-slate-700">Kode Mapel *</span>
                  <input
                    type="text"
                    required
                    value={editKode}
                    onChange={(e) => setEditKode(e.target.value)}
                    maxLength={12}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono uppercase border border-slate-200 rounded-md"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700">KKM (0–100) *</span>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100}
                    value={editKkm}
                    onChange={(e) => setEditKkm(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md"
                  />
                </label>
              </div>

              <label className="block">
                <span className="font-medium text-slate-700">Nama Mata Pelajaran *</span>
                <input
                  type="text"
                  required
                  value={editNama}
                  onChange={(e) => setEditNama(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                />
              </label>

              <label className="block">
                <span className="font-medium text-slate-700">Kelompok</span>
                <select
                  value={editKelompok}
                  onChange={(e) => setEditKelompok(e.target.value as Subject['kelompok'])}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
                >
                  {KELOMPOK_OPTIONS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-2 pt-1 cursor-pointer select-none text-slate-700">
                <input
                  type="checkbox"
                  checked={editAktif}
                  onChange={(e) => setEditAktif(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900"
                />
                Aktif (ikut dihitung dalam rata-rata Semester I–VI)
              </label>

              {sanitizeKode(editKode) !== editingOriginalKode &&
                (scoreCountsByKode[editingOriginalKode] ?? 0) > 0 && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2.5">
                    Mengubah kode dari <strong className="font-mono">{editingOriginalKode}</strong>{' '}
                    ke <strong className="font-mono">{sanitizeKode(editKode)}</strong> akan otomatis
                    memindahkan {scoreCountsByKode[editingOriginalKode]} entri nilai yang sudah ada
                    di aplikasi.
                  </p>
                )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingOriginalKode(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
              >
                <Check className="w-3.5 h-3.5" />
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 no-print">
          <div
            className="absolute inset-0 bg-slate-900/40"
            onClick={() => setDeleteTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-sm bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h4 className="text-sm font-semibold text-slate-900">Hapus Mata Pelajaran?</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Mata pelajaran{' '}
              <strong>
                {deleteTarget.kode} · {deleteTarget.nama}
              </strong>{' '}
              akan dihapus dari daftar.
              {(scoreCountsByKode[deleteTarget.kode] ?? 0) > 0 && (
                <>
                  {' '}
                  Sebanyak{' '}
                  <strong>{scoreCountsByKode[deleteTarget.kode]} entri nilai</strong> terkait pada
                  data lokal juga akan dihapus dari perhitungan rata-rata.
                </>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(deleteTarget.kode);
                  setDeleteTarget(null);
                }}
                className="px-3 py-1.5 text-xs font-medium text-white bg-rose-700 rounded-md hover:bg-rose-800"
              >
                Ya, Hapus Mapel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
