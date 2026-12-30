import { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Code2,
  Download,
  Edit3,
  FileSpreadsheet,
  KeyRound,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Printer,
  RefreshCw,
  Search,
  Table2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AppView,
  AttendanceRecord,
  AuthUser,
  DEFAULT_SCHOOL_CONFIG,
  DEFAULT_SUBJECTS,
  GradeDatabase,
  ROMAN_SEMESTER,
  SEMESTER_NUMBERS,
  SchoolConfig,
  SemesterNumber,
  Subject,
  createEmptyDatabase,
} from './types/grades';
import {
  computeCumulativeSummaries,
  computeSemesterRows,
  computeSemesterTrend,
  computeSubjectAverages,
  downloadTextFile,
  exportCumulativeToCsv,
  exportSemesterToCsv,
  formatScore,
  normalizeAppsScriptPayload,
  parseCsvIntoDatabase,
} from './utils/gradeCalculations';
import { createSamplePreviewDatabase } from './data/sampleGrades';
import { TrendChart, MiniSparkline } from './components/TrendChart';
import { StudentDrawer } from './components/StudentDrawer';
import { GradeEditModal } from './components/GradeEditModal';
import { SheetSchemaView } from './components/SheetSchemaView';
import { AppsScriptView } from './components/AppsScriptView';
import { ConnectionView } from './components/ConnectionView';
import { LoginScreen, type AuthBackendMode } from './components/LoginScreen';
import { UsersView } from './components/UsersView';
import { SubjectManager } from './components/SubjectManager';
import { SchoolLogo } from './components/SchoolLogo';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { callGasAction, fetchApi, readJsonSafely } from './utils/safeFetch';
import { canEditStudentClass, getAllowedSubjectSet } from './utils/teacherPermissions';

const STORAGE_CONFIG_KEY = 'rekap_nilai_config_v1';
const STORAGE_SUBJECTS_KEY = 'rekap_nilai_subjects_v1';

const NAV_ITEMS: { id: AppView; label: string; icon: typeof LayoutDashboard; adminOnly?: boolean }[] = [
  { id: 'rekap', label: 'Rekap Kumulatif', icon: LayoutDashboard },
  { id: 'semester', label: 'Nilai per Semester', icon: Table2 },
  { id: 'mapel', label: 'Mata Pelajaran', icon: BookMarked, adminOnly: true },
  { id: 'schema', label: 'Struktur Sheet', icon: FileSpreadsheet, adminOnly: true },
  { id: 'script', label: 'Kode Apps Script', icon: Code2, adminOnly: true },
  { id: 'connection', label: 'Koneksi Data', icon: Link2, adminOnly: true },
  { id: 'users', label: 'Kelola Pengguna', icon: Users, adminOnly: true },
];

const VIEW_TITLES: Record<AppView, string> = {
  rekap: 'Rekap Nilai Kumulatif (Semester I–VI)',
  semester: 'Rincian Nilai per Semester',
  mapel: 'Kelola Mata Pelajaran',
  schema: 'Struktur Google Sheet',
  script: 'Kode Google Apps Script',
  connection: 'Koneksi Google Sheet & Apps Script',
  users: 'Kelola Pengguna (Admin & Guru)',
};

function loadInitialConfig(): SchoolConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (!raw) return DEFAULT_SCHOOL_CONFIG;
    return { ...DEFAULT_SCHOOL_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SCHOOL_CONFIG;
  }
}

function loadInitialSubjects(): Subject[] {
  try {
    const raw = localStorage.getItem(STORAGE_SUBJECTS_KEY);
    if (!raw) return DEFAULT_SUBJECTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SUBJECTS;
  } catch {
    return DEFAULT_SUBJECTS;
  }
}

export default function App() {
  // Authentication state (token kept strictly in React memory)
  const [authChecking, setAuthChecking] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(true);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [serverApiUnavailable, setServerApiUnavailable] = useState(false);
  const [authBackend, setAuthBackend] = useState<AuthBackendMode>('server');
  const [gasAuthUrl, setGasAuthUrl] = useState('');
  const [authStatusError, setAuthStatusError] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);

  const [view, setView] = useState<AppView>('rekap');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [config, setConfig] = useState<SchoolConfig>(loadInitialConfig);
  const [db, setDb] = useState<GradeDatabase>(() => createEmptyDatabase(loadInitialSubjects()));
  const [activeSemester, setActiveSemester] = useState<SemesterNumber>(1);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Tuntas' | 'Perlu Remedial'>('ALL');
  const [sortBy, setSortBy] = useState<'rank' | 'nama' | 'nis' | 'avg_desc' | 'avg_asc'>('rank');

  // Sync feedback
  const [syncing, setSyncing] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSuccess, setSyncSuccess] = useState<string | null>(null);

  // Selected student drawer & grade editor modal
  const [selectedStudentNis, setSelectedStudentNis] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<{ nis: string; semester: SemesterNumber } | null>(
    null
  );

  // Quick add student modal
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [newStudentNis, setNewStudentNis] = useState('');
  const [newStudentNisn, setNewStudentNisn] = useState('');
  const [newStudentNama, setNewStudentNama] = useState('');
  const [newStudentKelas, setNewStudentKelas] = useState(config.kelasDefault);
  const [newStudentJk, setNewStudentJk] = useState<'L' | 'P'>('L');
  const [addStudentError, setAddStudentError] = useState<string | null>(null);
  const [showChangePassword, setShowChangePassword] = useState(false);

  // Check auth bootstrap status on initial load
  const checkAuthStatus = async () => {
    setAuthChecking(true);
    setAuthStatusError(null);
    setServerApiUnavailable(false);
    try {
      const { response: res } = await fetchApi('/api/auth/status');
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (res.status === 404 || contentType.includes('text/html')) {
        setServerApiUnavailable(true);
        setAuthStatusError(
          'Layanan login server (/api) tidak aktif di alamat ini. Gunakan tab Google Apps Script (/exec) atau klik Masuk Tanpa URL (Pratinjau).'
        );
        return;
      }
      const json = await readJsonSafely<{
        ok?: boolean;
        initialized?: boolean;
        envAdminConfigured?: boolean;
        error?: string;
      }>(res, 'api');
      if (!res.ok || json.ok === false) {
        throw new Error(json.error || 'Gagal memeriksa status akun server.');
      }
      setAuthInitialized(Boolean(json.initialized));
      setEnvAdminConfigured(Boolean(json.envAdminConfigured));
    } catch (err) {
      setAuthStatusError(
        err instanceof Error
          ? err.message
          : 'Tidak dapat terhubung ke layanan login server.'
      );
    } finally {
      setAuthChecking(false);
    }
  };

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const handleLogout = async () => {
    if (authToken && authBackend !== 'preview') {
      if (authBackend === 'gas' && gasAuthUrl) {
        await callGasAction(gasAuthUrl, { action: 'logout', token: authToken }).catch(() => {});
      } else {
        await fetchApi('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        }).catch(() => {});
      }
    }
    setAuthToken(null);
    setAuthUser(null);
    setAuthInitialized(true);
    setView('rekap');
    setSelectedStudentNis(null);
    setEditTarget(null);
    setSyncError(null);
    setSyncSuccess(null);
  };

  const handleEnterPreview = () => {
    if (!serverApiUnavailable) return;
    setAuthUser({
      id: 'preview-local',
      username: 'pratinjau',
      nama: 'Mode Pratinjau',
      role: 'admin',
      kelasAjar: '*',
      mapelAjar: '*',
      aktif: true,
      createdAt: new Date().toISOString(),
      source: 'store',
    });
    setAuthToken('preview-local');
    setAuthBackend('preview');
    setView('script');
  };

  const handleAuthenticated = (
    user: AuthUser,
    token: string,
    backend: AuthBackendMode = 'server',
    gasUrlUsed?: string
  ) => {
    setAuthUser(user);
    setAuthToken(token);
    setAuthBackend(backend);
    if (backend === 'gas' && gasUrlUsed) {
      setGasAuthUrl(gasUrlUsed);
      setConfig((prev) => ({ ...prev, gasUrl: gasUrlUsed }));
    }
    setAuthInitialized(true);
    setView('rekap');
    if (user.role === 'guru' && user.kelasAjar && user.kelasAjar !== '*') {
      setClassFilter(user.kelasAjar);
    } else {
      setClassFilter('ALL');
    }
  };

  const handleUnauthorized = () => {
    setAuthToken(null);
    setAuthUser(null);
    setSyncError('Sesi Anda telah berakhir. Silakan masuk kembali.');
  };

  // Persist school configuration & subject list locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignore quota errors
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SUBJECTS_KEY, JSON.stringify(db.subjects));
    } catch {
      // Ignore quota errors
    }
  }, [db.subjects]);

  // Derived analytics
  const activeSubjects = useMemo(() => db.subjects.filter((s) => s.aktif), [db.subjects]);

  const classOptions = useMemo(() => {
    const unique = new Set<string>();
    db.students.forEach((s) => {
      if (s.kelas && s.kelas !== '-') unique.add(s.kelas);
    });
    return Array.from(unique).sort();
  }, [db.students]);

  const cumulativeSummaries = useMemo(
    () => computeCumulativeSummaries(db, config.kkm),
    [db, config.kkm]
  );

  const semesterTrend = useMemo(
    () => computeSemesterTrend(db, config.kkm),
    [db, config.kkm]
  );

  const semesterRows = useMemo(
    () => computeSemesterRows(db, activeSemester, config.kkm),
    [db, activeSemester, config.kkm]
  );

  const subjectAverages = useMemo(
    () => computeSubjectAverages(semesterRows, db.subjects),
    [semesterRows, db.subjects]
  );

  const filteredCumulative = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cumulativeSummaries
      .filter((s) => {
        if (classFilter !== 'ALL' && s.student.kelas !== classFilter) return false;
        if (statusFilter !== 'ALL' && s.statusText !== statusFilter) return false;
        if (q) {
          return (
            s.student.nama.toLowerCase().includes(q) ||
            s.student.nis.toLowerCase().includes(q) ||
            s.student.nisn.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'nama') return a.student.nama.localeCompare(b.student.nama);
        if (sortBy === 'nis') return a.student.nis.localeCompare(b.student.nis);
        if (sortBy === 'avg_asc') return (a.cumulativeAverage ?? 999) - (b.cumulativeAverage ?? 999);
        if (sortBy === 'avg_desc') return (b.cumulativeAverage ?? -1) - (a.cumulativeAverage ?? -1);
        return (a.rank ?? 9999) - (b.rank ?? 9999);
      });
  }, [cumulativeSummaries, classFilter, statusFilter, searchQuery, sortBy]);

  const filteredSemesterRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return semesterRows
      .filter((r) => {
        if (classFilter !== 'ALL' && r.student.kelas !== classFilter) return false;
        if (statusFilter !== 'ALL' && r.statusText !== statusFilter) return false;
        if (q) {
          return (
            r.student.nama.toLowerCase().includes(q) ||
            r.student.nis.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'nama') return a.student.nama.localeCompare(b.student.nama);
        if (sortBy === 'nis') return a.student.nis.localeCompare(b.student.nis);
        if (sortBy === 'avg_asc') return (a.average ?? 999) - (b.average ?? 999);
        if (sortBy === 'avg_desc') return (b.average ?? -1) - (a.average ?? -1);
        return (a.rank ?? 9999) - (b.rank ?? 9999);
      });
  }, [semesterRows, classFilter, statusFilter, searchQuery, sortBy]);

  // Overall KPI metrics
  const kpiStats = useMemo(() => {
    const withScores = cumulativeSummaries.filter((s) => s.cumulativeAverage !== null);
    const totalStudents = db.students.length;
    const avgAll =
      withScores.length > 0
        ? withScores.reduce((acc, s) => acc + (s.cumulativeAverage ?? 0), 0) / withScores.length
        : null;
    const passed = withScores.filter((s) => s.statusText === 'Tuntas').length;
    const passRate = withScores.length > 0 ? (passed / withScores.length) * 100 : null;
    const topStudent =
      withScores.length > 0
        ? [...withScores].sort((a, b) => (b.cumulativeAverage ?? 0) - (a.cumulativeAverage ?? 0))[0]
        : null;

    return { totalStudents, avgAll, passed, withScoresCount: withScores.length, passRate, topStudent };
  }, [cumulativeSummaries, db.students.length]);

  const selectedSummary = useMemo(
    () =>
      selectedStudentNis
        ? cumulativeSummaries.find((s) => s.student.nis === selectedStudentNis) ?? null
        : null,
    [selectedStudentNis, cumulativeSummaries]
  );

  const editStudentObj = useMemo(
    () => (editTarget ? db.students.find((s) => s.nis === editTarget.nis) ?? null : null),
    [editTarget, db.students]
  );

  // Count existing grade entries per subject code (used for edit/delete warnings)
  const scoreCountsByKode = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const sem of SEMESTER_NUMBERS) {
      const entries = Object.values(db.semesters[sem] ?? {});
      for (const entry of entries) {
        for (const [kode, val] of Object.entries(entry.scores ?? {})) {
          if (val !== null && val !== undefined) {
            counts[kode] = (counts[kode] ?? 0) + 1;
          }
        }
      }
    }
    return counts;
  }, [db.semesters]);

  // Handlers
  const handleAddSubject = (newSubj: Subject) => {
    setDb((prev) => ({
      ...prev,
      subjects: [...prev.subjects, newSubj],
    }));
    setSyncSuccess(`Mata pelajaran "${newSubj.kode} · ${newSubj.nama}" berhasil ditambahkan.`);
  };

  const handleUpdateSubject = (originalKode: string, updated: Subject) => {
    setDb((prev) => {
      const nextSubjects = prev.subjects.map((s) =>
        s.kode === originalKode ? updated : s
      );

      // Migrate score keys across Semesters I–VI if kode was renamed
      if (originalKode === updated.kode) {
        return { ...prev, subjects: nextSubjects };
      }

      const nextSemesters = { ...prev.semesters };
      for (const sem of SEMESTER_NUMBERS) {
        const semMap = { ...prev.semesters[sem] };
        for (const nis of Object.keys(semMap)) {
          const entry = semMap[nis];
          if (originalKode in (entry.scores ?? {})) {
            const nextScores = { ...entry.scores };
            nextScores[updated.kode] = nextScores[originalKode];
            delete nextScores[originalKode];
            semMap[nis] = { ...entry, scores: nextScores };
          }
        }
        nextSemesters[sem] = semMap;
      }

      return { ...prev, subjects: nextSubjects, semesters: nextSemesters };
    });
    setSyncSuccess(`Mata pelajaran "${updated.kode} · ${updated.nama}" berhasil diperbarui.`);
  };

  const handleDeleteSubject = (kode: string) => {
    setDb((prev) => {
      const nextSubjects = prev.subjects.filter((s) => s.kode !== kode);
      const nextSemesters = { ...prev.semesters };
      for (const sem of SEMESTER_NUMBERS) {
        const semMap = { ...prev.semesters[sem] };
        for (const nis of Object.keys(semMap)) {
          const entry = semMap[nis];
          if (kode in (entry.scores ?? {})) {
            const nextScores = { ...entry.scores };
            delete nextScores[kode];
            semMap[nis] = { ...entry, scores: nextScores };
          }
        }
        nextSemesters[sem] = semMap;
      }
      return { ...prev, subjects: nextSubjects, semesters: nextSemesters };
    });
    setSyncSuccess(`Mata pelajaran "${kode}" berhasil dihapus.`);
  };

  const handleLoadSample = () => {
    setSyncError(null);
    setDb(createSamplePreviewDatabase());
    setClassFilter('ALL');
    setStatusFilter('ALL');
    setSyncSuccess('Data contoh pratinjau berhasil dimuat (12 siswa, Semester I–VI).');
    setView('rekap');
  };

  const handleClearData = () => {
    setDb(createEmptyDatabase(db.subjects));
    setSelectedStudentNis(null);
    setSyncSuccess('Data berhasil dikosongkan. Siap dihubungkan ke Google Sheet Anda.');
    setSyncError(null);
  };

  const handleFetchAppsScript = async (url: string) => {
    setSyncing(true);
    setSyncError(null);
    setSyncSuccess(null);
    try {
      if (authBackend === 'gas') {
        const directJson = await callGasAction<{
          ok?: boolean;
          error?: string;
        }>(url, { action: 'getAll', token: authToken });
        if (directJson.ok === false) {
          if (/sesi/i.test(directJson.error || '')) {
            handleUnauthorized();
            return;
          }
          throw new Error(directJson.error || 'Gagal terhubung ke Google Apps Script.');
        }
        const parsed = normalizeAppsScriptPayload(directJson, db.subjects, config.kkm);
        setDb(parsed);
        setSyncSuccess(
          `Sinkronisasi selesai: ${parsed.students.length} siswa dan ${parsed.subjects.length} mata pelajaran dimuat dari Google Sheet.`
        );
        setClassFilter('ALL');
        setStatusFilter('ALL');
        setView('rekap');
        return;
      }

      const { response } = await fetchApi('/api/gas/fetch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken ?? ''}`,
        },
        body: JSON.stringify({ url, action: 'all' }),
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      const result = await readJsonSafely<{
        ok: boolean;
        format?: 'json' | 'csv';
        data?: unknown;
        error?: string;
      }>(response);
      if (!response.ok || !result.ok) {
        throw new Error(result.error || 'Gagal terhubung ke Google Apps Script.');
      }

      if (result.format === 'csv' && typeof result.data === 'string') {
        const parsed = parseCsvIntoDatabase(result.data, 'rekap', db, config.kkm);
        parsed.sourceMode = 'apps_script';
        parsed.sourceLabel = 'Google Apps Script (CSV)';
        setDb(parsed);
        setSyncSuccess(`Berhasil memuat ${parsed.students.length} siswa dari Apps Script.`);
      } else {
        const parsed = normalizeAppsScriptPayload(result.data, db.subjects, config.kkm);
        setDb(parsed);
        setSyncSuccess(
          `Sinkronisasi selesai: ${parsed.students.length} siswa dan ${parsed.subjects.length} mata pelajaran dimuat dari Google Sheet.`
        );
      }
      setClassFilter('ALL');
      setStatusFilter('ALL');
      setView('rekap');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Gagal mengambil data dari Apps Script.');
    } finally {
      setSyncing(false);
    }
  };

  const handleFetchSheetCsv = async (url: string, target: 'rekap' | SemesterNumber) => {
    setSyncing(true);
    setSyncError(null);
    setSyncSuccess(null);
    try {
      const { response } = await fetchApi('/api/gas/fetch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken ?? ''}`,
        },
        body: JSON.stringify({ url }),
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      const result = await readJsonSafely<{
        ok: boolean;
        data?: string;
        error?: string;
      }>(response);
      if (!response.ok || !result.ok || typeof result.data !== 'string') {
        throw new Error(result.error || 'Gagal mengambil CSV dari Google Sheet.');
      }
      const next = parseCsvIntoDatabase(result.data, target, db, config.kkm);
      setDb(next);
      setSyncSuccess(
        `Berhasil mengimpor CSV (${next.students.length} siswa) ke ${
          target === 'rekap' ? 'Rekap Kumulatif' : `Semester ${ROMAN_SEMESTER[target]}`
        }.`
      );
      setView(target === 'rekap' ? 'rekap' : 'semester');
      if (target !== 'rekap') setActiveSemester(target);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Gagal memproses CSV Google Sheet.');
    } finally {
      setSyncing(false);
    }
  };

  const handleImportLocalCsv = (csvText: string, target: 'rekap' | SemesterNumber) => {
    setSyncError(null);
    setSyncSuccess(null);
    try {
      const next = parseCsvIntoDatabase(csvText, target, db, config.kkm);
      next.sourceMode = 'local_csv';
      next.sourceLabel = `File CSV Lokal (${
        target === 'rekap' ? 'Rekap' : `Sem ${ROMAN_SEMESTER[target]}`
      })`;
      setDb(next);
      setSyncSuccess(
        `File CSV berhasil dibaca (${next.students.length} siswa).`
      );
      setView(target === 'rekap' ? 'rekap' : 'semester');
      if (target !== 'rekap') setActiveSemester(target);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Format CSV tidak valid.');
    }
  };

  const handleSaveGrade = async (
    semester: SemesterNumber,
    nis: string,
    scores: Record<string, number | null>,
    attendance: AttendanceRecord,
    catatan: string,
    syncToRemote: boolean
  ) => {
    const student = db.students.find((s) => s.nis === nis);
    if (student && !canEditStudentClass(authUser, student.kelas)) {
      throw new Error(
        `Anda hanya memiliki akses input nilai untuk kelas ${authUser?.kelasAjar}.`
      );
    }

    const allowedSubjects = getAllowedSubjectSet(authUser);
    const filteredScores: Record<string, number | null> = {};
    for (const [kode, val] of Object.entries(scores)) {
      if (!allowedSubjects || allowedSubjects.has(kode.trim().toUpperCase())) {
        filteredScores[kode] = val;
      }
    }

    if (syncToRemote && config.gasUrl.trim()) {
      if (authBackend === 'gas') {
        const directRes = await callGasAction<{ ok?: boolean; error?: string }>(
          config.gasUrl.trim(),
          {
            action: 'saveGrade',
            token: authToken,
            semester,
            nis,
            nama: student?.nama ?? '',
            kelas: student?.kelas ?? '',
            scores: filteredScores,
            attendance,
            catatan,
          }
        );
        if (directRes.ok === false) {
          if (/sesi/i.test(directRes.error || '')) {
            handleUnauthorized();
          }
          throw new Error(directRes.error || 'Gagal memperbarui Google Sheet melalui Apps Script.');
        }
        setSyncSuccess(`Nilai ${student?.nama ?? nis} (Sem ${ROMAN_SEMESTER[semester]}) tersimpan ke Google Sheet.`);
      } else {
        const { response: resp } = await fetchApi('/api/gas/save', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken ?? ''}`,
          },
          body: JSON.stringify({
            url: config.gasUrl.trim(),
            payload: {
              action: 'saveGrade',
              semester,
              nis,
              nama: student?.nama ?? '',
              kelas: student?.kelas ?? '',
              scores: filteredScores,
              attendance,
              catatan,
            },
          }),
        });
        if (resp.status === 401) {
          handleUnauthorized();
          throw new Error('Sesi berakhir. Silakan masuk kembali.');
        }
        const result = await readJsonSafely<{ ok: boolean; error?: string }>(resp);
        if (!resp.ok || !result.ok) {
          throw new Error(result.error || 'Gagal memperbarui Google Sheet melalui Apps Script.');
        }
        setSyncSuccess(`Nilai ${student?.nama ?? nis} (Sem ${ROMAN_SEMESTER[semester]}) tersimpan ke Google Sheet.`);
      }
    } else {
      setSyncSuccess(`Nilai ${student?.nama ?? nis} (Sem ${ROMAN_SEMESTER[semester]}) berhasil disimpan.`);
    }

    setDb((prev) => {
      const existingScores = prev.semesters[semester]?.[nis]?.scores ?? {};
      return {
        ...prev,
        semesters: {
          ...prev.semesters,
          [semester]: {
            ...prev.semesters[semester],
            [nis]: {
              nis,
              scores: allowedSubjects ? { ...existingScores, ...filteredScores } : filteredScores,
              attendance,
              catatan,
            },
          },
        },
      };
    });
  };

  const handleDownloadExcel = async (includeData: boolean) => {
    setDownloadingExcel(true);
    setSyncError(null);
    setSyncSuccess(null);
    try {
      const { response } = await fetchApi('/api/template/excel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken ?? ''}`,
        },
        body: JSON.stringify({
          config: {
            namaSekolah: config.namaSekolah,
            tahunAjaran: config.tahunAjaran,
            kelasDefault: config.kelasDefault,
            waliKelas: config.waliKelas,
            nipWaliKelas: config.nipWaliKelas,
            kkm: config.kkm,
          },
          subjects: db.subjects,
          students: includeData ? db.students : undefined,
          semesters: includeData ? db.semesters : undefined,
          includeData,
        }),
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      if (!response.ok) {
        let errorMsg = 'Gagal membuat file Excel (.xlsx).';
        try {
          const errBody = await readJsonSafely<{ error?: string }>(response);
          if (errBody?.error) errorMsg = errBody.error;
        } catch (parseErr) {
          if (parseErr instanceof Error) errorMsg = parseErr.message;
        }
        throw new Error(errorMsg);
      }
      const blob = await response.blob();
      const filename = includeData
        ? 'Rekap_Nilai_Semester_I-VI.xlsx'
        : 'Template_Rekap_Nilai_Semester_I-VI.xlsx';
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setSyncSuccess(
        includeData
          ? `File Excel "${filename}" berisi ${db.students.length} siswa dan rumus otomatis berhasil diunduh.`
          : `Template Excel "${filename}" (11 tab lengkap dengan rumus & validasi) berhasil diunduh.`
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Gagal mengunduh file Excel.');
    } finally {
      setDownloadingExcel(false);
    }
  };

  const assignedGuruClass =
    authUser?.role === 'guru' && authUser.kelasAjar && authUser.kelasAjar !== '*'
      ? authUser.kelasAjar
      : null;

  const openAddStudentModal = () => {
    setAddStudentError(null);
    setNewStudentKelas(assignedGuruClass || config.kelasDefault);
    setShowAddStudent(true);
  };

  const handleAddStudent = () => {
    const nis = newStudentNis.trim();
    const nama = newStudentNama.trim();
    if (!nis || !nama) {
      setAddStudentError('NIS dan Nama siswa wajib diisi.');
      return;
    }
    if (db.students.some((s) => s.nis === nis)) {
      setAddStudentError(`NIS "${nis}" sudah terdaftar.`);
      return;
    }
    setAddStudentError(null);
    const targetClass = assignedGuruClass || newStudentKelas.trim() || config.kelasDefault;
    setDb((prev) => ({
      ...prev,
      students: [
        ...prev.students,
        {
          nis,
          nisn: newStudentNisn.trim(),
          nama,
          jenisKelamin: newStudentJk,
          kelas: targetClass,
          statusAktif: 'Aktif',
        },
      ],
    }));
    setNewStudentNis('');
    setNewStudentNisn('');
    setNewStudentNama('');
    setShowAddStudent(false);
    setEditTarget({ nis, semester: activeSemester });
  };

  const isPreviewMode = authBackend === 'preview';
  const canSyncWriteBack =
    !isPreviewMode &&
    Boolean(config.gasUrl.trim()) &&
    config.gasUrl.includes('script.google.com') &&
    (authBackend === 'gas' || config.enableWriteBack);

  const isAdmin = authUser?.role === 'admin';
  const visibleNavItems = NAV_ITEMS.filter(
    (item) => (!item.adminOnly || isAdmin) && !(isPreviewMode && item.id === 'users')
  );

  const navigate = (target: AppView) => {
    const item = NAV_ITEMS.find((n) => n.id === target);
    if (item?.adminOnly && !isAdmin) return;
    setView(target);
    setMobileMenuOpen(false);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-xs font-mono text-slate-500">Memeriksa sesi masuk...</div>
      </div>
    );
  }

  if (!authUser || !authToken) {
    return (
      <LoginScreen
        initialized={authInitialized}
        envAdminConfigured={envAdminConfigured}
        serverApiUnavailable={serverApiUnavailable}
        defaultGasUrl={config.gasUrl}
        config={config}
        subjects={db.subjects}
        schoolName={config.namaSekolah}
        logoUrl={config.logoUrl}
        statusError={authStatusError}
        onRetryStatus={checkAuthStatus}
        onServerUnavailable={() => {
          setServerApiUnavailable(true);
          setAuthStatusError(
            'Layanan login server (/api) tidak aktif di alamat ini. Gunakan tab Google Apps Script (/exec) atau klik Masuk Tanpa URL (Pratinjau).'
          );
        }}
        onEnterPreview={serverApiUnavailable ? handleEnterPreview : undefined}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/35 lg:hidden no-print"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-50 lg:z-20 h-screen w-60 bg-white border-r border-slate-200 flex flex-col shrink-0 transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between gap-2">
          <button
            onClick={() => navigate('rekap')}
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <SchoolLogo logoUrl={config.logoUrl} schoolName={config.namaSekolah} size="sm" />
            <span className="font-semibold text-[15px] tracking-tight text-slate-900 truncate whitespace-nowrap">
              Rekap Nilai
            </span>
          </button>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="p-1 text-slate-500 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Menu utama">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet footer info + active account & logout */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-900 truncate">{authUser.nama}</div>
            <div className="text-[11px] text-slate-500">
              {authUser.role === 'admin' ? 'Administrator' : 'Guru'} ·{' '}
              <span className="font-mono">{authUser.username}</span>
            </div>
            {authUser.role === 'guru' && (
              <div className="text-[11px] text-slate-400 truncate">
                {authUser.kelasAjar === '*' ? 'Semua Kelas' : authUser.kelasAjar} ·{' '}
                {authUser.mapelAjar === '*' ? 'Semua Mapel' : authUser.mapelAjar}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            {authBackend !== 'preview' && (
              <button
                type="button"
                onClick={() => setShowChangePassword(true)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Password
              </button>
            )}
            <button
              onClick={handleLogout}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400 font-mono tabular-nums">
            {db.sourceLabel} · KKM {config.kkm}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-16 lg:pb-0">
        {/* Top Bar Contract (single row, breadcrumb + 1 primary action) */}
        <header className="no-print sticky top-0 z-10 h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 -ml-1 text-slate-600 hover:text-slate-900 lg:hidden shrink-0"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-sm">
              <span className="hidden md:inline text-slate-400 truncate max-w-[180px]">
                {config.namaSekolah}
              </span>
              <span className="hidden md:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-[13px] sm:text-sm text-slate-900 truncate whitespace-nowrap">
                {VIEW_TITLES[view]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isAdmin ? (
              config.gasUrl.trim() ? (
                <button
                  onClick={() => handleFetchAppsScript(config.gasUrl.trim())}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{syncing ? 'Sinkron...' : 'Sinkron Sheet'}</span>
                  <span className="sm:hidden">{syncing ? '...' : 'Sinkron'}</span>
                </button>
              ) : (
                <button
                  onClick={() => navigate('connection')}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Hubungkan Sheet</span>
                  <span className="sm:hidden">Sheet</span>
                </button>
              )
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {authBackend === 'gas' && config.gasUrl.trim() && (
                  <button
                    onClick={() => handleFetchAppsScript(config.gasUrl.trim())}
                    disabled={syncing}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">{syncing ? 'Sinkron...' : 'Sinkron'}</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    if (db.students.length === 0) {
                      openAddStudentModal();
                    } else {
                      navigate('semester');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Input Nilai</span>
                  <span className="sm:hidden">Input</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Print-only formal school header */}
        <div className="hidden print-only border-b-2 border-slate-900 pb-4 mb-6">
          <div className="flex items-center gap-4">
            <SchoolLogo logoUrl={config.logoUrl} schoolName={config.namaSekolah} size="lg" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">{config.namaSekolah}</h2>
              <p className="text-sm text-slate-700">
                Rekapitulasi Nilai Semester I–VI · Tahun Ajaran {config.tahunAjaran} · KKM {config.kkm}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Wali Kelas: {config.waliKelas} (NIP {config.nipWaliKelas})
              </p>
            </div>
          </div>
        </div>

        {/* Workspace Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6 print-container">
          {/* Dismissible sync feedback on Rekap / Semester views */}
          {view !== 'connection' && syncSuccess && (
            <div className="no-print bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-900">
              <span>{syncSuccess}</span>
              <button
                onClick={() => setSyncSuccess(null)}
                aria-label="Tutup pemberitahuan"
                className="text-emerald-700 hover:text-emerald-950 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {view !== 'connection' && syncError && (
            <div className="no-print bg-rose-50 border border-rose-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-900">
              <span>{syncError}</span>
              <button
                onClick={() => setSyncError(null)}
                aria-label="Tutup pesan kesalahan"
                className="text-rose-700 hover:text-rose-950 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Preview-only offline banner */}
          {isPreviewMode && (
            <div className="no-print bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
              <div>
                <span className="font-semibold">Mode Pratinjau Offline:</span> Anda dapat melihat
                struktur, menyalin <code className="font-mono">Code.gs</code>, dan menguji input
                nilai lokal. Masuk lewat Google Apps Script (<code className="font-mono">/exec</code>
                ) untuk login Admin/Guru & sinkronisasi Sheet.
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-950 bg-white border border-amber-300 rounded-md hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" />
                Hubungkan & Login
              </button>
            </div>
          )}

          {/* Transparent banner when using sample preview data */}
          {db.sourceMode === 'sample' && (view === 'rekap' || view === 'semester') && (
            <div className="no-print bg-sky-50 border border-sky-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-sky-900">
              <div>
                <span className="font-semibold">Mode Pratinjau Contoh:</span> Data siswa di bawah
                hanya ilustrasi struktur.
              </div>
              {isAdmin && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => navigate('connection')}
                    className="font-medium text-sky-800 underline hover:text-sky-950 whitespace-nowrap"
                  >
                    Hubungkan Data Asli
                  </button>
                  <span className="text-sky-300" aria-hidden="true">·</span>
                  <button
                    onClick={handleClearData}
                    className="font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                  >
                    Kosongkan
                  </button>
                </div>
              )}
            </div>
          )}

          {/* VIEW 1: REKAP KUMULATIF (I-VI) */}
          {view === 'rekap' && (
            <>
              {/* Empty state onboarding strip when not connected */}
              {db.students.length === 0 && (
                <section className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-mono text-sky-700 font-medium">
                      Siap Terhubung ke Google Sheet & Apps Script
                    </p>
                    <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
                      Struktur Rekap Nilai Semester I sampai VI
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Tabel di bawah sudah disiapkan untuk menampung rata-rata Semester I–VI,
                      peringkat, predikat, dan status ketuntasan KKM. Pasang skrip{' '}
                      <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
                        Code.gs
                      </code>{' '}
                      di Google Sheet Anda atau muat data contoh untuk menguji tampilan terlebih
                      dahulu.
                    </p>
                  </div>
                    {isAdmin ? (
                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <button
                          onClick={() => handleDownloadExcel(false)}
                          disabled={downloadingExcel}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          {downloadingExcel ? 'Menyiapkan .xlsx...' : 'Unduh Template Excel (.xlsx)'}
                        </button>
                        <button
                          onClick={() => navigate('script')}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          <Code2 className="w-3.5 h-3.5" />
                          Salin Kode Apps Script
                        </button>
                        <button
                          onClick={() => navigate('connection')}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          Koneksi Google Sheet
                        </button>
                        <button
                          onClick={handleLoadSample}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 transition-colors whitespace-nowrap"
                        >
                          Pratinjau Data Contoh
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <button
                          onClick={openAddStudentModal}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Tambah Siswa & Input Nilai
                        </button>
                        {authBackend === 'gas' && config.gasUrl.trim() && (
                          <button
                            onClick={() => handleFetchAppsScript(config.gasUrl.trim())}
                            disabled={syncing}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                            Muat Data Sheet
                          </button>
                        )}
                        <button
                          onClick={handleLoadSample}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 transition-colors whitespace-nowrap"
                        >
                          Pratinjau Data Contoh
                        </button>
                      </div>
                    )}
                </section>
              )}

              {/* 4-column flat KPI strip */}
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                <div className="p-4 sm:p-5 bg-white">
                  <div className="text-xs text-slate-500">Total Siswa Terdata</div>
                  <div className="text-xl sm:text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
                    {kpiStats.totalStudents > 0 ? kpiStats.totalStudents : '—'}
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-400 mt-1">
                    {classOptions.length > 0 ? `${classOptions.length} rombongan belajar` : 'Menunggu data Sheet'}
                  </div>
                </div>
                <div className="p-4 sm:p-5 bg-white">
                  <div className="text-xs text-slate-500">Rata-rata Kumulatif (I–VI)</div>
                  <div className="text-xl sm:text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
                    {formatScore(kpiStats.avgAll)}
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-400 mt-1">
                    Batas KKM: {config.kkm}
                  </div>
                </div>
                <div className="p-4 sm:p-5 bg-white">
                  <div className="text-xs text-slate-500">Ketuntasan Seluruh Mapel</div>
                  <div className="text-xl sm:text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
                    {kpiStats.passRate !== null ? `${kpiStats.passRate.toFixed(0)}%` : '—'}
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-400 mt-1 font-mono tabular-nums">
                    {kpiStats.withScoresCount > 0
                      ? `${kpiStats.passed} dari ${kpiStats.withScoresCount} siswa tuntas`
                      : 'Belum ada nilai masuk'}
                  </div>
                </div>
                <div className="p-4 sm:p-5 bg-white">
                  <div className="text-xs text-slate-500">Rata-rata Tertinggi</div>
                  <div className="text-xl sm:text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
                    {kpiStats.topStudent ? formatScore(kpiStats.topStudent.cumulativeAverage) : '—'}
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-500 truncate mt-1">
                    {kpiStats.topStudent ? kpiStats.topStudent.student.nama : 'Peringkat #1 belum tersedia'}
                  </div>
                </div>
              </section>

              {/* Trend Chart */}
              <section className="bg-white border border-slate-200 rounded-lg p-4 sm:p-6">
                <TrendChart
                  data={semesterTrend}
                  kkm={config.kkm}
                  onSelectSemester={(sem) => {
                    setActiveSemester(sem);
                    setView('semester');
                  }}
                />
              </section>

              {/* Master Table */}
              <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                {/* Table toolbar */}
                <div className="no-print px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 flex-1">
                    <div className="relative col-span-2 sm:flex-1 sm:max-w-xs min-w-0">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama, NIS, atau NISN..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-600/20"
                      />
                    </div>
                    <select
                      value={classFilter}
                      onChange={(e) => setClassFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
                      aria-label="Filter kelas"
                    >
                      <option value="ALL">Semua Kelas</option>
                      {classOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as 'ALL' | 'Tuntas' | 'Perlu Remedial')
                      }
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
                      aria-label="Filter status ketuntasan"
                    >
                      <option value="ALL">Semua Status</option>
                      <option value="Tuntas">Tuntas</option>
                      <option value="Perlu Remedial">Perlu Remedial</option>
                    </select>
                    <select
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(e.target.value as 'rank' | 'nama' | 'nis' | 'avg_desc' | 'avg_asc')
                      }
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
                      aria-label="Urutkan tabel"
                    >
                      <option value="rank">Urut: Peringkat</option>
                      <option value="nama">Urut: Nama (A–Z)</option>
                      <option value="nis">Urut: NIS</option>
                      <option value="avg_desc">Urut: Nilai Tertinggi</option>
                      <option value="avg_asc">Urut: Nilai Terendah</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        if (db.students.length === 0) {
                          openAddStudentModal();
                        } else {
                          navigate('semester');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Input Nilai
                    </button>
                    <button
                      onClick={() => window.print()}
                      disabled={db.students.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Cetak
                    </button>
                    <button
                      onClick={() => handleDownloadExcel(filteredCumulative.length > 0)}
                      disabled={downloadingExcel}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-40 whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      {downloadingExcel
                        ? 'Menyiapkan...'
                        : filteredCumulative.length > 0
                          ? 'Ekspor Excel'
                          : 'Template Excel'}
                    </button>
                    <button
                      onClick={() => {
                        const csv = exportCumulativeToCsv(filteredCumulative, config.namaSekolah);
                        downloadTextFile('Rekap_Nilai_Semester_I-VI.csv', csv);
                      }}
                      disabled={filteredCumulative.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Ekspor CSV
                    </button>
                  </div>
                </div>

                {/* Data grid */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                        <th className="py-3 px-3 text-center w-14 whitespace-nowrap">Rank</th>
                        <th className="py-3 px-3 whitespace-nowrap">NIS</th>
                        <th className="py-3 px-3 min-w-[200px]">Nama Siswa</th>
                        <th className="py-3 px-3 whitespace-nowrap">Kelas</th>
                        {SEMESTER_NUMBERS.map((sem) => (
                          <th key={sem} className="py-3 px-2.5 text-right whitespace-nowrap">
                            Sem {ROMAN_SEMESTER[sem]}
                          </th>
                        ))}
                        <th className="py-3 px-3 text-center whitespace-nowrap no-print">Tren</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Rata-rata</th>
                        <th className="py-3 px-3 whitespace-nowrap">Predikat</th>
                        <th className="py-3 px-4 whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[13px]">
                      {filteredCumulative.length === 0 ? (
                        <tr>
                          <td colSpan={14} className="py-12 px-6 text-center text-slate-500">
                            {db.students.length === 0 ? (
                              <div className="space-y-1">
                                <div className="font-medium text-slate-700">
                                  Belum ada data nilai untuk ditampilkan
                                </div>
                                <div className="text-xs text-slate-400">
                                  Kolom di atas mencerminkan struktur tab{' '}
                                  <code className="font-mono">Rekap_Akhir</code> di Google Sheet.
                                  Hubungkan URL Apps Script atau klik &ldquo;Pratinjau Data Contoh&rdquo;.
                                </div>
                              </div>
                            ) : (
                              'Tidak ada siswa yang sesuai dengan filter pencarian.'
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredCumulative.map((row) => (
                          <tr
                            key={row.student.nis}
                            onClick={() => setSelectedStudentNis(row.student.nis)}
                            className="hover:bg-slate-50 cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-3 text-center font-mono tabular-nums font-semibold text-slate-700">
                              {row.rank ?? '—'}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                              {row.student.nis}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-slate-900">
                              {row.student.nama}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                              {row.student.kelas}
                            </td>
                            {SEMESTER_NUMBERS.map((sem) => {
                              const val = row.semesterAverages[sem];
                              const below = val !== null && val < config.kkm;
                              return (
                                <td
                                  key={sem}
                                  className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                    below
                                      ? 'text-rose-700 font-semibold'
                                      : val === null
                                        ? 'text-slate-300'
                                        : 'text-slate-700'
                                  }`}
                                >
                                  {formatScore(val)}
                                </td>
                              );
                            })}
                            <td className="py-2.5 px-3 text-center no-print">
                              <div className="inline-flex justify-center">
                                <MiniSparkline
                                  values={SEMESTER_NUMBERS.map((sem) => row.semesterAverages[sem])}
                                />
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                              {formatScore(row.cumulativeAverage)}
                            </td>
                            <td
                              className={`py-2.5 px-3 font-medium whitespace-nowrap text-xs ${row.predicate.textClass}`}
                            >
                              {row.predicate.code} · {row.predicate.label}
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap text-xs font-medium">
                              {row.statusText === 'Tuntas' ? (
                                <span className="text-emerald-700">Tuntas</span>
                              ) : row.statusText === 'Perlu Remedial' ? (
                                <span className="text-rose-700">
                                  Remedial ({row.totalBelowKkm})
                                </span>
                              ) : (
                                <span className="text-slate-400">Belum Ada Nilai</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {/* VIEW 2: DETAIL PER SEMESTER (I-VI) */}
          {view === 'semester' && (
            <>
              {/* Segmented semester selector */}
              <div className="no-print flex flex-wrap items-center justify-between gap-3">
                <div
                  className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
                  role="tablist"
                  aria-label="Pilih Semester"
                >
                  {SEMESTER_NUMBERS.map((sem) => {
                    const active = sem === activeSemester;
                    return (
                      <button
                        key={sem}
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveSemester(sem)}
                        className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Semester {ROMAN_SEMESTER[sem]}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin && (
                    <button
                      onClick={() => navigate('mapel')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                    >
                      <BookMarked className="w-3.5 h-3.5" />
                      Kelola Mapel
                    </button>
                  )}
                  <button
                    onClick={openAddStudentModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Tambah Siswa & Nilai
                  </button>
                  <button
                    onClick={() => {
                      const csv = exportSemesterToCsv(filteredSemesterRows, db.subjects);
                      downloadTextFile(`Nilai_Semester_${ROMAN_SEMESTER[activeSemester]}.csv`, csv);
                    }}
                    disabled={filteredSemesterRows.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Ekspor Sem {ROMAN_SEMESTER[activeSemester]}
                  </button>
                </div>
              </div>

              {/* Semester matrix table */}
              <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Lembar Nilai Semester {ROMAN_SEMESTER[activeSemester]} (Tab{' '}
                      <code className="font-mono text-xs text-sky-800">
                        Semester_{activeSemester}
                      </code>
                      )
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Nilai di bawah KKM ditandai merah. Klik ikon pensil untuk mengubah nilai atau
                      kehadiran.
                    </p>
                  </div>
                  <div className="no-print relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari siswa..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                        <th className="py-2.5 px-3 whitespace-nowrap w-[92px] min-w-[92px] md:sticky md:left-0 md:z-10 bg-slate-50">
                          NIS
                        </th>
                        <th className="py-2.5 px-3 min-w-[160px] sm:min-w-[180px] sm:sticky sm:left-0 md:left-[92px] sm:z-10 bg-slate-50">
                          Nama Siswa
                        </th>
                        {activeSubjects.map((s) => (
                          <th
                            key={s.kode}
                            className="py-2.5 px-2 text-right whitespace-nowrap font-mono"
                            title={`${s.nama} (KKM ${s.kkm})`}
                          >
                            {s.kode}
                          </th>
                        ))}
                        <th className="py-2.5 px-2.5 text-center whitespace-nowrap">S/I/A</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Jumlah</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Rata-rata</th>
                        <th className="py-2.5 px-2.5 text-center whitespace-nowrap">Rank</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap no-print">Ubah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[13px]">
                      {filteredSemesterRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={activeSubjects.length + 7}
                            className="py-12 px-6 text-center text-slate-500 text-xs"
                          >
                            Belum ada data untuk Semester {ROMAN_SEMESTER[activeSemester]}. Klik{' '}
                            <strong>Tambah Siswa</strong>, impor CSV, atau hubungkan Google Apps
                            Script.
                          </td>
                        </tr>
                      ) : (
                        filteredSemesterRows.map((row) => (
                          <tr key={row.student.nis} className="hover:bg-slate-50/80">
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap w-[92px] min-w-[92px] md:sticky md:left-0 bg-white">
                              {row.student.nis}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap sm:sticky sm:left-0 md:left-[92px] bg-white">
                              <button
                                onClick={() => setSelectedStudentNis(row.student.nis)}
                                className="hover:text-sky-700 hover:underline text-left"
                              >
                                {row.student.nama}
                              </button>
                            </td>
                            {activeSubjects.map((subj) => {
                              const val = row.scores[subj.kode];
                              const below = val !== null && val < (subj.kkm || config.kkm);
                              return (
                                <td
                                  key={subj.kode}
                                  className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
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
                            <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                              {row.attendance.sakit}/{row.attendance.izin}/{row.attendance.alfa}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                              {row.total > 0 ? formatScore(row.total, 0) : '—'}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${row.predicate.textClass}`}
                            >
                              {formatScore(row.average)}
                            </td>
                            <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-700">
                              {row.rank ?? '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right no-print whitespace-nowrap">
                              {canEditStudentClass(authUser, row.student.kelas) ? (
                                <button
                                  onClick={() =>
                                    setEditTarget({ nis: row.student.nis, semester: activeSemester })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50 rounded transition-colors"
                                  aria-label={`Input nilai ${row.student.nama}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Input</span>
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-400">Terkunci</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Subject performance breakdown */}
              <section className="bg-white border border-slate-200 rounded-lg p-6">
                <h3 className="text-sm font-semibold text-slate-900 mb-4">
                  Ringkasan Ketuntasan per Mata Pelajaran · Semester{' '}
                  {ROMAN_SEMESTER[activeSemester]}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                  {subjectAverages.map(({ subject, average, tuntasRate }) => {
                    const widthPct = average !== null ? Math.min(100, Math.max(0, average)) : 0;
                    const below = average !== null && average < subject.kkm;
                    return (
                      <div key={subject.kode} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-800 truncate">
                            {subject.kode} · {subject.nama}
                          </span>
                          <span
                            className={`font-mono tabular-nums font-semibold shrink-0 ${
                              below ? 'text-rose-700' : 'text-slate-900'
                            }`}
                          >
                            {formatScore(average, 1)}
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              average === null
                                ? 'bg-slate-200'
                                : below
                                  ? 'bg-rose-600'
                                  : 'bg-sky-700'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums flex justify-between">
                          <span>KKM {subject.kkm}</span>
                          <span>
                            {tuntasRate !== null ? `${tuntasRate.toFixed(0)}% tuntas` : 'Belum ada data'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {/* VIEW 2B: KELOLA MATA PELAJARAN (Admin Only) */}
          {view === 'mapel' && isAdmin && (
            <SubjectManager
              subjects={db.subjects}
              defaultKkm={config.kkm}
              scoreCountsByKode={scoreCountsByKode}
              onAdd={handleAddSubject}
              onUpdate={handleUpdateSubject}
              onDelete={handleDeleteSubject}
            />
          )}

          {/* VIEW 3: STRUKTUR GOOGLE SHEET (Admin Only) */}
          {view === 'schema' && isAdmin && (
            <SheetSchemaView
              config={config}
              subjects={db.subjects}
              downloadingExcel={downloadingExcel}
              onDownloadExcel={() => handleDownloadExcel(false)}
              onUpdateConfig={setConfig}
              onManageSubjects={() => navigate('mapel')}
            />
          )}

          {/* VIEW 4: KODE APPS SCRIPT (Admin Only) */}
          {view === 'script' && isAdmin && (
            <AppsScriptView
              config={config}
              subjects={db.subjects}
              onGoToConnection={() => navigate('connection')}
            />
          )}

          {/* VIEW 5: KONEKSI DATA (Admin Only) */}
          {view === 'connection' && isAdmin && (
            <ConnectionView
              config={config}
              db={db}
              syncing={syncing}
              syncError={syncError}
              syncSuccess={syncSuccess}
              onUpdateConfig={setConfig}
              onFetchAppsScript={handleFetchAppsScript}
              onFetchSheetCsv={handleFetchSheetCsv}
              onImportLocalCsv={handleImportLocalCsv}
              onLoadSample={handleLoadSample}
              onClearData={handleClearData}
            />
          )}

          {/* VIEW 6: KELOLA PENGGUNA ADMIN & GURU (Admin Only) */}
          {view === 'users' && isAdmin && !isPreviewMode && (
            <UsersView
              authToken={authToken}
              authBackend={authBackend === 'gas' ? 'gas' : 'server'}
              gasAuthUrl={gasAuthUrl || config.gasUrl}
              currentUser={authUser}
              classOptions={classOptions}
              subjectCodes={activeSubjects.map((s) => s.kode)}
              onUnauthorized={handleUnauthorized}
            />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-4 text-center">
          <p className="text-xs font-medium text-slate-500">@Riadi, S.Pd, CHT, CT, CP</p>
        </footer>
      </div>

      {/* Mobile bottom navigation bar */}
      <nav
        aria-label="Navigasi seluler"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          <button
            type="button"
            onClick={() => navigate('rekap')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              view === 'rekap' ? 'text-sky-700' : 'text-slate-500'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Rekap</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('semester')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              view === 'semester' ? 'text-sky-700' : 'text-slate-500'
            }`}
          >
            <Table2 className="w-4 h-4" />
            <span>Semester</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (db.students.length === 0) {
                openAddStudentModal();
              } else {
                navigate('semester');
              }
            }}
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500 hover:text-slate-900"
          >
            <Edit3 className="w-4 h-4" />
            <span>Input</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              view !== 'rekap' && view !== 'semester' ? 'text-sky-700' : 'text-slate-500'
            }`}
          >
            <Menu className="w-4 h-4" />
            <span>Menu</span>
          </button>
        </div>
      </nav>

      {/* Student Transcript Slide-Over Drawer */}
      <StudentDrawer
        summary={selectedSummary}
        db={db}
        config={config}
        onClose={() => setSelectedStudentNis(null)}
        onEditSemester={(nis, semester) => {
          setEditTarget({ nis, semester });
        }}
      />

      {/* Grade Editor Modal */}
      <GradeEditModal
        isOpen={Boolean(editTarget)}
        student={editStudentObj}
        semester={editTarget?.semester ?? activeSemester}
        subjects={db.subjects}
        existingEntry={
          editTarget ? db.semesters[editTarget.semester]?.[editTarget.nis] : undefined
        }
        config={config}
        currentUser={authUser}
        canSyncToGas={canSyncWriteBack}
        onClose={() => setEditTarget(null)}
        onSaveLocal={handleSaveGrade}
      />

      {/* Add Student Modal */}
      {showAddStudent && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 no-print">
          <div
            className="absolute inset-0 bg-slate-900/40"
            onClick={() => setShowAddStudent(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Tambah Siswa Baru</h3>
              <button
                onClick={() => setShowAddStudent(false)}
                className="p-1 text-slate-500 hover:text-slate-900"
                aria-label="Tutup modal tambah siswa"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {addStudentError && <p className="text-rose-700">{addStudentError}</p>}
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-slate-700">NIS *</span>
                  <input
                    type="text"
                    value={newStudentNis}
                    onChange={(e) => setNewStudentNis(e.target.value)}
                    placeholder="2024013"
                    className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700">NISN</span>
                  <input
                    type="text"
                    value={newStudentNisn}
                    onChange={(e) => setNewStudentNisn(e.target.value)}
                    placeholder="0081120313"
                    className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md"
                  />
                </label>
              </div>
              <label className="block">
                <span className="font-medium text-slate-700">Nama Lengkap *</span>
                <input
                  type="text"
                  value={newStudentNama}
                  onChange={(e) => setNewStudentNama(e.target.value)}
                  placeholder="Nama siswa"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-slate-700">Kelas</span>
                  <input
                    type="text"
                    disabled={Boolean(assignedGuruClass)}
                    value={assignedGuruClass || newStudentKelas}
                    onChange={(e) => setNewStudentKelas(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md disabled:bg-slate-100 disabled:text-slate-600"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700">Jenis Kelamin</span>
                  <select
                    value={newStudentJk}
                    onChange={(e) => setNewStudentJk(e.target.value as 'L' | 'P')}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
                  >
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                onClick={() => setShowAddStudent(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                onClick={handleAddStudent}
                className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
              >
                Simpan & Input Nilai
              </button>
            </div>
          </div>
        </div>
      )}
      <ChangePasswordModal
        isOpen={showChangePassword}
        user={authUser}
        authToken={authToken}
        authBackend={authBackend}
        gasAuthUrl={gasAuthUrl}
        onClose={() => setShowChangePassword(false)}
      />
    </div>
  );
}
