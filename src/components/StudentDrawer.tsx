import { Printer, X, Edit3 } from 'lucide-react';
import {
  GradeDatabase,
  ROMAN_SEMESTER,
  SEMESTER_NUMBERS,
  SchoolConfig,
  SemesterNumber,
  StudentCumulativeSummary,
} from '../types/grades';
import { formatScore, getPredicate } from '../utils/gradeCalculations';
import { TrendChart } from './TrendChart';

interface StudentDrawerProps {
  summary: StudentCumulativeSummary | null;
  db: GradeDatabase;
  config: SchoolConfig;
  onClose: () => void;
  onEditSemester: (nis: string, semester: SemesterNumber) => void;
}

export function StudentDrawer({
  summary,
  db,
  config,
  onClose,
  onEditSemester,
}: StudentDrawerProps) {
  if (!summary) return null;

  const { student } = summary;
  const activeSubjects = db.subjects.filter((s) => s.aktif);

  const trendData = SEMESTER_NUMBERS.map((sem) => ({
    semester: sem,
    roman: ROMAN_SEMESTER[sem],
    average: summary.semesterAverages[sem],
    studentCount: summary.semesterAverages[sem] !== null ? 1 : 0,
  }));

  const attendanceTotals = SEMESTER_NUMBERS.reduce(
    (acc, sem) => {
      const att = db.semesters[sem]?.[student.nis]?.attendance;
      if (att) {
        acc.sakit += att.sakit;
        acc.izin += att.izin;
        acc.alfa += att.alfa;
      }
      return acc;
    },
    { sakit: 0, izin: 0, alfa: 0 }
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div
        className="absolute inset-0 bg-slate-900/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-3xl bg-white h-full overflow-y-auto border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 font-mono">
              Transkrip Nilai Semester I–VI
            </p>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 truncate mt-0.5">
              {student.nama}
            </h2>
            <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums break-words">
              NIS {student.nis} · NISN {student.nisn || '—'} · {student.kelas} · {student.jenisKelamin === 'P' ? 'Perempuan' : 'Laki-laki'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cetak</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Tutup panel detail siswa"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-6 flex-1">
          {/* Summary metrics row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
            <div className="p-3.5 sm:p-4 bg-slate-50/80">
              <div className="text-xs text-slate-500">Rata-rata Akhir</div>
              <div className="text-xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
                {formatScore(summary.cumulativeAverage)}
              </div>
            </div>
            <div className="p-3.5 sm:p-4 bg-slate-50/80">
              <div className="text-xs text-slate-500">Peringkat</div>
              <div className="text-xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
                {summary.rank ? `#${summary.rank}` : '—'}
              </div>
            </div>
            <div className="p-3.5 sm:p-4 bg-slate-50/80">
              <div className="text-xs text-slate-500">Predikat</div>
              <div className={`text-sm font-semibold mt-2 ${summary.predicate.textClass}`}>
                {summary.predicate.code} · {summary.predicate.label}
              </div>
            </div>
            <div className="p-3.5 sm:p-4 bg-slate-50/80">
              <div className="text-xs text-slate-500">Total Absensi (S/I/A)</div>
              <div className="text-sm font-semibold text-slate-900 font-mono tabular-nums mt-2">
                {attendanceTotals.sakit} / {attendanceTotals.izin} / {attendanceTotals.alfa}
              </div>
            </div>
          </div>

          {/* Trend chart */}
          <div className="border border-slate-200 rounded-lg p-5">
            <TrendChart
              data={trendData}
              kkm={config.kkm}
              onSelectSemester={(sem) => onEditSemester(student.nis, sem)}
            />
          </div>

          {/* Subject matrix table */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Rincian Nilai per Mata Pelajaran
              </h3>
              <span className="text-xs text-slate-500 font-mono">
                KKM Global: {config.kkm}
              </span>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-3 sm:sticky sm:left-0 bg-slate-50 min-w-[140px]">Mata Pelajaran</th>
                    {SEMESTER_NUMBERS.map((sem) => (
                      <th key={sem} className="py-2.5 px-2.5 text-right whitespace-nowrap">
                        <button
                          onClick={() => onEditSemester(student.nis, sem)}
                          className="inline-flex items-center gap-1 hover:text-sky-700 transition-colors"
                          title={`Ubah nilai Semester ${ROMAN_SEMESTER[sem]}`}
                        >
                          {ROMAN_SEMESTER[sem]}
                          <Edit3 className="w-3 h-3 opacity-60" />
                        </button>
                      </th>
                    ))}
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Rata-rata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {activeSubjects.map((subj) => {
                    const vals = SEMESTER_NUMBERS.map(
                      (sem) => db.semesters[sem]?.[student.nis]?.scores?.[subj.kode] ?? null
                    );
                    const present = vals.filter((v): v is number => v !== null);
                    const avg =
                      present.length > 0
                        ? present.reduce((a, b) => a + b, 0) / present.length
                        : null;
                    const pred = getPredicate(avg, subj.kkm || config.kkm);

                    return (
                      <tr key={subj.kode} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 sm:sticky sm:left-0 bg-white">
                          <div className="font-medium text-slate-900 text-[13px]">{subj.nama}</div>
                          <div className="text-xs text-slate-400 font-mono">
                            {subj.kode} · KKM {subj.kkm}
                          </div>
                        </td>
                        {vals.map((val, idx) => {
                          const below = val !== null && val < (subj.kkm || config.kkm);
                          return (
                            <td
                              key={idx}
                              className={`py-2.5 px-2.5 text-right font-mono tabular-nums text-[13px] ${
                                below
                                  ? 'text-rose-700 font-semibold bg-rose-50/50'
                                  : val === null
                                    ? 'text-slate-300'
                                    : 'text-slate-800'
                              }`}
                            >
                              {val !== null ? formatScore(val, 0) : '—'}
                            </td>
                          );
                        })}
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums text-[13px] font-semibold ${pred.textClass}`}
                        >
                          {formatScore(avg)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 border-t border-slate-200 text-[13px] font-semibold text-slate-900">
                    <td className="py-2.5 px-3">Rata-rata Semester</td>
                    {SEMESTER_NUMBERS.map((sem) => (
                      <td key={sem} className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                        {formatScore(summary.semesterAverages[sem])}
                      </td>
                    ))}
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-800">
                      {formatScore(summary.cumulativeAverage)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Notes per semester */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">
              Catatan Wali Kelas per Semester
            </h3>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {SEMESTER_NUMBERS.map((sem) => {
                const entry = db.semesters[sem]?.[student.nis];
                return (
                  <div key={sem} className="px-4 py-3 flex items-start justify-between gap-4">
                    <div className="text-xs font-mono text-slate-500 w-24 shrink-0 pt-0.5">
                      Semester {ROMAN_SEMESTER[sem]}
                    </div>
                    <div className="text-sm text-slate-700 flex-1">
                      {entry?.catatan ? entry.catatan : <span className="text-slate-400">Belum ada catatan</span>}
                    </div>
                    <button
                      onClick={() => onEditSemester(student.nis, sem)}
                      className="text-xs font-medium text-sky-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      Ubah
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
