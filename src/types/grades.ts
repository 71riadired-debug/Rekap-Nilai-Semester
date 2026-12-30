export type SemesterNumber = 1 | 2 | 3 | 4 | 5 | 6;

export type UserRole = 'admin' | 'guru';

export interface AuthUser {
  id: string;
  username: string;
  nama: string;
  role: UserRole;
  kelasAjar: string;
  mapelAjar: string;
  aktif: boolean;
  createdAt: string;
  source: 'env' | 'store';
}

export type AppView =
  | 'rekap'
  | 'semester'
  | 'mapel'
  | 'schema'
  | 'script'
  | 'connection'
  | 'users';

export type DataSourceMode =
  | 'empty'
  | 'sample'
  | 'apps_script'
  | 'sheet_csv'
  | 'local_csv';

export interface SchoolConfig {
  namaSekolah: string;
  logoUrl: string;
  tahunAjaran: string;
  kelasDefault: string;
  waliKelas: string;
  nipWaliKelas: string;
  kkm: number;
  gasUrl: string;
  sheetCsvUrl: string;
  enableWriteBack: boolean;
}

export interface Subject {
  kode: string;
  nama: string;
  kelompok: 'Umum' | 'Peminatan' | 'Kejuruan' | 'Muatan Lokal';
  kkm: number;
  aktif: boolean;
}

export interface Student {
  nis: string;
  nisn: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  kelas: string;
  statusAktif: 'Aktif' | 'Pindah' | 'Lulus';
}

export interface AttendanceRecord {
  sakit: number;
  izin: number;
  alfa: number;
}

export interface SemesterEntry {
  nis: string;
  scores: Record<string, number | null>;
  attendance: AttendanceRecord;
  catatan?: string;
}

export type SemesterMap = Record<SemesterNumber, Record<string, SemesterEntry>>;

export interface GradeDatabase {
  subjects: Subject[];
  students: Student[];
  semesters: SemesterMap;
  lastSyncedAt: string | null;
  sourceMode: DataSourceMode;
  sourceLabel: string;
}

export interface StudentCumulativeSummary {
  student: Student;
  semesterAverages: Record<SemesterNumber, number | null>;
  completedSemesters: number;
  cumulativeAverage: number | null;
  totalScoreSum: number;
  totalBelowKkm: number;
  rank: number | null;
  predicate: PredicateInfo;
  statusText: 'Tuntas' | 'Perlu Remedial' | 'Belum Ada Nilai';
}

export interface StudentSemesterRow {
  student: Student;
  scores: Record<string, number | null>;
  attendance: AttendanceRecord;
  catatan: string;
  total: number;
  average: number | null;
  belowKkmCount: number;
  rank: number | null;
  predicate: PredicateInfo;
  statusText: 'Tuntas' | 'Perlu Remedial' | 'Belum Ada Nilai';
}

export interface PredicateInfo {
  code: 'A' | 'B' | 'C' | 'D' | '-';
  label: string;
  textClass: string;
  bgClass: string;
}

export interface SheetColumnDef {
  kolom: string;
  header: string;
  tipe: string;
  wajib: boolean;
  contoh: string;
  rumus?: string;
  keterangan: string;
}

export interface SheetTabSchema {
  tabName: string;
  label: string;
  deskripsi: string;
  columns: SheetColumnDef[];
}

export const SEMESTER_NUMBERS: SemesterNumber[] = [1, 2, 3, 4, 5, 6];

export const ROMAN_SEMESTER: Record<SemesterNumber, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
  6: 'VI',
};

export const DEFAULT_SUBJECTS: Subject[] = [
  { kode: 'PAI', nama: 'Pendidikan Agama & Budi Pekerti', kelompok: 'Umum', kkm: 75, aktif: true },
  { kode: 'PPKN', nama: 'Pendidikan Pancasila', kelompok: 'Umum', kkm: 75, aktif: true },
  { kode: 'BIN', nama: 'Bahasa Indonesia', kelompok: 'Umum', kkm: 75, aktif: true },
  { kode: 'MTK', nama: 'Matematika', kelompok: 'Umum', kkm: 75, aktif: true },
  { kode: 'BIG', nama: 'Bahasa Inggris', kelompok: 'Umum', kkm: 75, aktif: true },
  { kode: 'IPA', nama: 'Ilmu Pengetahuan Alam', kelompok: 'Umum', kkm: 75, aktif: true },
  { kode: 'IPS', nama: 'Ilmu Pengetahuan Sosial', kelompok: 'Umum', kkm: 75, aktif: true },
  { kode: 'SBK', nama: 'Seni Budaya', kelompok: 'Umum', kkm: 75, aktif: true },
  { kode: 'PJOK', nama: 'Pendidikan Jasmani & Olahraga', kelompok: 'Peminatan', kkm: 75, aktif: true },
  { kode: 'INF', nama: 'Informatika', kelompok: 'Umum', kkm: 75, aktif: true },
];

export const DEFAULT_SCHOOL_CONFIG: SchoolConfig = {
  namaSekolah: 'SMP SANUDIN PANGKALAN BALAI',
  logoUrl: '',
  tahunAjaran: '2026/2027',
  kelasDefault: 'IX',
  waliKelas: 'Fredy Siswanto, S.Kom.',
  nipWaliKelas: '19930701 202407 1 000',
  kkm: 75,
  gasUrl: '',
  sheetCsvUrl: '',
  enableWriteBack: false,
};

export function createEmptySemesterMap(): SemesterMap {
  return {
    1: {},
    2: {},
    3: {},
    4: {},
    5: {},
    6: {},
  };
}

export function createEmptyDatabase(subjects: Subject[] = DEFAULT_SUBJECTS): GradeDatabase {
  return {
    subjects,
    students: [],
    semesters: createEmptySemesterMap(),
    lastSyncedAt: null,
    sourceMode: 'empty',
    sourceLabel: 'Belum Terhubung',
  };
}
