import { useState, useEffect } from 'react';
import { X, AlertCircle, CheckCircle2 } from 'lucide-react';
import {
  AttendanceRecord,
  AuthUser,
  ROMAN_SEMESTER,
  SchoolConfig,
  SemesterEntry,
  SemesterNumber,
  Student,
  Subject,
} from '../types/grades';
import { parseNumericScore } from '../utils/gradeCalculations';
import { getAllowedSubjectSet } from '../utils/teacherPermissions';

interface GradeEditModalProps {
  isOpen: boolean;
  student: Student | null;
  semester: SemesterNumber;
  subjects: Subject[];
  existingEntry: SemesterEntry | undefined;
  config: SchoolConfig;
  currentUser?: AuthUser | null;
  canSyncToGas: boolean;
  onClose: () => void;
  onSaveLocal: (
    semester: SemesterNumber,
    nis: string,
    scores: Record<string, number | null>,
    attendance: AttendanceRecord,
    catatan: string,
    syncToRemote: boolean
  ) => Promise<void>;
}

export function GradeEditModal({
  isOpen,
  student,
  semester,
  subjects,
  existingEntry,
  config,
  currentUser,
  canSyncToGas,
  onClose,
  onSaveLocal,
}: GradeEditModalProps) {
  const activeSubjects = subjects.filter((s) => s.aktif);
  const allowedSubjects = getAllowedSubjectSet(currentUser);
  const [scoreInputs, setScoreInputs] = useState<Record<string, string>>({});
  const [sakit, setSakit] = useState('0');
  const [izin, setIzin] = useState('0');
  const [alfa, setAlfa] = useState('0');
  const [catatan, setCatatan] = useState('');
  const [confirmRemote, setConfirmRemote] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !student) return;
    const init: Record<string, string> = {};
    for (const s of activeSubjects) {
      const val = existingEntry?.scores?.[s.kode];
      init[s.kode] = val !== null && val !== undefined ? String(val) : '';
    }
    setScoreInputs(init);
    setSakit(String(existingEntry?.attendance?.sakit ?? 0));
    setIzin(String(existingEntry?.attendance?.izin ?? 0));
    setAlfa(String(existingEntry?.attendance?.alfa ?? 0));
    setCatatan(existingEntry?.catatan ?? '');
    setConfirmRemote(false);
    setError(null);
  }, [isOpen, student, semester, existingEntry]);

  if (!isOpen || !student) return null;

  const parsedScores = (): Record<string, number | null> => {
    const out: Record<string, number | null> = {};
    for (const s of activeSubjects) {
      if (allowedSubjects && !allowedSubjects.has(s.kode.toUpperCase())) {
        continue;
      }
      out[s.kode] = parseNumericScore(scoreInputs[s.kode]);
    }
    return out;
  };

  const handleSubmit = async (syncRemote: boolean) => {
    setError(null);
    setSaving(true);
    try {
      await onSaveLocal(
        semester,
        student.nis,
        parsedScores(),
        {
          sakit: Math.max(0, parseInt(sakit, 10) || 0),
          izin: Math.max(0, parseInt(izin, 10) || 0),
          alfa: Math.max(0, parseInt(alfa, 10) || 0),
        },
        catatan.trim(),
        syncRemote
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-2xl bg-white border border-slate-200 rounded-t-xl sm:rounded-lg max-h-[92dvh] flex flex-col">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-mono text-slate-500">
              Input / Ubah Nilai · Semester {ROMAN_SEMESTER[semester]}
            </p>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5 truncate">{student.nama}</h3>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              NIS {student.nis} · {student.kelas}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
            aria-label="Tutup modal edit nilai"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div className="flex items-start gap-2.5 p-3 border border-rose-200 bg-rose-50 text-rose-800 rounded-md text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Subject inputs */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="text-xs font-medium text-slate-700">
                Nilai Mata Pelajaran (skala 0–100, kosongkan bila belum ada)
              </div>
              {allowedSubjects && (
                <span className="text-[11px] font-mono text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
                  Akses Mapel: {Array.from(allowedSubjects).join(', ')}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeSubjects.map((s) => {
                const editable = !allowedSubjects || allowedSubjects.has(s.kode.toUpperCase());
                const parsed = parseNumericScore(scoreInputs[s.kode]);
                const below = parsed !== null && parsed < (s.kkm || config.kkm);
                return (
                  <label
                    key={s.kode}
                    className={`flex items-center justify-between gap-3 px-3 py-2 border rounded-md ${
                      editable
                        ? 'border-slate-200 bg-slate-50/40'
                        : 'border-slate-100 bg-slate-50 opacity-60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-800 truncate">{s.nama}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {s.kode} · KKM {s.kkm}
                        {!editable && ' · Terkunci'}
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      disabled={!editable}
                      value={scoreInputs[s.kode] ?? ''}
                      onChange={(e) =>
                        setScoreInputs((prev) => ({ ...prev, [s.kode]: e.target.value }))
                      }
                      placeholder="—"
                      className={`w-20 px-2.5 py-1.5 text-right font-mono tabular-nums text-sm border rounded-md bg-white focus:ring-2 focus:ring-sky-600/20 disabled:bg-slate-100 disabled:cursor-not-allowed ${
                        below
                          ? 'border-rose-300 text-rose-700'
                          : 'border-slate-200 text-slate-900'
                      }`}
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Attendance */}
          <div>
            <div className="text-xs font-medium text-slate-700 mb-2">Kehadiran (hari)</div>
            <div className="grid grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs text-slate-500">Sakit (S)</span>
                <input
                  type="number"
                  min={0}
                  value={sakit}
                  onChange={(e) => setSakit(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-md"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Izin (I)</span>
                <input
                  type="number"
                  min={0}
                  value={izin}
                  onChange={(e) => setIzin(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-md"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Alfa (A)</span>
                <input
                  type="number"
                  min={0}
                  value={alfa}
                  onChange={(e) => setAlfa(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-md"
                />
              </label>
            </div>
          </div>

          {/* Note */}
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Catatan Wali Kelas</span>
            <textarea
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Opsional..."
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md resize-none focus:ring-2 focus:ring-sky-600/20"
            />
          </label>

          {/* Explicit confirmation before remote write-back to Google Sheet */}
          {canSyncToGas && confirmRemote && (
            <div className="p-3.5 border border-amber-300 bg-amber-50 rounded-md text-xs text-amber-900 space-y-2">
              <div className="font-semibold">Konfirmasi Pembaruan Google Sheet</div>
              <p>
                Perubahan nilai <strong>{student.nama}</strong> akan menimpa baris NIS{' '}
                <span className="font-mono">{student.nis}</span> pada tab{' '}
                <span className="font-mono">Semester_{semester}</span> di Google Sheet Anda melalui
                Apps Script Web App. Lanjutkan?
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSubmit(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {saving ? 'Menyimpan...' : 'Ya, Perbarui Google Sheet'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRemote(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 pb-safe flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
          >
            Batal
          </button>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(false)}
              className={`px-3.5 py-2 text-xs font-medium rounded-md disabled:opacity-50 ${
                canSyncToGas
                  ? 'text-slate-800 bg-white border border-slate-300 hover:bg-slate-100'
                  : 'text-white bg-slate-900 hover:bg-slate-800'
              }`}
            >
              {saving ? 'Menyimpan...' : canSyncToGas ? 'Simpan Lokal' : 'Simpan Nilai'}
            </button>
            {canSyncToGas && !confirmRemote && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmRemote(true)}
                className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
              >
                Simpan ke Google Sheet
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
