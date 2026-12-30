import ExcelJS from 'exceljs';

export interface ExcelSubjectInput {
  kode: string;
  nama: string;
  kelompok: string;
  kkm: number;
  aktif: boolean;
}

export interface ExcelStudentInput {
  nis: string;
  nisn: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  kelas: string;
  statusAktif: string;
}

export interface ExcelSemesterEntryInput {
  nis: string;
  scores: Record<string, number | null>;
  attendance: {
    sakit: number;
    izin: number;
    alfa: number;
  };
  catatan?: string;
}

export interface ExcelTemplateRequest {
  config: {
    namaSekolah: string;
    tahunAjaran: string;
    kelasDefault: string;
    waliKelas: string;
    nipWaliKelas: string;
    kkm: number;
  };
  subjects: ExcelSubjectInput[];
  students?: ExcelStudentInput[];
  semesters?: Record<string, Record<string, ExcelSemesterEntryInput>>;
  includeData?: boolean;
}

const NAVY_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0F172A' },
};

const SLATE_SUB_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF1F5F9' },
};

const WHITE_HEADER_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 11,
  bold: true,
  color: { argb: 'FFFFFFFF' },
};

const BODY_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  color: { argb: 'FF0F172A' },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
};

const HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF0F172A' } },
  left: { style: 'thin', color: { argb: 'FF334155' } },
  bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
  right: { style: 'thin', color: { argb: 'FF334155' } },
};

function colLetter(colNumber: number): string {
  let n = colNumber;
  let str = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    str = String.fromCharCode(65 + rem) + str;
    n = Math.floor((n - rem - 1) / 26);
  }
  return str;
}

function styleHeaderRow(row: ExcelJS.Row, colCount: number) {
  row.height = 26;
  for (let c = 1; c <= colCount; c += 1) {
    const cell = row.getCell(c);
    cell.fill = NAVY_FILL;
    cell.font = WHITE_HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = HEADER_BORDER;
  }
}

export async function generateExcelWorkbookBuffer(
  req: ExcelTemplateRequest
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = req.config.namaSekolah || 'Rekap Nilai Semester I-VI';
  workbook.created = new Date();
  workbook.modified = new Date();

  const kkm = Number.isFinite(req.config.kkm) ? req.config.kkm : 75;
  const activeSubjects = req.subjects.filter((s) => s.aktif && s.kode.trim() !== '');
  const subjectsToUse: ExcelSubjectInput[] =
    activeSubjects.length > 0
      ? activeSubjects
      : [{ kode: 'MTK', nama: 'Matematika', kelompok: 'Umum', kkm, aktif: true }];

  const students = req.includeData && Array.isArray(req.students) ? req.students : [];
  const totalDataRows = Math.max(40, students.length + 10);
  const lastRow = 1 + totalDataRows;

  // =========================================================================
  // 0. PANDUAN (Guide Tab)
  // =========================================================================
  const shGuide = workbook.addWorksheet('Panduan', {
    views: [{ showGridLines: true }],
    properties: { tabColor: { argb: 'FF0369A1' } },
  });
  shGuide.columns = [
    { width: 22 },
    { width: 62 },
  ];

  shGuide.mergeCells('A1:B1');
  const titleCell = shGuide.getCell('A1');
  titleCell.value = `TEMPLATE EXCEL — REKAP NILAI SEMESTER I–VI (${req.config.namaSekolah})`;
  titleCell.fill = NAVY_FILL;
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  shGuide.getRow(1).height = 34;

  const guideRows: [string, string][] = [
    ['Tahun Ajaran', req.config.tahunAjaran],
    ['Kelas Default', req.config.kelasDefault],
    ['Wali Kelas', `${req.config.waliKelas} (NIP: ${req.config.nipWaliKelas})`],
    ['KKM Global', String(kkm)],
    ['', ''],
    ['Daftar Tab Workbook', 'Fungsi & Cara Pengisian'],
    ['Pengaturan', 'Identitas sekolah, tahun ajaran, wali kelas, dan batas KKM global.'],
    ['Siswa', 'Isi master data seluruh siswa. Kolom NIS menjadi kunci unik penghubung antar tab.'],
    ['Mapel', 'Daftar kode mata pelajaran, nama lengkap, kelompok, dan KKM tiap mapel.'],
    ['Semester_1 s.d. Semester_6', 'Input nilai angka (0–100) serta ketidakhadiran (Sakit/Izin/Alfa). Nama, Kelas, Jumlah, Rata-rata, Peringkat, dan Predikat terhitung OTOMATIS dengan rumus.'],
    ['Rekap_Akhir', 'Ringkasan nilai kumulatif lintas Semester I–VI, Rata-rata Akhir, Peringkat, Predikat, dan Status Ketuntasan. Jangan ubah sel berumus!'],
    ['', ''],
    ['Cara Pakai di Google Sheet', '1. Unggah file .xlsx ini ke Google Drive.'],
    ['', '2. Buka file > pilih File > Simpan sebagai Google Spreadsheet.'],
    ['', '3. Buka Ekstensi > Apps Script, tempel Code.gs dari aplikasi web, lalu Deploy sebagai Aplikasi Web (akses: Siapa saja).'],
    ['', '4. Salin URL /exec ke menu Koneksi Data pada aplikasi Rekap Nilai.'],
    ['', ''],
    ['Catatan Penting', 'Sel bernilai di bawah KKM pada tab Semester_1 s.d. Semester_6 otomatis ditandai warna merah lembut.'],
  ];

  guideRows.forEach((pair, idx) => {
    const r = shGuide.addRow(pair);
    const rowNum = idx + 2;
    r.height = 22;
    if (pair[0] === 'Daftar Tab Workbook') {
      r.getCell(1).fill = SLATE_SUB_FILL;
      r.getCell(2).fill = SLATE_SUB_FILL;
      r.getCell(1).font = { name: 'Calibri', size: 10, bold: true };
      r.getCell(2).font = { name: 'Calibri', size: 10, bold: true };
    } else if (pair[0] !== '') {
      r.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      r.getCell(2).font = BODY_FONT;
    } else {
      r.getCell(2).font = BODY_FONT;
    }
    if (pair[0] !== '' || pair[1] !== '') {
      r.getCell(1).border = THIN_BORDER;
      r.getCell(2).border = THIN_BORDER;
      r.getCell(1).alignment = { vertical: 'middle', wrapText: true };
      r.getCell(2).alignment = { vertical: 'middle', wrapText: true };
    }
    if (rowNum === 11) {
      r.height = 36;
    }
  });

  // =========================================================================
  // 1. PENGATURAN
  // =========================================================================
  const shCfg = workbook.addWorksheet('Pengaturan', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  shCfg.columns = [
    { header: 'Key', key: 'key', width: 22 },
    { header: 'Value', key: 'value', width: 34 },
    { header: 'Keterangan', key: 'desc', width: 42 },
  ];
  styleHeaderRow(shCfg.getRow(1), 3);

  const cfgEntries = [
    { key: 'NAMA_SEKOLAH', value: req.config.namaSekolah, desc: 'Nama resmi satuan pendidikan' },
    { key: 'TAHUN_AJARAN', value: req.config.tahunAjaran, desc: 'Tahun ajaran aktif' },
    { key: 'KELAS_DEFAULT', value: req.config.kelasDefault, desc: 'Rombongan belajar default' },
    { key: 'WALI_KELAS', value: req.config.waliKelas, desc: 'Nama wali kelas' },
    { key: 'NIP_WALI_KELAS', value: req.config.nipWaliKelas, desc: 'NIP wali kelas' },
    { key: 'KKM_GLOBAL', value: kkm, desc: 'Batas ketuntasan minimal global (dipakai rumus)' },
  ];
  cfgEntries.forEach((item) => {
    const r = shCfg.addRow(item);
    r.height = 20;
    r.eachCell((cell, colNumber) => {
      cell.font = colNumber === 1 ? { ...BODY_FONT, bold: true } : BODY_FONT;
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: 'middle' };
    });
  });

  // =========================================================================
  // 2. SISWA
  // =========================================================================
  const shSiswa = workbook.addWorksheet('Siswa', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  shSiswa.columns = [
    { header: 'NIS', key: 'nis', width: 15 },
    { header: 'NISN', key: 'nisn', width: 16 },
    { header: 'Nama_Siswa', key: 'nama', width: 32 },
    { header: 'JK', key: 'jk', width: 8 },
    { header: 'Kelas', key: 'kelas', width: 15 },
    { header: 'Status', key: 'status', width: 12 },
  ];
  styleHeaderRow(shSiswa.getRow(1), 6);
  shSiswa.autoFilter = 'A1:F1';

  const seedStudents: ExcelStudentInput[] =
    students.length > 0
      ? students
      : [
          {
            nis: '2024001',
            nisn: '0081234567',
            nama: 'Contoh Nama Siswa 1',
            jenisKelamin: 'L',
            kelas: req.config.kelasDefault,
            statusAktif: 'Aktif',
          },
          {
            nis: '2024002',
            nisn: '0081234568',
            nama: 'Contoh Nama Siswa 2',
            jenisKelamin: 'P',
            kelas: req.config.kelasDefault,
            statusAktif: 'Aktif',
          },
        ];

  for (let i = 0; i < totalDataRows; i += 1) {
    const rowIdx = i + 2;
    const stu = seedStudents[i];
    const row = shSiswa.addRow(
      stu
        ? {
            nis: stu.nis,
            nisn: stu.nisn,
            nama: stu.nama,
            jk: stu.jenisKelamin,
            kelas: stu.kelas,
            status: stu.statusAktif || 'Aktif',
          }
        : { nis: '', nisn: '', nama: '', jk: '', kelas: '', status: '' }
    );
    row.height = 19;
    for (let c = 1; c <= 6; c += 1) {
      const cell = row.getCell(c);
      cell.font = BODY_FONT;
      cell.border = THIN_BORDER;
      cell.numFmt = c <= 2 ? '@' : 'General';
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 4 || c === 6 ? 'center' : 'left',
      };
    }
    shSiswa.getCell(`D${rowIdx}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"L,P"'],
    };
    shSiswa.getCell(`F${rowIdx}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Aktif,Pindah,Lulus"'],
    };
  }

  // =========================================================================
  // 3. MAPEL
  // =========================================================================
  const shMapel = workbook.addWorksheet('Mapel', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  shMapel.columns = [
    { header: 'Kode', key: 'kode', width: 12 },
    { header: 'Nama_Mapel', key: 'nama', width: 36 },
    { header: 'Kelompok', key: 'kelompok', width: 16 },
    { header: 'KKM', key: 'kkm', width: 10 },
    { header: 'Aktif', key: 'aktif', width: 10 },
  ];
  styleHeaderRow(shMapel.getRow(1), 5);
  shMapel.autoFilter = 'A1:E1';

  req.subjects.forEach((m) => {
    const r = shMapel.addRow({
      kode: m.kode,
      nama: m.nama,
      kelompok: m.kelompok,
      kkm: m.kkm,
      aktif: m.aktif ? 'Ya' : 'Tidak',
    });
    r.height = 19;
    for (let c = 1; c <= 5; c += 1) {
      const cell = r.getCell(c);
      cell.font = c === 1 ? { ...BODY_FONT, bold: true } : BODY_FONT;
      cell.border = THIN_BORDER;
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 1 || c === 4 || c === 5 ? 'center' : 'left',
      };
    }
  });

  // =========================================================================
  // 4. SEMESTER_1 s.d. SEMESTER_6
  // =========================================================================
  const firstSubjColIdx = 5; // E
  const lastSubjColIdx = firstSubjColIdx + subjectsToUse.length - 1;
  const sakitColIdx = lastSubjColIdx + 1;
  const izinColIdx = lastSubjColIdx + 2;
  const alfaColIdx = lastSubjColIdx + 3;
  const sumColIdx = lastSubjColIdx + 4;
  const avgColIdx = lastSubjColIdx + 5;
  const rankColIdx = lastSubjColIdx + 6;
  const predColIdx = lastSubjColIdx + 7;
  const noteColIdx = lastSubjColIdx + 8;

  const firstSubjCol = colLetter(firstSubjColIdx);
  const lastSubjCol = colLetter(lastSubjColIdx);
  const avgCol = colLetter(avgColIdx);

  const semesterHeaders = [
    'NIS',
    'NISN',
    'Nama_Siswa',
    'Kelas',
    ...subjectsToUse.map((s) => s.kode),
    'Sakit',
    'Izin',
    'Alfa',
    'Jumlah',
    'Rata_Rata',
    'Peringkat',
    'Predikat',
    'Catatan',
  ];

  const tabColors = ['FF0284C7', 'FF0369A1', 'FF0D9488', 'FF0F766E', 'FF4338CA', 'FF3730A3'];

  for (let sem = 1; sem <= 6; sem += 1) {
    const sh = workbook.addWorksheet(`Semester_${sem}`, {
      views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }],
      properties: { tabColor: { argb: tabColors[sem - 1] } },
    });

    sh.columns = semesterHeaders.map((h, idx) => {
      if (idx === 0) return { header: h, width: 14 };
      if (idx === 1) return { header: h, width: 15 };
      if (idx === 2) return { header: h, width: 28 };
      if (idx === 3) return { header: h, width: 13 };
      if (idx < sakitColIdx - 1) return { header: h, width: 9 };
      if (idx < sumColIdx - 1) return { header: h, width: 8 };
      if (idx === sumColIdx - 1) return { header: h, width: 11 };
      if (idx === avgColIdx - 1) return { header: h, width: 11 };
      if (idx === rankColIdx - 1) return { header: h, width: 10 };
      if (idx === predColIdx - 1) return { header: h, width: 10 };
      return { header: h, width: 28 };
    });

    styleHeaderRow(sh.getRow(1), semesterHeaders.length);
    sh.autoFilter = `A1:${colLetter(semesterHeaders.length)}1`;

    const semData = req.includeData && req.semesters ? req.semesters[String(sem)] ?? {} : {};

    for (let i = 0; i < totalDataRows; i += 1) {
      const rowNum = i + 2;
      const stu = seedStudents[i];
      const entry = stu && req.includeData ? semData[stu.nis] : undefined;
      const row = sh.getRow(rowNum);
      row.height = 19;

      // NIS, NISN, Nama (formula), Kelas (formula)
      const nisCell = row.getCell(1);
      nisCell.numFmt = '@';
      nisCell.value = stu ? stu.nis : '';

      const nisnCell = row.getCell(2);
      nisnCell.numFmt = '@';
      nisnCell.value = { formula: `IF(A${rowNum}="","",IFERROR(VLOOKUP(A${rowNum},Siswa!$A:$F,2,FALSE),""))` };

      row.getCell(3).value = {
        formula: `IF(A${rowNum}="","",IFERROR(VLOOKUP(A${rowNum},Siswa!$A:$F,3,FALSE),""))`,
      };
      row.getCell(4).value = {
        formula: `IF(A${rowNum}="","",IFERROR(VLOOKUP(A${rowNum},Siswa!$A:$F,5,FALSE),""))`,
      };

      // Subject scores
      subjectsToUse.forEach((subj, mIdx) => {
        const cell = row.getCell(firstSubjColIdx + mIdx);
        if (entry && entry.scores[subj.kode] !== null && entry.scores[subj.kode] !== undefined) {
          cell.value = Number(entry.scores[subj.kode]);
        } else if (!req.includeData && stu && sem === 1) {
          cell.value = 85;
        }
        cell.numFmt = '0';
        cell.dataValidation = {
          type: 'decimal',
          operator: 'between',
          allowBlank: true,
          formulae: [0, 100],
          showErrorMessage: true,
          errorTitle: 'Nilai Tidak Valid',
          error: 'Masukkan angka antara 0 sampai 100.',
        };
      });

      // Attendance
      row.getCell(sakitColIdx).value = entry ? entry.attendance.sakit : stu && !req.includeData ? 0 : null;
      row.getCell(izinColIdx).value = entry ? entry.attendance.izin : stu && !req.includeData ? 0 : null;
      row.getCell(alfaColIdx).value = entry ? entry.attendance.alfa : stu && !req.includeData ? 0 : null;
      row.getCell(sakitColIdx).numFmt = '0';
      row.getCell(izinColIdx).numFmt = '0';
      row.getCell(alfaColIdx).numFmt = '0';

      // Formulas: Jumlah, Rata_Rata, Peringkat, Predikat
      const sumCell = row.getCell(sumColIdx);
      sumCell.value = {
        formula: `IF(COUNT(${firstSubjCol}${rowNum}:${lastSubjCol}${rowNum})=0,"",SUM(${firstSubjCol}${rowNum}:${lastSubjCol}${rowNum}))`,
      };
      sumCell.numFmt = '0';

      const avgCell = row.getCell(avgColIdx);
      avgCell.value = {
        formula: `IFERROR(AVERAGE(${firstSubjCol}${rowNum}:${lastSubjCol}${rowNum}),"")`,
      };
      avgCell.numFmt = '0.00';

      const rankCell = row.getCell(rankColIdx);
      rankCell.value = {
        formula: `IF(${avgCol}${rowNum}="","",RANK(${avgCol}${rowNum},$${avgCol}$2:$${avgCol}$${lastRow},0))`,
      };
      rankCell.numFmt = '0';

      const predCell = row.getCell(predColIdx);
      predCell.value = {
        formula: `IF(${avgCol}${rowNum}="","",IF(${avgCol}${rowNum}>=88,"A",IF(${avgCol}${rowNum}>=78,"B",IF(${avgCol}${rowNum}>=Pengaturan!$B$7,"C","D"))))`,
      };

      row.getCell(noteColIdx).value = entry?.catatan ?? '';

      // Apply borders & alignments
      for (let c = 1; c <= semesterHeaders.length; c += 1) {
        const cell = row.getCell(c);
        cell.font = c === avgColIdx || c === rankColIdx ? { ...BODY_FONT, bold: true } : BODY_FONT;
        cell.border = THIN_BORDER;
        if (c >= sumColIdx && c <= predColIdx) {
          cell.fill = SLATE_SUB_FILL;
        }
        cell.alignment = {
          vertical: 'middle',
          horizontal:
            c === 3 || c === noteColIdx
              ? 'left'
              : c >= firstSubjColIdx && c <= avgColIdx
                ? 'right'
                : 'center',
        };
      }
    }

    // Highlight scores below KKM in soft red
    sh.addConditionalFormatting({
      ref: `${firstSubjCol}2:${lastSubjCol}${lastRow}`,
      rules: [
        {
          type: 'cellIs',
          priority: 1,
          operator: 'lessThan',
          formulae: [kkm],
          style: {
            fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEE2E2' } },
            font: { color: { argb: 'FF991B1B' }, bold: true },
          },
        },
      ],
    });
  }

  // =========================================================================
  // 5. REKAP_AKHIR (Semester I–VI)
  // =========================================================================
  const shRekap = workbook.addWorksheet('Rekap_Akhir', {
    views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }],
    properties: { tabColor: { argb: 'FF047857' } },
  });

  const rekapHeaders = [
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
    'Peringkat',
    'Predikat',
    'Status',
  ];

  shRekap.columns = [
    { header: 'NIS', width: 14 },
    { header: 'NISN', width: 15 },
    { header: 'Nama_Siswa', width: 30 },
    { header: 'Kelas', width: 14 },
    { header: 'Sem_I', width: 10 },
    { header: 'Sem_II', width: 10 },
    { header: 'Sem_III', width: 10 },
    { header: 'Sem_IV', width: 10 },
    { header: 'Sem_V', width: 10 },
    { header: 'Sem_VI', width: 10 },
    { header: 'Rata_Rata_Akhir', width: 15 },
    { header: 'Peringkat', width: 11 },
    { header: 'Predikat', width: 10 },
    { header: 'Status', width: 18 },
  ];
  styleHeaderRow(shRekap.getRow(1), rekapHeaders.length);
  shRekap.autoFilter = 'A1:N1';

  for (let i = 0; i < totalDataRows; i += 1) {
    const rowNum = i + 2;
    const row = shRekap.getRow(rowNum);
    row.height = 20;

    row.getCell(1).value = { formula: `IF(Siswa!A${rowNum}="","",Siswa!A${rowNum})` };
    row.getCell(1).numFmt = '@';
    row.getCell(2).value = { formula: `IF(Siswa!B${rowNum}="","",Siswa!B${rowNum})` };
    row.getCell(2).numFmt = '@';
    row.getCell(3).value = { formula: `IF(Siswa!C${rowNum}="","",Siswa!C${rowNum})` };
    row.getCell(4).value = { formula: `IF(Siswa!E${rowNum}="","",Siswa!E${rowNum})` };

    for (let sem = 1; sem <= 6; sem += 1) {
      const cell = row.getCell(4 + sem);
      cell.value = {
        formula: `IF($A${rowNum}="","",IFERROR(VLOOKUP($A${rowNum},Semester_${sem}!$A:$${avgCol},${avgColIdx},FALSE),""))`,
      };
      cell.numFmt = '0.00';
    }

    row.getCell(11).value = { formula: `IFERROR(AVERAGE(E${rowNum}:J${rowNum}),"")` };
    row.getCell(11).numFmt = '0.00';

    row.getCell(12).value = {
      formula: `IF(K${rowNum}="","",RANK(K${rowNum},$K$2:$K$${lastRow},0))`,
    };
    row.getCell(12).numFmt = '0';

    row.getCell(13).value = {
      formula: `IF(K${rowNum}="","",IF(K${rowNum}>=88,"A",IF(K${rowNum}>=78,"B",IF(K${rowNum}>=Pengaturan!$B$7,"C","D"))))`,
    };

    row.getCell(14).value = {
      formula: `IF(K${rowNum}="","",IF(K${rowNum}>=Pengaturan!$B$7,"Tuntas","Perlu Remedial"))`,
    };

    for (let c = 1; c <= rekapHeaders.length; c += 1) {
      const cell = row.getCell(c);
      cell.font = c === 11 || c === 12 || c === 14 ? { ...BODY_FONT, bold: true } : BODY_FONT;
      cell.border = THIN_BORDER;
      if (c >= 11) {
        cell.fill = SLATE_SUB_FILL;
      }
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          c === 3 ? 'left' : c >= 5 && c <= 11 ? 'right' : 'center',
      };
    }
  }

  // Conditional formatting on Status column (N)
  shRekap.addConditionalFormatting({
    ref: `N2:N${lastRow}`,
    rules: [
      {
        type: 'cellIs',
        priority: 1,
        operator: 'equal',
        formulae: ['"Tuntas"'],
        style: {
          fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFDCFCE7' } },
          font: { color: { argb: 'FF166534' }, bold: true },
        },
      },
      {
        type: 'cellIs',
        priority: 2,
        operator: 'equal',
        formulae: ['"Perlu Remedial"'],
        style: {
          fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEE2E2' } },
          font: { color: { argb: 'FF991B1B' }, bold: true },
        },
      },
    ],
  });

  // Add subtle footer summary row on Rekap_Akhir
  const avgFooterRowNum = lastRow + 1;
  const avgRow = shRekap.getRow(avgFooterRowNum);
  avgRow.height = 24;
  shRekap.mergeCells(`A${avgFooterRowNum}:D${avgFooterRowNum}`);
  avgRow.getCell(1).value = 'Rata-rata Kelas / Angkatan';
  avgRow.getCell(1).font = { name: 'Calibri', size: 10, bold: true };
  avgRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'right' };
  for (let c = 5; c <= 11; c += 1) {
    const col = colLetter(c);
    const cell = avgRow.getCell(c);
    cell.value = { formula: `IFERROR(AVERAGE(${col}2:${col}${lastRow}),"")` };
    cell.numFmt = '0.00';
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.fill = SLATE_SUB_FILL;
    cell.border = HEADER_BORDER;
    cell.alignment = { vertical: 'middle', horizontal: 'right' };
  }
  for (let c = 1; c <= 4; c += 1) {
    avgRow.getCell(c).fill = SLATE_SUB_FILL;
    avgRow.getCell(c).border = HEADER_BORDER;
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
