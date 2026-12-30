import {
  AttendanceRecord,
  DEFAULT_SUBJECTS,
  GradeDatabase,
  PredicateInfo,
  ROMAN_SEMESTER,
  SEMESTER_NUMBERS,
  SemesterEntry,
  SemesterMap,
  SemesterNumber,
  Student,
  StudentCumulativeSummary,
  StudentSemesterRow,
  Subject,
  createEmptySemesterMap,
} from '../types/grades';

export function getPredicate(score: number | null, kkm: number): PredicateInfo {
  if (score === null || Number.isNaN(score)) {
    return {
      code: '-',
      label: 'Belum Ada',
      textClass: 'text-slate-400',
      bgClass: 'bg-slate-100',
    };
  }
  if (score >= 88) {
    return {
      code: 'A',
      label: 'Sangat Baik',
      textClass: 'text-emerald-700',
      bgClass: 'bg-emerald-50',
    };
  }
  if (score >= 78) {
    return {
      code: 'B',
      label: 'Baik',
      textClass: 'text-sky-700',
      bgClass: 'bg-sky-50',
    };
  }
  if (score >= kkm) {
    return {
      code: 'C',
      label: 'Cukup',
      textClass: 'text-amber-700',
      bgClass: 'bg-amber-50',
    };
  }
  return {
    code: 'D',
    label: 'Remedial',
    textClass: 'text-rose-700',
    bgClass: 'bg-rose-50',
  };
}

export function formatScore(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return val.toFixed(digits);
}

export function parseNumericScore(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    if (Number.isNaN(raw)) return null;
    return Math.min(100, Math.max(0, Math.round(raw * 100) / 100));
  }
  const normalized = String(raw).trim().replace(',', '.');
  if (!normalized) return null;
  const num = Number(normalized);
  if (Number.isNaN(num)) return null;
  return Math.min(100, Math.max(0, Math.round(num * 100) / 100));
}

export function computeSemesterRows(
  db: GradeDatabase,
  semester: SemesterNumber,
  globalKkm: number
): StudentSemesterRow[] {
  const activeSubjects = db.subjects.filter((s) => s.aktif);
  const semEntries = db.semesters[semester] ?? {};

  const rows: StudentSemesterRow[] = db.students.map((student) => {
    const entry = semEntries[student.nis];
    const scores: Record<string, number | null> = {};
    let sum = 0;
    let count = 0;
    let belowKkmCount = 0;

    for (const subj of activeSubjects) {
      const score = parseNumericScore(entry?.scores?.[subj.kode]);
      scores[subj.kode] = score;
      if (score !== null) {
        sum += score;
        count += 1;
        const threshold = subj.kkm || globalKkm;
        if (score < threshold) {
          belowKkmCount += 1;
        }
      }
    }

    const average = count > 0 ? sum / count : null;
    const predicate = getPredicate(average, globalKkm);
    const statusText =
      count === 0
        ? 'Belum Ada Nilai'
        : belowKkmCount > 0 || (average !== null && average < globalKkm)
          ? 'Perlu Remedial'
          : 'Tuntas';

    return {
      student,
      scores,
      attendance: entry?.attendance ?? { sakit: 0, izin: 0, alfa: 0 },
      catatan: entry?.catatan ?? '',
      total: Math.round(sum * 100) / 100,
      average,
      belowKkmCount,
      rank: null,
      predicate,
      statusText,
    };
  });

  // Assign dense/competition ranking by average descending
  const ranked = [...rows]
    .filter((r) => r.average !== null)
    .sort((a, b) => (b.average ?? 0) - (a.average ?? 0));

  let currentRank = 0;
  let prevAvg: number | null = null;
  ranked.forEach((item, idx) => {
    const rounded = Math.round((item.average ?? 0) * 1000) / 1000;
    if (prevAvg === null || rounded !== prevAvg) {
      currentRank = idx + 1;
      prevAvg = rounded;
    }
    const target = rows.find((r) => r.student.nis === item.student.nis);
    if (target) target.rank = currentRank;
  });

  return rows;
}

export function computeCumulativeSummaries(
  db: GradeDatabase,
  globalKkm: number
): StudentCumulativeSummary[] {
  const activeSubjects = db.subjects.filter((s) => s.aktif);

  const summaries: StudentCumulativeSummary[] = db.students.map((student) => {
    const semesterAverages: Record<SemesterNumber, number | null> = {
      1: null,
      2: null,
      3: null,
      4: null,
      5: null,
      6: null,
    };
    let totalScoreSum = 0;
    let totalBelowKkm = 0;
    let semSum = 0;
    let completedSemesters = 0;

    for (const sem of SEMESTER_NUMBERS) {
      const entry = db.semesters[sem]?.[student.nis];
      if (!entry) continue;
      let sSum = 0;
      let sCount = 0;
      for (const subj of activeSubjects) {
        const val = parseNumericScore(entry.scores?.[subj.kode]);
        if (val !== null) {
          sSum += val;
          sCount += 1;
          totalScoreSum += val;
          if (val < (subj.kkm || globalKkm)) {
            totalBelowKkm += 1;
          }
        }
      }
      if (sCount > 0) {
        const avg = sSum / sCount;
        semesterAverages[sem] = avg;
        semSum += avg;
        completedSemesters += 1;
      }
    }

    const cumulativeAverage = completedSemesters > 0 ? semSum / completedSemesters : null;
    const predicate = getPredicate(cumulativeAverage, globalKkm);
    const statusText =
      completedSemesters === 0
        ? 'Belum Ada Nilai'
        : totalBelowKkm > 0 || (cumulativeAverage !== null && cumulativeAverage < globalKkm)
          ? 'Perlu Remedial'
          : 'Tuntas';

    return {
      student,
      semesterAverages,
      completedSemesters,
      cumulativeAverage,
      totalScoreSum: Math.round(totalScoreSum * 100) / 100,
      totalBelowKkm,
      rank: null,
      predicate,
      statusText,
    };
  });

  const ranked = [...summaries]
    .filter((s) => s.cumulativeAverage !== null)
    .sort((a, b) => (b.cumulativeAverage ?? 0) - (a.cumulativeAverage ?? 0));

  let currentRank = 0;
  let prevAvg: number | null = null;
  ranked.forEach((item, idx) => {
    const rounded = Math.round((item.cumulativeAverage ?? 0) * 1000) / 1000;
    if (prevAvg === null || rounded !== prevAvg) {
      currentRank = idx + 1;
      prevAvg = rounded;
    }
    const target = summaries.find((s) => s.student.nis === item.student.nis);
    if (target) target.rank = currentRank;
  });

  return summaries;
}

export function computeSemesterTrend(
  db: GradeDatabase,
  globalKkm: number
): { semester: SemesterNumber; roman: string; average: number | null; studentCount: number }[] {
  return SEMESTER_NUMBERS.map((sem) => {
    const rows = computeSemesterRows(db, sem, globalKkm);
    const valid = rows.filter((r) => r.average !== null);
    const avg =
      valid.length > 0
        ? valid.reduce((acc, r) => acc + (r.average ?? 0), 0) / valid.length
        : null;
    return {
      semester: sem,
      roman: ROMAN_SEMESTER[sem],
      average: avg,
      studentCount: valid.length,
    };
  });
}

export function computeSubjectAverages(
  rows: StudentSemesterRow[],
  subjects: Subject[]
): { subject: Subject; average: number | null; tuntasRate: number | null }[] {
  return subjects
    .filter((s) => s.aktif)
    .map((subject) => {
      const vals = rows
        .map((r) => r.scores[subject.kode])
        .filter((v): v is number => v !== null && v !== undefined);
      if (vals.length === 0) {
        return { subject, average: null, tuntasRate: null };
      }
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      const passed = vals.filter((v) => v >= subject.kkm).length;
      return {
        subject,
        average: avg,
        tuntasRate: (passed / vals.length) * 100,
      };
    });
}

// RFC 4180 compliant CSV parser (handles quoted fields & semicolons/commas)
export function parseCsvText(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] ?? '';
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/csv;charset=utf-8;') {
  const blob = new Blob([mimeType.startsWith('text/csv') ? `\uFEFF${content}` : content], {
    type: mimeType,
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Normalizes JSON payload returned by our Google Apps Script Code.gs (?action=all)
export function normalizeAppsScriptPayload(
  payload: unknown,
  fallbackSubjects: Subject[],
  fallbackKkm: number
): GradeDatabase {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Format JSON dari Apps Script tidak dikenali.');
  }

  const obj = payload as Record<string, unknown>;
  const root = (obj.data && typeof obj.data === 'object' ? obj.data : obj) as Record<string, unknown>;

  // Parse subjects
  let subjects: Subject[] = fallbackSubjects.length > 0 ? [...fallbackSubjects] : [...DEFAULT_SUBJECTS];
  if (Array.isArray(root.mapel) && root.mapel.length > 0) {
    subjects = root.mapel
      .map((item) => {
        const m = item as Record<string, unknown>;
        const kode = String(m.kode ?? m.Kode ?? m.Kode_Mapel ?? '').trim().toUpperCase();
        const nama = String(m.nama ?? m.Nama ?? m.Nama_Mapel ?? kode).trim();
        if (!kode) return null;
        const kelompokRaw = String(m.kelompok ?? m.Kelompok ?? 'Umum').trim();
        const kelompok: Subject['kelompok'] =
          kelompokRaw === 'Peminatan' || kelompokRaw === 'Kejuruan' || kelompokRaw === 'Muatan Lokal'
            ? kelompokRaw
            : 'Umum';
        const kkm = parseNumericScore(m.kkm ?? m.KKM) ?? fallbackKkm;
        const aktifRaw = m.aktif ?? m.Aktif ?? true;
        const aktif =
          aktifRaw === false || String(aktifRaw).toLowerCase() === 'tidak' || String(aktifRaw).toLowerCase() === 'false'
            ? false
            : true;
        return { kode, nama, kelompok, kkm, aktif };
      })
      .filter((s): s is Subject => s !== null);
  }

  // Parse students
  const studentMap = new Map<string, Student>();
  if (Array.isArray(root.siswa)) {
    for (const item of root.siswa) {
      const s = item as Record<string, unknown>;
      const nis = String(s.nis ?? s.NIS ?? '').trim();
      if (!nis) continue;
      const jkRaw = String(s.jenisKelamin ?? s.jk ?? s.JK ?? 'L').trim().toUpperCase();
      const statusRaw = String(s.status ?? s.statusAktif ?? s.Status ?? 'Aktif').trim();
      studentMap.set(nis, {
        nis,
        nisn: String(s.nisn ?? s.NISN ?? '').trim(),
        nama: String(s.nama ?? s.Nama ?? s.Nama_Siswa ?? nis).trim(),
        jenisKelamin: jkRaw.startsWith('P') ? 'P' : 'L',
        kelas: String(s.kelas ?? s.Kelas ?? '-').trim(),
        statusAktif: statusRaw === 'Lulus' || statusRaw === 'Pindah' ? statusRaw : 'Aktif',
      });
    }
  }

  const semesters: SemesterMap = createEmptySemesterMap();
  const semSource =
    (root.semesters && typeof root.semesters === 'object' ? root.semesters : root) as Record<string, unknown>;

  for (const semNum of SEMESTER_NUMBERS) {
    const rawList =
      semSource[String(semNum)] ??
      semSource[`semester_${semNum}`] ??
      semSource[`Semester_${semNum}`] ??
      semSource[`sem${semNum}`];

    if (!Array.isArray(rawList)) continue;

    for (const row of rawList) {
      const r = row as Record<string, unknown>;
      const nis = String(r.nis ?? r.NIS ?? '').trim();
      if (!nis) continue;

      if (!studentMap.has(nis)) {
        studentMap.set(nis, {
          nis,
          nisn: String(r.nisn ?? r.NISN ?? '').trim(),
          nama: String(r.nama ?? r.Nama ?? r.Nama_Siswa ?? nis).trim(),
          jenisKelamin: 'L',
          kelas: String(r.kelas ?? r.Kelas ?? '-').trim(),
          statusAktif: 'Aktif',
        });
      }

      const scoresObj = (r.scores ?? r.nilai ?? r) as Record<string, unknown>;
      const scores: Record<string, number | null> = {};
      for (const subj of subjects) {
        if (subj.kode in scoresObj) {
          scores[subj.kode] = parseNumericScore(scoresObj[subj.kode]);
        }
      }

      const attSource = (r.attendance ?? r) as Record<string, unknown>;
      const attendance: AttendanceRecord = {
        sakit: Number(attSource.sakit ?? attSource.Sakit ?? attSource.S ?? 0) || 0,
        izin: Number(attSource.izin ?? attSource.Izin ?? attSource.I ?? 0) || 0,
        alfa: Number(attSource.alfa ?? attSource.Alfa ?? attSource.A ?? 0) || 0,
      };

      const entry: SemesterEntry = {
        nis,
        scores,
        attendance,
        catatan: String(r.catatan ?? r.Catatan ?? '').trim(),
      };
      semesters[semNum][nis] = entry;
    }
  }

  return {
    subjects,
    students: Array.from(studentMap.values()),
    semesters,
    lastSyncedAt: new Date().toISOString(),
    sourceMode: 'apps_script',
    sourceLabel: 'Google Apps Script (Live)',
  };
}

// Parse a published Google Sheet CSV for a single semester OR a cumulative Rekap CSV
export function parseCsvIntoDatabase(
  csvText: string,
  target: 'rekap' | SemesterNumber,
  existingDb: GradeDatabase,
  defaultKkm: number
): GradeDatabase {
  const matrix = parseCsvText(csvText);
  if (matrix.length < 2) {
    throw new Error('File CSV kosong atau tidak memiliki baris data.');
  }

  const headers = matrix[0].map((h) => h.trim());
  const lowerHeaders = headers.map((h) => h.toLowerCase());

  const findCol = (candidates: string[]) =>
    lowerHeaders.findIndex((h) => candidates.includes(h));

  const nisIdx = findCol(['nis', 'no induk', 'no_induk']);
  const nisnIdx = findCol(['nisn']);
  const namaIdx = findCol(['nama', 'nama siswa', 'nama_siswa']);
  const kelasIdx = findCol(['kelas', 'rombel']);
  const jkIdx = findCol(['jk', 'l/p', 'jenis kelamin', 'jenis_kelamin']);

  if (nisIdx === -1 && namaIdx === -1) {
    throw new Error('Header CSV harus memuat minimal kolom "NIS" atau "Nama_Siswa".');
  }

  const studentMap = new Map<string, Student>();
  for (const s of existingDb.students) {
    studentMap.set(s.nis, { ...s });
  }

  const semesters: SemesterMap = {
    1: { ...existingDb.semesters[1] },
    2: { ...existingDb.semesters[2] },
    3: { ...existingDb.semesters[3] },
    4: { ...existingDb.semesters[4] },
    5: { ...existingDb.semesters[5] },
    6: { ...existingDb.semesters[6] },
  };

  let subjects = [...existingDb.subjects];

  if (target === 'rekap') {
    // Support wide CSV containing Sem_1..Sem_6 or I..VI averages
    const semIndices: Partial<Record<SemesterNumber, number>> = {
      1: findCol(['sem_1', 'sem 1', 'semester 1', 'semester i', 'sem_i']),
      2: findCol(['sem_2', 'sem 2', 'semester 2', 'semester ii', 'sem_ii']),
      3: findCol(['sem_3', 'sem 3', 'semester 3', 'semester iii', 'sem_iii']),
      4: findCol(['sem_4', 'sem 4', 'semester 4', 'semester iv', 'sem_iv']),
      5: findCol(['sem_5', 'sem 5', 'semester 5', 'semester v', 'sem_v']),
      6: findCol(['sem_6', 'sem 6', 'semester 6', 'semester vi', 'sem_vi']),
    };

    const avgOnlySubject: Subject = {
      kode: 'RATA',
      nama: 'Rata-rata Semester',
      kelompok: 'Umum',
      kkm: defaultKkm,
      aktif: true,
    };

    if (!subjects.some((s) => s.kode === 'RATA') && Object.values(semIndices).some((i) => i !== undefined && i >= 0)) {
      subjects = [avgOnlySubject];
    }

    for (let r = 1; r < matrix.length; r += 1) {
      const row = matrix[r];
      const nama = namaIdx >= 0 ? row[namaIdx] : '';
      const nis = (nisIdx >= 0 ? row[nisIdx] : '') || `S-${String(r).padStart(3, '0')}`;
      if (!nis && !nama) continue;

      studentMap.set(nis, {
        nis,
        nisn: nisnIdx >= 0 ? row[nisnIdx] || '' : studentMap.get(nis)?.nisn ?? '',
        nama: nama || studentMap.get(nis)?.nama || nis,
        jenisKelamin:
          jkIdx >= 0 && (row[jkIdx] || '').toUpperCase().startsWith('P')
            ? 'P'
            : studentMap.get(nis)?.jenisKelamin ?? 'L',
        kelas: kelasIdx >= 0 ? row[kelasIdx] || '-' : studentMap.get(nis)?.kelas ?? '-',
        statusAktif: 'Aktif',
      });

      for (const sem of SEMESTER_NUMBERS) {
        const idx = semIndices[sem];
        if (idx !== undefined && idx >= 0) {
          const val = parseNumericScore(row[idx]);
          if (val !== null) {
            semesters[sem][nis] = {
              nis,
              scores: { RATA: val },
              attendance: semesters[sem][nis]?.attendance ?? { sakit: 0, izin: 0, alfa: 0 },
              catatan: semesters[sem][nis]?.catatan ?? '',
            };
          }
        }
      }
    }
  } else {
    const reserved = new Set([
      'nis',
      'nisn',
      'no',
      'no induk',
      'no_induk',
      'nama',
      'nama siswa',
      'nama_siswa',
      'kelas',
      'rombel',
      'jk',
      'l/p',
      'jenis kelamin',
      'jenis_kelamin',
      'sakit',
      'izin',
      'alfa',
      's',
      'i',
      'a',
      'jumlah',
      'total',
      'rata_rata',
      'rata-rata',
      'predikat',
      'peringkat',
      'rank',
      'keterangan',
      'status',
      'catatan',
    ]);

    const subjCols: { idx: number; kode: string }[] = [];
    headers.forEach((h, idx) => {
      if (!reserved.has(h.toLowerCase()) && h.trim() !== '') {
        const kode = h.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
        if (kode) {
          subjCols.push({ idx, kode });
          if (!subjects.some((s) => s.kode === kode)) {
            subjects.push({
              kode,
              nama: h.trim(),
              kelompok: 'Umum',
              kkm: defaultKkm,
              aktif: true,
            });
          }
        }
      }
    });

    const sakitIdx = findCol(['sakit', 's']);
    const izinIdx = findCol(['izin', 'i']);
    const alfaIdx = findCol(['alfa', 'a']);
    const catatanIdx = findCol(['catatan', 'keterangan']);

    for (let r = 1; r < matrix.length; r += 1) {
      const row = matrix[r];
      const nama = namaIdx >= 0 ? row[namaIdx] : '';
      const nis = (nisIdx >= 0 ? row[nisIdx] : '') || `S-${String(r).padStart(3, '0')}`;
      if (!nis && !nama) continue;

      studentMap.set(nis, {
        nis,
        nisn: nisnIdx >= 0 ? row[nisnIdx] || '' : studentMap.get(nis)?.nisn ?? '',
        nama: nama || studentMap.get(nis)?.nama || nis,
        jenisKelamin:
          jkIdx >= 0 && (row[jkIdx] || '').toUpperCase().startsWith('P')
            ? 'P'
            : studentMap.get(nis)?.jenisKelamin ?? 'L',
        kelas: kelasIdx >= 0 ? row[kelasIdx] || '-' : studentMap.get(nis)?.kelas ?? '-',
        statusAktif: 'Aktif',
      });

      const scores: Record<string, number | null> = {};
      for (const sc of subjCols) {
        scores[sc.kode] = parseNumericScore(row[sc.idx]);
      }

      semesters[target][nis] = {
        nis,
        scores,
        attendance: {
          sakit: sakitIdx >= 0 ? Number(row[sakitIdx]) || 0 : 0,
          izin: izinIdx >= 0 ? Number(row[izinIdx]) || 0 : 0,
          alfa: alfaIdx >= 0 ? Number(row[alfaIdx]) || 0 : 0,
        },
        catatan: catatanIdx >= 0 ? row[catatanIdx] || '' : '',
      };
    }
  }

  return {
    subjects,
    students: Array.from(studentMap.values()),
    semesters,
    lastSyncedAt: new Date().toISOString(),
    sourceMode: 'sheet_csv',
    sourceLabel: target === 'rekap' ? 'Google Sheet CSV (Rekap)' : `Google Sheet CSV (Sem ${ROMAN_SEMESTER[target]})`,
  };
}

export function exportCumulativeToCsv(
  summaries: StudentCumulativeSummary[],
  schoolName: string
): string {
  const headers = [
    'Peringkat',
    'NIS',
    'NISN',
    'Nama_Siswa',
    'Kelas',
    'Sem_I',
    'Sem_II',
    'Sem_III',
    'Sem_IV',
    'Sem_V',
    'Sem_VI',
    'Rata_Rata_Akhir',
    'Total_Nilai',
    'Predikat',
    'Status',
    'Sekolah',
  ];

  const rows = summaries.map((s) => [
    s.rank ?? '',
    s.student.nis,
    s.student.nisn,
    s.student.nama,
    s.student.kelas,
    s.semesterAverages[1] !== null ? s.semesterAverages[1].toFixed(2) : '',
    s.semesterAverages[2] !== null ? s.semesterAverages[2].toFixed(2) : '',
    s.semesterAverages[3] !== null ? s.semesterAverages[3].toFixed(2) : '',
    s.semesterAverages[4] !== null ? s.semesterAverages[4].toFixed(2) : '',
    s.semesterAverages[5] !== null ? s.semesterAverages[5].toFixed(2) : '',
    s.semesterAverages[6] !== null ? s.semesterAverages[6].toFixed(2) : '',
    s.cumulativeAverage !== null ? s.cumulativeAverage.toFixed(2) : '',
    s.totalScoreSum > 0 ? s.totalScoreSum.toFixed(2) : '',
    s.predicate.code,
    s.statusText,
    schoolName,
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function exportSemesterToCsv(
  rows: StudentSemesterRow[],
  subjects: Subject[]
): string {
  const active = subjects.filter((s) => s.aktif);
  const headers = [
    'NIS',
    'NISN',
    'Nama_Siswa',
    'Kelas',
    ...active.map((s) => s.kode),
    'Sakit',
    'Izin',
    'Alfa',
    'Jumlah',
    'Rata_Rata',
    'Peringkat',
    'Predikat',
    'Status',
    'Catatan',
  ];

  const body = rows.map((r) => [
    r.student.nis,
    r.student.nisn,
    r.student.nama,
    r.student.kelas,
    ...active.map((s) => (r.scores[s.kode] !== null && r.scores[s.kode] !== undefined ? r.scores[s.kode] : '')),
    r.attendance.sakit,
    r.attendance.izin,
    r.attendance.alfa,
    r.total > 0 ? r.total.toFixed(2) : '',
    r.average !== null ? r.average.toFixed(2) : '',
    r.rank ?? '',
    r.predicate.code,
    r.statusText,
    r.catatan,
  ]);

  return [headers, ...body].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}
