import {
  DEFAULT_SUBJECTS,
  GradeDatabase,
  SEMESTER_NUMBERS,
  SemesterMap,
  Student,
  createEmptySemesterMap,
} from '../types/grades';

const SAMPLE_STUDENTS: Student[] = [
  { nis: '2024001', nisn: '0081120301', nama: 'Aisyah Putri Ramadhani', jenisKelamin: 'P', kelas: 'XII IPA 1', statusAktif: 'Aktif' },
  { nis: '2024002', nisn: '0081120302', nama: 'Bagas Pratama Wijaya', jenisKelamin: 'L', kelas: 'XII IPA 1', statusAktif: 'Aktif' },
  { nis: '2024003', nisn: '0081120303', nama: 'Citra Dewi Lestari', jenisKelamin: 'P', kelas: 'XII IPA 1', statusAktif: 'Aktif' },
  { nis: '2024004', nisn: '0081120304', nama: 'Dimas Aditya Saputra', jenisKelamin: 'L', kelas: 'XII IPA 1', statusAktif: 'Aktif' },
  { nis: '2024005', nisn: '0081120305', nama: 'Eka Nurul Hidayah', jenisKelamin: 'P', kelas: 'XII IPA 1', statusAktif: 'Aktif' },
  { nis: '2024006', nisn: '0081120306', nama: 'Fajar Nugroho', jenisKelamin: 'L', kelas: 'XII IPA 2', statusAktif: 'Aktif' },
  { nis: '2024007', nisn: '0081120307', nama: 'Gita Maharani', jenisKelamin: 'P', kelas: 'XII IPA 2', statusAktif: 'Aktif' },
  { nis: '2024008', nisn: '0081120308', nama: 'Hendra Gunawan', jenisKelamin: 'L', kelas: 'XII IPA 2', statusAktif: 'Aktif' },
  { nis: '2024009', nisn: '0081120309', nama: 'Indah Permata Sari', jenisKelamin: 'P', kelas: 'XII IPA 2', statusAktif: 'Aktif' },
  { nis: '2024010', nisn: '0081120310', nama: 'Joko Santoso', jenisKelamin: 'L', kelas: 'XII IPA 2', statusAktif: 'Aktif' },
  { nis: '2024011', nisn: '0081120311', nama: 'Kartika Sari Utami', jenisKelamin: 'P', kelas: 'XII IPA 1', statusAktif: 'Aktif' },
  { nis: '2024012', nisn: '0081120312', nama: 'Lukman Hakim', jenisKelamin: 'L', kelas: 'XII IPA 2', statusAktif: 'Aktif' },
];

// Deterministic realistic score profile per student (no Math.random flicker)
const BASE_SCORES: Record<string, number> = {
  '2024001': 91,
  '2024002': 82,
  '2024003': 89,
  '2024004': 74,
  '2024005': 86,
  '2024006': 79,
  '2024007': 93,
  '2024008': 71,
  '2024009': 85,
  '2024010': 77,
  '2024011': 88,
  '2024012': 81,
};

export function createSamplePreviewDatabase(): GradeDatabase {
  const semesters: SemesterMap = createEmptySemesterMap();
  const subjects = DEFAULT_SUBJECTS.map((s) => ({ ...s }));

  for (const sem of SEMESTER_NUMBERS) {
    for (let sIdx = 0; sIdx < SAMPLE_STUDENTS.length; sIdx += 1) {
      const student = SAMPLE_STUDENTS[sIdx];
      const base = BASE_SCORES[student.nis] ?? 80;
      const semDrift = (sem - 3) * 0.7;
      const scores: Record<string, number | null> = {};

      for (let mIdx = 0; mIdx < subjects.length; mIdx += 1) {
        const subj = subjects[mIdx];
        const wave = ((sIdx * 7 + mIdx * 5 + sem * 3) % 9) - 4;
        const val = Math.max(66, Math.min(98, Math.round(base + semDrift + wave)));
        scores[subj.kode] = val;
      }

      semesters[sem][student.nis] = {
        nis: student.nis,
        scores,
        attendance: {
          sakit: (sIdx + sem) % 4 === 0 ? 1 : 0,
          izin: (sIdx + sem * 2) % 5 === 0 ? 1 : 0,
          alfa: base < 75 && sem % 2 === 1 ? 1 : 0,
        },
        catatan:
          base >= 88
            ? 'Sangat konsisten dan aktif dalam pembelajaran.'
            : base < 75
              ? 'Perlu pendampingan tambahan pada mapel eksakta.'
              : 'Perkembangan belajar baik, terus tingkatkan.',
      };
    }
  }

  return {
    subjects,
    students: SAMPLE_STUDENTS,
    semesters,
    lastSyncedAt: new Date().toISOString(),
    sourceMode: 'sample',
    sourceLabel: 'Pratinjau Data Contoh',
  };
}
