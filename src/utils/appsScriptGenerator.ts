import {
  ROMAN_SEMESTER,
  SchoolConfig,
  SEMESTER_NUMBERS,
  SheetTabSchema,
  Subject,
} from '../types/grades';
import { escapeCsvCell } from './gradeCalculations';

export function buildSheetSchemaTabs(subjects: Subject[], kkm: number): SheetTabSchema[] {
  const activeSubjects = subjects.filter((s) => s.aktif);
  const lastSubjColIndex = 3 + activeSubjects.length;
  const colLetter = (index: number) => {
    let n = index;
    let str = '';
    while (n >= 0) {
      str = String.fromCharCode((n % 26) + 65) + str;
      n = Math.floor(n / 26) - 1;
    }
    return str;
  };
  const firstSubjCol = colLetter(4);
  const lastSubjCol = colLetter(4 + activeSubjects.length - 1);
  const sumCol = colLetter(lastSubjColIndex + 4);
  const avgCol = colLetter(lastSubjColIndex + 5);

  return [
    {
      tabName: 'Pengaturan',
      label: 'Pengaturan Sekolah',
      deskripsi: 'Menyimpan identitas sekolah, tahun ajaran, wali kelas, dan batas KKM global.',
      columns: [
        { kolom: 'A', header: 'Key', tipe: 'Teks', wajib: true, contoh: 'NAMA_SEKOLAH', keterangan: 'Nama parameter konfigurasi' },
        { kolom: 'B', header: 'Value', tipe: 'Teks/Angka', wajib: true, contoh: 'SMA Negeri 1 Nusantara', keterangan: 'Nilai konfigurasi yang dibaca Apps Script' },
        { kolom: 'C', header: 'Keterangan', tipe: 'Teks', wajib: false, contoh: 'Nama resmi satuan pendidikan', keterangan: 'Catatan opsional' },
      ],
    },
    {
      tabName: 'Pengguna',
      label: 'Akun Admin & Guru',
      deskripsi: 'Daftar akun login Admin dan Guru. Password disimpan sebagai hash SHA-256 bersalt (bukan teks biasa).',
      columns: [
        { kolom: 'A', header: 'Username', tipe: 'Teks (Unik)', wajib: true, contoh: 'guru.mtk', keterangan: 'ID login pengguna' },
        { kolom: 'B', header: 'Nama_Lengkap', tipe: 'Teks', wajib: true, contoh: 'Budi Santoso, S.Pd.', keterangan: 'Nama tampilan pengguna' },
        { kolom: 'C', header: 'Role', tipe: 'admin / guru', wajib: true, contoh: 'guru', keterangan: 'Hak akses aplikasi' },
        { kolom: 'D', header: 'Kelas_Ajar', tipe: 'Teks', wajib: false, contoh: 'XII IPA 1', keterangan: 'Isi * untuk semua kelas' },
        { kolom: 'E', header: 'Mapel_Ajar', tipe: 'Teks', wajib: false, contoh: 'MTK,IPA', keterangan: 'Isi * untuk semua mapel' },
        { kolom: 'F', header: 'Salt', tipe: 'Hex', wajib: true, contoh: '9f4a... (otomatis)', keterangan: 'Salt acak per pengguna' },
        { kolom: 'G', header: 'Password_Hash', tipe: 'SHA-256', wajib: true, contoh: '7c1b... (otomatis)', keterangan: 'Hash sandi dari setup/kelola pengguna' },
        { kolom: 'H', header: 'Aktif', tipe: 'Ya / Tidak', wajib: true, contoh: 'Ya', keterangan: 'Nonaktifkan tanpa menghapus baris' },
      ],
    },
    {
      tabName: 'Siswa',
      label: 'Data Induk Siswa',
      deskripsi: 'Master data seluruh siswa. Nilai pada Semester_1 s.d. Semester_6 merujuk pada kolom NIS sebagai kunci unik.',
      columns: [
        { kolom: 'A', header: 'NIS', tipe: 'Teks (Unik)', wajib: true, contoh: '2024001', keterangan: 'Primary key penghubung antar sheet' },
        { kolom: 'B', header: 'NISN', tipe: 'Teks', wajib: true, contoh: '0081234567', keterangan: 'Nomor Induk Siswa Nasional' },
        { kolom: 'C', header: 'Nama_Siswa', tipe: 'Teks', wajib: true, contoh: 'Ahmad Fauzi', keterangan: 'Nama lengkap sesuai dokumen resmi' },
        { kolom: 'D', header: 'JK', tipe: 'L / P', wajib: true, contoh: 'L', keterangan: 'Jenis kelamin (L atau P)' },
        { kolom: 'E', header: 'Kelas', tipe: 'Teks', wajib: true, contoh: 'XII IPA 1', keterangan: 'Rombongan belajar siswa' },
        { kolom: 'F', header: 'Status', tipe: 'Teks', wajib: false, contoh: 'Aktif', keterangan: 'Aktif / Pindah / Lulus' },
      ],
    },
    {
      tabName: 'Mapel',
      label: 'Mata Pelajaran',
      deskripsi: 'Daftar kode mata pelajaran, nama lengkap, kelompok, dan KKM masing-masing mapel.',
      columns: [
        { kolom: 'A', header: 'Kode', tipe: 'Teks (Unik)', wajib: true, contoh: 'MTK', keterangan: 'Harus sama dengan header di tab Semester_X' },
        { kolom: 'B', header: 'Nama_Mapel', tipe: 'Teks', wajib: true, contoh: 'Matematika', keterangan: 'Nama mata pelajaran yang tampil di web' },
        { kolom: 'C', header: 'Kelompok', tipe: 'Teks', wajib: false, contoh: 'Umum', keterangan: 'Umum / Peminatan / Kejuruan / Muatan Lokal' },
        { kolom: 'D', header: 'KKM', tipe: 'Angka', wajib: true, contoh: String(kkm), keterangan: 'Kriteria Ketuntasan Minimal' },
        { kolom: 'E', header: 'Aktif', tipe: 'Ya / Tidak', wajib: true, contoh: 'Ya', keterangan: 'Menentukan apakah ikut dihitung di rekap' },
      ],
    },
    {
      tabName: 'Semester_1..6',
      label: 'Semester_1 s.d. Semester_6',
      deskripsi: 'Enam tab terpisah (Semester_1, Semester_2, Semester_3, Semester_4, Semester_5, Semester_6) dengan struktur kolom seragam.',
      columns: [
        { kolom: 'A', header: 'NIS', tipe: 'Teks', wajib: true, contoh: '2024001', keterangan: 'Kunci unik dari tab Siswa' },
        { kolom: 'B', header: 'NISN', tipe: 'Teks', wajib: false, contoh: '0081234567', keterangan: 'Terisi otomatis atau manual' },
        { kolom: 'C', header: 'Nama_Siswa', tipe: 'Teks', wajib: true, contoh: 'Ahmad Fauzi', rumus: '=IFERROR(VLOOKUP(A2;Siswa!$A:$E;3;FALSE);"")', keterangan: 'Bisa otomatis dengan VLOOKUP' },
        { kolom: 'D', header: 'Kelas', tipe: 'Teks', wajib: false, contoh: 'XII IPA 1', rumus: '=IFERROR(VLOOKUP(A2;Siswa!$A:$E;5;FALSE);"")', keterangan: 'Rombel saat semester berlangsung' },
        ...activeSubjects.map((s, idx) => ({
          kolom: colLetter(4 + idx),
          header: s.kode,
          tipe: 'Angka (0–100)',
          wajib: true,
          contoh: '86',
          keterangan: `${s.nama} (KKM ${s.kkm})`,
        })),
        { kolom: colLetter(lastSubjColIndex + 1), header: 'Sakit', tipe: 'Angka', wajib: false, contoh: '1', keterangan: 'Jumlah hari sakit' },
        { kolom: colLetter(lastSubjColIndex + 2), header: 'Izin', tipe: 'Angka', wajib: false, contoh: '0', keterangan: 'Jumlah hari izin' },
        { kolom: colLetter(lastSubjColIndex + 3), header: 'Alfa', tipe: 'Angka', wajib: false, contoh: '0', keterangan: 'Tanpa keterangan' },
        { kolom: sumCol, header: 'Jumlah', tipe: 'Rumus', wajib: false, contoh: '854', rumus: `=IF(COUNT(${firstSubjCol}2:${lastSubjCol}2)=0;"";SUM(${firstSubjCol}2:${lastSubjCol}2))`, keterangan: 'Total nilai semua mapel' },
        { kolom: avgCol, header: 'Rata_Rata', tipe: 'Rumus', wajib: false, contoh: '85.40', rumus: `=IFERROR(AVERAGE(${firstSubjCol}2:${lastSubjCol}2);"")`, keterangan: 'Rata-rata nilai semester' },
        { kolom: colLetter(lastSubjColIndex + 6), header: 'Peringkat', tipe: 'Rumus', wajib: false, contoh: '2', rumus: `=IF(${avgCol}2="";"";RANK(${avgCol}2;$${avgCol}$2:$${avgCol}$100;0))`, keterangan: 'Peringkat semester' },
        { kolom: colLetter(lastSubjColIndex + 7), header: 'Predikat', tipe: 'Rumus', wajib: false, contoh: 'B', rumus: `=IF(${avgCol}2="";"";IF(${avgCol}2>=88;"A";IF(${avgCol}2>=78;"B";IF(${avgCol}2>=${kkm};"C";"D"))))`, keterangan: 'A / B / C / D' },
        { kolom: colLetter(lastSubjColIndex + 8), header: 'Catatan', tipe: 'Teks', wajib: false, contoh: 'Pertahankan prestasi', keterangan: 'Catatan wali kelas' },
      ],
    },
    {
      tabName: 'Rekap_Akhir',
      label: 'Rekap_Akhir (I–VI)',
      deskripsi: 'Ringkasan kumulatif otomatis lintas Semester I sampai VI menggunakan rumus IFERROR + VLOOKUP.',
      columns: [
        { kolom: 'A', header: 'NIS', tipe: 'Teks', wajib: true, contoh: '2024001', rumus: '=Siswa!A2', keterangan: 'Referensi dari tab Siswa' },
        { kolom: 'B', header: 'NISN', tipe: 'Teks', wajib: false, contoh: '0081234567', rumus: '=Siswa!B2', keterangan: 'NISN siswa' },
        { kolom: 'C', header: 'Nama_Siswa', tipe: 'Teks', wajib: true, contoh: 'Ahmad Fauzi', rumus: '=Siswa!C2', keterangan: 'Nama lengkap' },
        { kolom: 'D', header: 'Kelas', tipe: 'Teks', wajib: false, contoh: 'XII IPA 1', rumus: '=Siswa!E2', keterangan: 'Kelas terakhir' },
        ...SEMESTER_NUMBERS.map((sem, idx) => ({
          kolom: colLetter(4 + idx),
          header: `Sem_${ROMAN_SEMESTER[sem]}`,
          tipe: 'Rumus',
          wajib: false,
          contoh: '85.40',
          rumus: `=IFERROR(VLOOKUP($A2;Semester_${sem}!$A:${avgCol};${4 + activeSubjects.length + 5};FALSE);"")`,
          keterangan: `Rata-rata Semester ${ROMAN_SEMESTER[sem]}`,
        })),
        { kolom: 'K', header: 'Rata_Rata_Akhir', tipe: 'Rumus', wajib: false, contoh: '86.25', rumus: '=IFERROR(AVERAGE(E2:J2);"")', keterangan: 'Rata-rata kumulatif I–VI' },
        { kolom: 'L', header: 'Peringkat', tipe: 'Rumus', wajib: false, contoh: '1', rumus: '=IF(K2="";"";RANK(K2;$K$2:$K$100;0))', keterangan: 'Peringkat akhir' },
        { kolom: 'M', header: 'Predikat', tipe: 'Rumus', wajib: false, contoh: 'B', rumus: `=IF(K2="";"";IF(K2>=88;"A";IF(K2>=78;"B";IF(K2>=${kkm};"C";"D"))))`, keterangan: 'Predikat kumulatif' },
        { kolom: 'N', header: 'Status', tipe: 'Rumus', wajib: false, contoh: 'Tuntas', rumus: `=IF(K2="";"Belum Ada Nilai";IF(K2>=${kkm};"Tuntas";"Perlu Remedial"))`, keterangan: 'Status kelulusan KKM' },
      ],
    },
  ];
}

export function generateTemplateCsvForTab(
  tabName: string,
  subjects: Subject[],
  config: SchoolConfig
): string {
  const active = subjects.filter((s) => s.aktif);
  if (tabName === 'Pengaturan') {
    const rows = [
      ['Key', 'Value', 'Keterangan'],
      ['NAMA_SEKOLAH', config.namaSekolah, 'Nama resmi satuan pendidikan'],
      ['TAHUN_AJARAN', config.tahunAjaran, 'Tahun pelajaran aktif'],
      ['KELAS_DEFAULT', config.kelasDefault, 'Rombongan belajar'],
      ['WALI_KELAS', config.waliKelas, 'Nama wali kelas'],
      ['NIP_WALI_KELAS', config.nipWaliKelas, 'NIP wali kelas'],
      ['KKM_GLOBAL', String(config.kkm), 'Batas ketuntasan minimal'],
    ];
    return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  }
  if (tabName === 'Pengguna') {
    const rows = [
      ['Username', 'Nama_Lengkap', 'Role', 'Kelas_Ajar', 'Mapel_Ajar', 'Salt', 'Password_Hash', 'Aktif'],
      ['admin', 'Administrator Sekolah', 'admin', '*', '*', '', '', 'Ya'],
      ['guru.mtk', 'Nama Guru Matematika', 'guru', config.kelasDefault, 'MTK', '', '', 'Ya'],
    ];
    return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  }
  if (tabName === 'Siswa') {
    const rows = [
      ['NIS', 'NISN', 'Nama_Siswa', 'JK', 'Kelas', 'Status'],
      ['2024001', '0081234567', 'Ahmad Fauzi', 'L', config.kelasDefault, 'Aktif'],
      ['2024002', '0081234568', 'Siti Rahma', 'P', config.kelasDefault, 'Aktif'],
    ];
    return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  }
  if (tabName === 'Mapel') {
    const rows = [
      ['Kode', 'Nama_Mapel', 'Kelompok', 'KKM', 'Aktif'],
      ...subjects.map((s) => [s.kode, s.nama, s.kelompok, String(s.kkm), s.aktif ? 'Ya' : 'Tidak']),
    ];
    return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  }
  if (tabName === 'Rekap_Akhir') {
    const rows = [
      ['NIS', 'NISN', 'Nama_Siswa', 'Kelas', 'Sem_I', 'Sem_II', 'Sem_III', 'Sem_IV', 'Sem_V', 'Sem_VI', 'Rata_Rata_Akhir', 'Peringkat', 'Predikat', 'Status'],
      ['2024001', '0081234567', 'Ahmad Fauzi', config.kelasDefault, '84.50', '85.20', '86.00', '87.10', '88.00', '88.60', '86.57', '1', 'B', 'Tuntas'],
    ];
    return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  }
  const headers = [
    'NIS',
    'NISN',
    'Nama_Siswa',
    'Kelas',
    ...active.map((s) => s.kode),
    'Sakit',
    'Izin',
    'Alfa',
    'Catatan',
  ];
  const sampleRow = [
    '2024001',
    '0081234567',
    'Ahmad Fauzi',
    config.kelasDefault,
    ...active.map(() => '85'),
    '0',
    '0',
    '0',
    'Baik',
  ];
  return [headers, sampleRow].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}

export function generateAppsScriptCode(config: SchoolConfig, subjects: Subject[]): string {
  const activeSubjects = subjects.filter((s) => s.aktif);
  const subjectRowsLiteral = subjects
    .map(
      (s) =>
        `  ['${s.kode}', '${s.nama.replace(/'/g, "\\'")}', '${s.kelompok}', ${s.kkm}, '${s.aktif ? 'Ya' : 'Tidak'}']`
    )
    .join(',\n');
  const subjectCodesLiteral = activeSubjects.map((s) => `'${s.kode}'`).join(', ');

  return `/**
 * =========================================================================
 * GOOGLE APPS SCRIPT — REKAP NILAI SEMESTER I–VI
 * Fitur Lengkap: Login Admin & Guru (Hash Bersalt), Kelola Pengguna,
 *                Tambah/Edit/Hapus Mapel, Rekap Semester I–VI
 * Sekolah : ${config.namaSekolah}
 * KKM     : ${config.kkm}
 * =========================================================================
 * LANGKAH PEMASANGAN:
 * 1. Buka Google Sheet baru > menu Ekstensi > Apps Script.
 * 2. Tempel seluruh kode ini ke file Code.gs.
 * 3. Tambahkan file HTML (+) bernama: index  (tempel kode index.html).
 * 4. Pilih fungsi "setupStrukturSheet" di toolbar > klik Jalankan.
 * 5. Klik Terapkan (Deploy) > Deployment baru > Aplikasi Web:
 *    - Jalankan sebagai     : Saya (Me)
 *    - Yang memiliki akses  : Siapa saja (Anyone)
 * 6. Buka URL Web App > buat akun Admin pertama di layar setup awal.
 */

var CONFIG = {
  NAMA_SEKOLAH: '${config.namaSekolah.replace(/'/g, "\\'")}',
  TAHUN_AJARAN: '${config.tahunAjaran.replace(/'/g, "\\'")}',
  KELAS_DEFAULT: '${config.kelasDefault.replace(/'/g, "\\'")}',
  WALI_KELAS: '${config.waliKelas.replace(/'/g, "\\'")}',
  NIP_WALI_KELAS: '${config.nipWaliKelas.replace(/'/g, "\\'")}',
  KKM: ${config.kkm},
  SHEET_PENGATURAN: 'Pengaturan',
  SHEET_PENGGUNA: 'Pengguna',
  SHEET_SISWA: 'Siswa',
  SHEET_MAPEL: 'Mapel',
  SHEET_REKAP: 'Rekap_Akhir',
  SEMESTERS: [1, 2, 3, 4, 5, 6],
  SESSION_TTL_SEC: 21600 // 6 jam
};

var DEFAULT_MAPEL = [
${subjectRowsLiteral}
];

function setupStrukturSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. Tab Pengaturan
  var shCfg = getOrCreateSheet_(ss, CONFIG.SHEET_PENGATURAN);
  if (shCfg.getLastRow() === 0) {
    shCfg.getRange(1, 1, 7, 3).setValues([
      ['Key', 'Value', 'Keterangan'],
      ['NAMA_SEKOLAH', CONFIG.NAMA_SEKOLAH, 'Nama resmi satuan pendidikan'],
      ['TAHUN_AJARAN', CONFIG.TAHUN_AJARAN, 'Tahun ajaran aktif'],
      ['KELAS_DEFAULT', CONFIG.KELAS_DEFAULT, 'Rombongan belajar default'],
      ['WALI_KELAS', CONFIG.WALI_KELAS, 'Nama wali kelas'],
      ['NIP_WALI_KELAS', CONFIG.NIP_WALI_KELAS, 'NIP wali kelas'],
      ['KKM_GLOBAL', CONFIG.KKM, 'Batas ketuntasan minimal']
    ]);
    styleHeader_(shCfg, 3);
  }

  // 2. Tab Pengguna (Admin & Guru)
  var shUser = getOrCreateSheet_(ss, CONFIG.SHEET_PENGGUNA);
  if (shUser.getLastRow() === 0) {
    shUser.getRange(1, 1, 1, 8).setValues([
      ['Username', 'Nama_Lengkap', 'Role', 'Kelas_Ajar', 'Mapel_Ajar', 'Salt', 'Password_Hash', 'Aktif']
    ]);
    styleHeader_(shUser, 8);
  }

  // 3. Tab Siswa
  var shSiswa = getOrCreateSheet_(ss, CONFIG.SHEET_SISWA);
  if (shSiswa.getLastRow() === 0) {
    shSiswa.getRange(1, 1, 1, 6).setValues([
      ['NIS', 'NISN', 'Nama_Siswa', 'JK', 'Kelas', 'Status']
    ]);
    shSiswa.getRange(2, 1, 2, 6).setValues([
      ['2024001', '0081234567', 'Ahmad Fauzi', 'L', CONFIG.KELAS_DEFAULT, 'Aktif'],
      ['2024002', '0081234568', 'Siti Rahma', 'P', CONFIG.KELAS_DEFAULT, 'Aktif']
    ]);
    styleHeader_(shSiswa, 6);
  }

  // 4. Tab Mapel
  var shMapel = getOrCreateSheet_(ss, CONFIG.SHEET_MAPEL);
  if (shMapel.getLastRow() === 0) {
    shMapel.getRange(1, 1, 1, 5).setValues([
      ['Kode', 'Nama_Mapel', 'Kelompok', 'KKM', 'Aktif']
    ]);
    if (DEFAULT_MAPEL.length > 0) {
      shMapel.getRange(2, 1, DEFAULT_MAPEL.length, 5).setValues(DEFAULT_MAPEL);
    }
    styleHeader_(shMapel, 5);
  }

  // 5. Tab Semester_1 s.d. Semester_6
  var mapelCodes = [${subjectCodesLiteral}];
  CONFIG.SEMESTERS.forEach(function(sem) {
    var sh = getOrCreateSheet_(ss, 'Semester_' + sem);
    if (sh.getLastRow() === 0) {
      var headers = ['NIS', 'NISN', 'Nama_Siswa', 'Kelas']
        .concat(mapelCodes)
        .concat(['Sakit', 'Izin', 'Alfa', 'Jumlah', 'Rata_Rata', 'Peringkat', 'Predikat', 'Catatan']);
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
      styleHeader_(sh, headers.length);
      applySemesterFormulas_(sh, mapelCodes.length);
    }
  });

  // 6. Tab Rekap_Akhir
  var shRekap = getOrCreateSheet_(ss, CONFIG.SHEET_REKAP);
  if (shRekap.getLastRow() === 0) {
    rebuildRekapFormulas_(ss, mapelCodes.length);
  }

  SpreadsheetApp.flush();
}

/**
 * Menyajikan halaman HTML jika dibuka tanpa ?action=...,
 * atau JSON API jika dipanggil dengan ?action=...
 */
function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  if (!params.action) {
    return HtmlService.createHtmlOutputFromFile('index')
      .setTitle('Rekap Nilai Semester I–VI')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  }

  try {
    var action = String(params.action).toLowerCase();
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'authstatus') {
      return jsonResponse_(getAuthStatus_());
    }
    if (action === 'all') {
      var user = requireSession_(params.token);
      if (!user) return jsonResponse_({ ok: false, error: 'Sesi tidak valid. Silakan masuk kembali.' });
      return jsonResponse_(buildAllData_(ss, user));
    }
    if (action === 'rekap') {
      var u2 = requireSession_(params.token);
      if (!u2) return jsonResponse_({ ok: false, error: 'Sesi tidak valid.' });
      return jsonResponse_({ ok: true, rekap: readSheetObjects_(ss.getSheetByName(CONFIG.SHEET_REKAP)) });
    }
    return jsonResponse_({ ok: false, error: 'Action tidak dikenali.' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

/**
 * Endpoint POST tunggal untuk Login, Setup Admin, CRUD Mapel, CRUD Pengguna,
 * dan Simpan Nilai Semester.
 */
function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return jsonResponse_(dispatchAction_(body));
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

/** Dipanggil langsung dari index.html via google.script.run.apiCall(payload) */
function apiCall(payload) {
  return dispatchAction_(payload || {});
}

function dispatchAction_(body) {
  var action = String(body.action || '').trim();
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === 'authStatus') return getAuthStatus_();
  if (action === 'setupAdmin') return setupFirstAdmin_(ss, body);
  if (action === 'login') return loginUser_(ss, body);
  if (action === 'logout') return logoutToken_(body.token);

  // Semua aksi di bawah wajib login
  var session = requireSession_(body.token);
  if (!session) return { ok: false, error: 'Sesi tidak valid atau sudah habis. Silakan masuk kembali.' };

  if (action === 'getAll') return buildAllData_(ss, session);
  if (action === 'saveGrade') return saveGrade_(ss, body, session);
  if (action === 'changePassword') return changePassword_(ss, body, session);

  // Aksi khusus Administrator
  if (session.role !== 'admin') {
    return { ok: false, error: 'Akses ditolak. Fitur ini khusus Administrator.' };
  }

  if (action === 'addMapel') return addMapel_(ss, body);
  if (action === 'updateMapel') return updateMapel_(ss, body);
  if (action === 'deleteMapel') return deleteMapel_(ss, body);
  if (action === 'listUsers') return { ok: true, users: readPublicUsers_(ss) };
  if (action === 'addUser') return addUser_(ss, body);
  if (action === 'toggleUser') return toggleUser_(ss, body, session);
  if (action === 'resetUserPassword') return resetUserPassword_(ss, body);
  if (action === 'deleteUser') return deleteUser_(ss, body, session);

  return { ok: false, error: 'Action "' + action + '" tidak dikenali.' };
}

// =========================================================================
// AUTENTIKASI & SESI (SHA-256 + SALT + CacheService)
// =========================================================================

function getAuthStatus_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = getOrCreateSheet_(ss, CONFIG.SHEET_PENGGUNA);
  var rows = readSheetObjects_(sh);
  var hasAdmin = rows.some(function(r) {
    return String(r['Role'] || '').toLowerCase() === 'admin' &&
      String(r['Aktif'] || 'Ya').toLowerCase() !== 'tidak';
  });
  return { ok: true, initialized: hasAdmin };
}

function setupFirstAdmin_(ss, body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (getAuthStatus_().initialized) {
      return { ok: false, error: 'Akun Administrator awal sudah dibuat.' };
    }
    var username = normalizeUsername_(body.username);
    var nama = String(body.nama || '').trim();
    var password = String(body.password || '');
    if (username.length < 3 || nama.length < 2 || password.length < 6) {
      return { ok: false, error: 'Username (min 3), nama lengkap, dan password (min 6) wajib diisi.' };
    }
    var sh = getOrCreateSheet_(ss, CONFIG.SHEET_PENGGUNA);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, 8).setValues([
        ['Username', 'Nama_Lengkap', 'Role', 'Kelas_Ajar', 'Mapel_Ajar', 'Salt', 'Password_Hash', 'Aktif']
      ]);
      styleHeader_(sh, 8);
    }
    var salt = generateSalt_();
    var hash = hashPassword_(password, salt);
    sh.appendRow([username, nama, 'admin', '*', '*', salt, hash, 'Ya']);
    SpreadsheetApp.flush();

    var user = { username: username, nama: nama, role: 'admin', kelasAjar: '*', mapelAjar: '*' };
    return { ok: true, user: user, token: createSession_(user) };
  } finally {
    lock.releaseLock();
  }
}

function loginUser_(ss, body) {
  var username = normalizeUsername_(body.username);
  var password = String(body.password || '');
  if (!username || !password) return { ok: false, error: 'Username dan password wajib diisi.' };

  var rows = readSheetObjects_(ss.getSheetByName(CONFIG.SHEET_PENGGUNA));
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (normalizeUsername_(r['Username']) !== username) continue;
    if (String(r['Aktif'] || 'Ya').toLowerCase() === 'tidak') {
      return { ok: false, error: 'Akun dinonaktifkan. Hubungi Administrator.' };
    }
    var computed = hashPassword_(password, String(r['Salt'] || ''));
    if (computed !== String(r['Password_Hash'] || '')) {
      return { ok: false, error: 'Username atau password salah.' };
    }
    var user = {
      username: username,
      nama: String(r['Nama_Lengkap'] || username),
      role: String(r['Role'] || 'guru').toLowerCase() === 'admin' ? 'admin' : 'guru',
      kelasAjar: String(r['Kelas_Ajar'] || '*').trim(),
      mapelAjar: String(r['Mapel_Ajar'] || '*').trim().toUpperCase()
    };
    return { ok: true, user: user, token: createSession_(user) };
  }
  return { ok: false, error: 'Username atau password salah.' };
}

function createSession_(user) {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('sess_' + token, JSON.stringify(user), CONFIG.SESSION_TTL_SEC);
  return token;
}

function requireSession_(token) {
  if (!token) return null;
  var raw = CacheService.getScriptCache().get('sess_' + String(token).trim());
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function logoutToken_(token) {
  if (token) CacheService.getScriptCache().remove('sess_' + String(token).trim());
  return { ok: true };
}

function generateSalt_() {
  return Utilities.getUuid().replace(/-/g, '').substring(0, 24);
}

function hashPassword_(password, salt) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + password,
    Utilities.Charset.UTF_8
  );
  return bytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function normalizeUsername_(raw) {
  return String(raw || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
}

// =========================================================================
// KELOLA PENGGUNA (Admin Only)
// =========================================================================

function readPublicUsers_(ss) {
  return readSheetObjects_(ss.getSheetByName(CONFIG.SHEET_PENGGUNA)).map(function(r) {
    return {
      username: String(r['Username'] || '').trim(),
      nama: String(r['Nama_Lengkap'] || '').trim(),
      role: String(r['Role'] || 'guru').toLowerCase() === 'admin' ? 'admin' : 'guru',
      kelasAjar: String(r['Kelas_Ajar'] || '*').trim(),
      mapelAjar: String(r['Mapel_Ajar'] || '*').trim().toUpperCase(),
      aktif: String(r['Aktif'] || 'Ya').toLowerCase() !== 'tidak'
    };
  }).filter(function(u) { return u.username !== ''; });
}

function addUser_(ss, body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var username = normalizeUsername_(body.username);
    var nama = String(body.nama || '').trim();
    var password = String(body.password || '');
    var role = String(body.role || 'guru').toLowerCase() === 'admin' ? 'admin' : 'guru';
    if (username.length < 3 || nama.length < 2 || password.length < 6) {
      return { ok: false, error: 'Username (min 3), nama, dan password (min 6) wajib diisi.' };
    }
    var sh = getOrCreateSheet_(ss, CONFIG.SHEET_PENGGUNA);
    var existing = readPublicUsers_(ss);
    if (existing.some(function(u) { return normalizeUsername_(u.username) === username; })) {
      return { ok: false, error: 'Username "' + username + '" sudah terdaftar.' };
    }
    var salt = generateSalt_();
    var hash = hashPassword_(password, salt);
    var kelas = role === 'admin' ? '*' : String(body.kelasAjar || '*').trim() || '*';
    var mapel = role === 'admin' ? '*' : String(body.mapelAjar || '*').trim().toUpperCase() || '*';
    sh.appendRow([username, nama, role, kelas, mapel, salt, hash, 'Ya']);
    SpreadsheetApp.flush();
    return { ok: true, message: 'Akun berhasil ditambahkan.', users: readPublicUsers_(ss) };
  } finally {
    lock.releaseLock();
  }
}

function toggleUser_(ss, body, session) {
  var target = normalizeUsername_(body.username);
  if (target === session.username) return { ok: false, error: 'Tidak dapat menonaktifkan akun sendiri.' };
  var sh = ss.getSheetByName(CONFIG.SHEET_PENGGUNA);
  var rowIdx = findRowByCol1_(sh, target);
  if (rowIdx === -1) return { ok: false, error: 'Akun tidak ditemukan.' };
  var cur = String(sh.getRange(rowIdx, 8).getValue() || 'Ya').toLowerCase();
  sh.getRange(rowIdx, 8).setValue(cur === 'tidak' ? 'Ya' : 'Tidak');
  SpreadsheetApp.flush();
  return { ok: true, users: readPublicUsers_(ss) };
}

function resetUserPassword_(ss, body) {
  var target = normalizeUsername_(body.username);
  var newPass = String(body.newPassword || '');
  if (newPass.length < 6) return { ok: false, error: 'Password baru minimal 6 karakter.' };
  var sh = ss.getSheetByName(CONFIG.SHEET_PENGGUNA);
  var rowIdx = findRowByCol1_(sh, target);
  if (rowIdx === -1) return { ok: false, error: 'Akun tidak ditemukan.' };
  var salt = generateSalt_();
  sh.getRange(rowIdx, 6, 1, 2).setValues([[salt, hashPassword_(newPass, salt)]]);
  SpreadsheetApp.flush();
  return { ok: true, message: 'Password berhasil diperbarui.' };
}

function changePassword_(ss, body, session) {
  var currentPass = String(body.currentPassword || '');
  var newPass = String(body.newPassword || '');
  if (!currentPass) return { ok: false, error: 'Password saat ini wajib diisi.' };
  if (newPass.length < 6) return { ok: false, error: 'Password baru minimal 6 karakter.' };
  if (currentPass === newPass) return { ok: false, error: 'Password baru harus berbeda dari password saat ini.' };

  var sh = ss.getSheetByName(CONFIG.SHEET_PENGGUNA);
  var rowIdx = findRowByCol1_(sh, session.username);
  if (rowIdx === -1) return { ok: false, error: 'Akun tidak ditemukan.' };
  var vals = sh.getRange(rowIdx, 6, 1, 2).getValues()[0];
  var oldSalt = String(vals[0] || '');
  var oldHash = String(vals[1] || '');
  if (hashPassword_(currentPass, oldSalt) !== oldHash) {
    return { ok: false, error: 'Password saat ini tidak sesuai.' };
  }
  var newSalt = generateSalt_();
  sh.getRange(rowIdx, 6, 1, 2).setValues([[newSalt, hashPassword_(newPass, newSalt)]]);
  SpreadsheetApp.flush();
  return { ok: true, message: 'Password berhasil diperbarui.' };
}

function deleteUser_(ss, body, session) {
  var target = normalizeUsername_(body.username);
  if (target === session.username) return { ok: false, error: 'Tidak dapat menghapus akun sendiri.' };
  var sh = ss.getSheetByName(CONFIG.SHEET_PENGGUNA);
  var rowIdx = findRowByCol1_(sh, target);
  if (rowIdx === -1) return { ok: false, error: 'Akun tidak ditemukan.' };
  sh.deleteRow(rowIdx);
  SpreadsheetApp.flush();
  return { ok: true, users: readPublicUsers_(ss) };
}

// =========================================================================
// KELOLA MATA PELAJARAN — TAMBAH, EDIT, HAPUS (Admin Only)
// =========================================================================

function addMapel_(ss, body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var kode = String(body.kode || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
    var nama = String(body.nama || '').trim();
    var kelompok = String(body.kelompok || 'Umum').trim();
    var kkm = Number(body.kkm);
    if (!kode || !nama) return { ok: false, error: 'Kode dan Nama mapel wajib diisi.' };
    if (isNaN(kkm) || kkm < 0 || kkm > 100) kkm = CONFIG.KKM;

    var shMapel = getOrCreateSheet_(ss, CONFIG.SHEET_MAPEL);
    if (findRowByCol1_(shMapel, kode, true) !== -1) {
      return { ok: false, error: 'Kode mapel "' + kode + '" sudah digunakan.' };
    }
    shMapel.appendRow([kode, nama, kelompok, kkm, 'Ya']);

    // Sisipkan kolom baru sebelum kolom "Sakit" di setiap tab Semester_1..6
    CONFIG.SEMESTERS.forEach(function(sem) {
      var sh = ss.getSheetByName('Semester_' + sem);
      if (!sh) return;
      var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
      var sakitIdx = headers.map(function(h) { return String(h).trim().toUpperCase(); }).indexOf('SAKIT');
      var insertAt = sakitIdx >= 0 ? sakitIdx + 1 : 5;
      sh.insertColumnBefore(insertAt);
      sh.getRange(1, insertAt).setValue(kode).setFontWeight('bold').setBackground('#0F172A').setFontColor('#FFFFFF');
    });

    var activeCount = readSubjects_(ss).filter(function(m) { return m.aktif; }).length;
    CONFIG.SEMESTERS.forEach(function(sem) {
      var sh = ss.getSheetByName('Semester_' + sem);
      if (sh) applySemesterFormulas_(sh, activeCount);
    });
    rebuildRekapFormulas_(ss, activeCount);
    SpreadsheetApp.flush();
    return { ok: true, message: 'Mapel ' + kode + ' ditambahkan.', mapel: readSubjects_(ss) };
  } finally {
    lock.releaseLock();
  }
}

function updateMapel_(ss, body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var origKode = String(body.originalKode || '').trim().toUpperCase();
    var newKode = String(body.kode || origKode).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
    var nama = String(body.nama || '').trim();
    var kelompok = String(body.kelompok || 'Umum').trim();
    var kkm = Number(body.kkm);
    var aktif = body.aktif === false ? 'Tidak' : 'Ya';
    if (!origKode || !newKode || !nama) return { ok: false, error: 'Kode dan Nama mapel wajib diisi.' };
    if (isNaN(kkm) || kkm < 0 || kkm > 100) kkm = CONFIG.KKM;

    var shMapel = ss.getSheetByName(CONFIG.SHEET_MAPEL);
    var rowIdx = findRowByCol1_(shMapel, origKode, true);
    if (rowIdx === -1) return { ok: false, error: 'Mapel "' + origKode + '" tidak ditemukan.' };
    if (newKode !== origKode && findRowByCol1_(shMapel, newKode, true) !== -1) {
      return { ok: false, error: 'Kode "' + newKode + '" sudah dipakai mapel lain.' };
    }
    shMapel.getRange(rowIdx, 1, 1, 5).setValues([[newKode, nama, kelompok, kkm, aktif]]);

    // Ubah header kolom jika kode diganti agar nilai lama tetap terjaga
    if (newKode !== origKode) {
      CONFIG.SEMESTERS.forEach(function(sem) {
        var sh = ss.getSheetByName('Semester_' + sem);
        if (!sh) return;
        var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
        for (var c = 0; c < headers.length; c++) {
          if (String(headers[c]).trim().toUpperCase() === origKode) {
            sh.getRange(1, c + 1).setValue(newKode);
            break;
          }
        }
      });
    }
    SpreadsheetApp.flush();
    return { ok: true, message: 'Mapel ' + newKode + ' diperbarui.', mapel: readSubjects_(ss) };
  } finally {
    lock.releaseLock();
  }
}

function deleteMapel_(ss, body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var kode = String(body.kode || '').trim().toUpperCase();
    var shMapel = ss.getSheetByName(CONFIG.SHEET_MAPEL);
    var subjects = readSubjects_(ss);
    if (subjects.length <= 1) return { ok: false, error: 'Minimal harus tersisa 1 mata pelajaran.' };

    var rowIdx = findRowByCol1_(shMapel, kode, true);
    if (rowIdx === -1) return { ok: false, error: 'Mapel "' + kode + '" tidak ditemukan.' };
    shMapel.deleteRow(rowIdx);

    // Hapus kolom mapel pada setiap tab Semester_1..6
    CONFIG.SEMESTERS.forEach(function(sem) {
      var sh = ss.getSheetByName('Semester_' + sem);
      if (!sh) return;
      var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
      for (var c = 0; c < headers.length; c++) {
        if (String(headers[c]).trim().toUpperCase() === kode) {
          sh.deleteColumn(c + 1);
          break;
        }
      }
    });

    var remainingCount = readSubjects_(ss).length;
    CONFIG.SEMESTERS.forEach(function(sem) {
      var sh = ss.getSheetByName('Semester_' + sem);
      if (sh) applySemesterFormulas_(sh, remainingCount);
    });
    rebuildRekapFormulas_(ss, remainingCount);
    SpreadsheetApp.flush();
    return { ok: true, message: 'Mapel ' + kode + ' dihapus.', mapel: readSubjects_(ss) };
  } finally {
    lock.releaseLock();
  }
}

// =========================================================================
// BACA & SIMPAN NILAI
// =========================================================================

function buildAllData_(ss, session) {
  var semesters = {};
  CONFIG.SEMESTERS.forEach(function(sem) {
    semesters[String(sem)] = readSemester_(ss, sem);
  });
  return {
    ok: true,
    user: session,
    updatedAt: new Date().toISOString(),
    mapel: readSubjects_(ss),
    siswa: readStudents_(ss),
    semesters: semesters
  };
}

function saveGrade_(ss, body, session) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sem = Number(body.semester);
    var nis = String(body.nis || '').trim();
    if (!sem || sem < 1 || sem > 6 || !nis) {
      return { ok: false, error: 'Semester (1–6) dan NIS wajib diisi.' };
    }

    var sh = ss.getSheetByName('Semester_' + sem);
    if (!sh) return { ok: false, error: 'Sheet Semester_' + sem + ' tidak ditemukan.' };

    // Batasi kelas jika guru ditugaskan pada kelas tertentu
    if (session.role === 'guru' && session.kelasAjar && session.kelasAjar !== '*') {
      if (body.kelas && String(body.kelas).trim() !== session.kelasAjar) {
        return { ok: false, error: 'Anda hanya dapat mengubah nilai kelas ' + session.kelasAjar + '.' };
      }
    }

    var allowedMapel = (session.role === 'guru' && session.mapelAjar && session.mapelAjar !== '*')
      ? session.mapelAjar.split(',').map(function(m) { return m.trim().toUpperCase(); })
      : null;

    var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    var colMap = {};
    headers.forEach(function(h, idx) { colMap[String(h).trim().toUpperCase()] = idx + 1; });

    var targetRow = findRowByCol1_(sh, nis);
    if (targetRow === -1) {
      targetRow = sh.getLastRow() + 1;
      sh.getRange(targetRow, 1).setValue(nis);
      if (body.nama && colMap['NAMA_SISWA']) sh.getRange(targetRow, colMap['NAMA_SISWA']).setValue(body.nama);
      if (body.kelas && colMap['KELAS']) sh.getRange(targetRow, colMap['KELAS']).setValue(body.kelas);
    }

    if (body.scores && typeof body.scores === 'object') {
      Object.keys(body.scores).forEach(function(kode) {
        var upper = kode.trim().toUpperCase();
        if (allowedMapel && allowedMapel.indexOf(upper) === -1) return;
        var col = colMap[upper];
        if (col) {
          var v = body.scores[kode];
          sh.getRange(targetRow, col).setValue(v === null || v === '' ? '' : Number(v));
        }
      });
    }

    if (body.attendance && typeof body.attendance === 'object') {
      if (colMap['SAKIT']) sh.getRange(targetRow, colMap['SAKIT']).setValue(Number(body.attendance.sakit || 0));
      if (colMap['IZIN']) sh.getRange(targetRow, colMap['IZIN']).setValue(Number(body.attendance.izin || 0));
      if (colMap['ALFA']) sh.getRange(targetRow, colMap['ALFA']).setValue(Number(body.attendance.alfa || 0));
    }

    if (body.catatan !== undefined && colMap['CATATAN']) {
      sh.getRange(targetRow, colMap['CATATAN']).setValue(String(body.catatan || ''));
    }

    SpreadsheetApp.flush();
    return { ok: true, message: 'Nilai tersimpan ke Semester_' + sem + '.' };
  } finally {
    lock.releaseLock();
  }
}

// =========================================================================
// HELPER RUMUS & TABEL
// =========================================================================

function applySemesterFormulas_(sh, mapelCount) {
  var firstSubjCol = 5;
  var lastSubjCol = firstSubjCol + mapelCount - 1;
  var colStart = columnToLetter_(firstSubjCol);
  var colEnd = columnToLetter_(lastSubjCol);
  var sumColIdx = lastSubjCol + 4;
  var avgColIdx = lastSubjCol + 5;
  var avgCol = columnToLetter_(avgColIdx);

  var rumusBaris = [];
  for (var r = 2; r <= 60; r++) {
    rumusBaris.push([
      '=IF(COUNT(' + colStart + r + ':' + colEnd + r + ')=0,"",SUM(' + colStart + r + ':' + colEnd + r + '))',
      '=IFERROR(AVERAGE(' + colStart + r + ':' + colEnd + r + '),"")',
      '=IF(' + avgCol + r + '="","",RANK(' + avgCol + r + ',$' + avgCol + '$2:$' + avgCol + '$60,0))',
      '=IF(' + avgCol + r + '="","",IF(' + avgCol + r + '>=88,"A",IF(' + avgCol + r + '>=78,"B",IF(' + avgCol + r + '>=Pengaturan!$B$7,"C","D"))))'
    ]);
  }
  sh.getRange(2, sumColIdx, rumusBaris.length, 4).setFormulas(rumusBaris);

  var scoreRange = sh.getRange(2, firstSubjCol, 59, mapelCount);
  var rule = SpreadsheetApp.newConditionalFormatRule()
    .whenNumberLessThan(CONFIG.KKM)
    .setBackground('#FEE2E2')
    .setFontColor('#991B1B')
    .setRanges([scoreRange])
    .build();
  sh.setConditionalFormatRules([rule]);
}

function rebuildRekapFormulas_(ss, mapelCount) {
  var shRekap = getOrCreateSheet_(ss, CONFIG.SHEET_REKAP);
  var avgColIdx = 4 + mapelCount + 5;
  var avgCol = columnToLetter_(avgColIdx);

  var headers = [
    'NIS', 'NISN', 'Nama_Siswa', 'Kelas',
    'Sem_I', 'Sem_II', 'Sem_III', 'Sem_IV', 'Sem_V', 'Sem_VI',
    'Rata_Rata_Akhir', 'Peringkat', 'Predikat', 'Status'
  ];
  shRekap.getRange(1, 1, 1, headers.length).setValues([headers]);
  styleHeader_(shRekap, headers.length);

  var rows = [];
  for (var row = 2; row <= 60; row++) {
    rows.push([
      '=IF(Siswa!A' + row + '="","",Siswa!A' + row + ')',
      '=IF(Siswa!B' + row + '="","",Siswa!B' + row + ')',
      '=IF(Siswa!C' + row + '="","",Siswa!C' + row + ')',
      '=IF(Siswa!E' + row + '="","",Siswa!E' + row + ')',
      '=IFERROR(VLOOKUP($A' + row + ',Semester_1!$A:$' + avgCol + ',' + avgColIdx + ',FALSE),"")',
      '=IFERROR(VLOOKUP($A' + row + ',Semester_2!$A:$' + avgCol + ',' + avgColIdx + ',FALSE),"")',
      '=IFERROR(VLOOKUP($A' + row + ',Semester_3!$A:$' + avgCol + ',' + avgColIdx + ',FALSE),"")',
      '=IFERROR(VLOOKUP($A' + row + ',Semester_4!$A:$' + avgCol + ',' + avgColIdx + ',FALSE),"")',
      '=IFERROR(VLOOKUP($A' + row + ',Semester_5!$A:$' + avgCol + ',' + avgColIdx + ',FALSE),"")',
      '=IFERROR(VLOOKUP($A' + row + ',Semester_6!$A:$' + avgCol + ',' + avgColIdx + ',FALSE),"")',
      '=IFERROR(AVERAGE(E' + row + ':J' + row + '),"")',
      '=IF(K' + row + '="","",RANK(K' + row + ',$K$2:$K$60,0))',
      '=IF(K' + row + '="","",IF(K' + row + '>=88,"A",IF(K' + row + '>=78,"B",IF(K' + row + '>=Pengaturan!$B$7,"C","D"))))',
      '=IF(K' + row + '="","Belum Ada Nilai",IF(K' + row + '>=Pengaturan!$B$7,"Tuntas","Perlu Remedial"))'
    ]);
  }
  shRekap.getRange(2, 1, rows.length, headers.length).setFormulas(rows);
  shRekap.getRange(2, 5, rows.length, 7).setNumberFormat('0.00');
}

function readSubjects_(ss) {
  return readSheetObjects_(ss.getSheetByName(CONFIG.SHEET_MAPEL)).map(function(r) {
    return {
      kode: String(r['Kode'] || '').trim().toUpperCase(),
      nama: String(r['Nama_Mapel'] || r['Kode'] || '').trim(),
      kelompok: String(r['Kelompok'] || 'Umum').trim(),
      kkm: Number(r['KKM'] || CONFIG.KKM),
      aktif: String(r['Aktif'] || 'Ya').toLowerCase() !== 'tidak'
    };
  }).filter(function(m) { return m.kode !== ''; });
}

function readStudents_(ss) {
  return readSheetObjects_(ss.getSheetByName(CONFIG.SHEET_SISWA)).map(function(r) {
    return {
      nis: String(r['NIS'] || '').trim(),
      nisn: String(r['NISN'] || '').trim(),
      nama: String(r['Nama_Siswa'] || '').trim(),
      jenisKelamin: String(r['JK'] || 'L').toUpperCase().indexOf('P') === 0 ? 'P' : 'L',
      kelas: String(r['Kelas'] || '-').trim(),
      status: String(r['Status'] || 'Aktif').trim()
    };
  }).filter(function(s) { return s.nis !== ''; });
}

function readSemester_(ss, sem) {
  var rows = readSheetObjects_(ss.getSheetByName('Semester_' + sem));
  var skip = {
    NIS: true, NISN: true, NAMA_SISWA: true, KELAS: true,
    SAKIT: true, IZIN: true, ALFA: true,
    JUMLAH: true, RATA_RATA: true, PERINGKAT: true, PREDIKAT: true, CATATAN: true
  };
  return rows.filter(function(r) { return String(r['NIS'] || '').trim() !== ''; }).map(function(r) {
    var scores = {};
    Object.keys(r).forEach(function(k) {
      var upper = k.toUpperCase();
      if (!skip[upper]) scores[upper] = (r[k] === '' || r[k] === null) ? null : Number(r[k]);
    });
    return {
      nis: String(r['NIS']).trim(),
      nisn: String(r['NISN'] || '').trim(),
      nama: String(r['Nama_Siswa'] || '').trim(),
      kelas: String(r['Kelas'] || '').trim(),
      scores: scores,
      attendance: {
        sakit: Number(r['Sakit'] || 0),
        izin: Number(r['Izin'] || 0),
        alfa: Number(r['Alfa'] || 0)
      },
      catatan: String(r['Catatan'] || '')
    };
  });
}

function readSheetObjects_(sh) {
  if (!sh) return [];
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];
  var values = sh.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function(h) { return String(h).trim(); });
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (row.every(function(c) { return c === '' || c === null; })) continue;
    var obj = {};
    headers.forEach(function(h, idx) { if (h) obj[h] = row[idx]; });
    out.push(obj);
  }
  return out;
}

function findRowByCol1_(sh, key, uppercase) {
  if (!sh || sh.getLastRow() < 2) return -1;
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  var target = uppercase ? String(key).trim().toUpperCase() : String(key).trim();
  for (var i = 0; i < vals.length; i++) {
    var cell = uppercase ? String(vals[i][0]).trim().toUpperCase() : String(vals[i][0]).trim();
    if (cell === target) return i + 2;
  }
  return -1;
}

function getOrCreateSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function styleHeader_(sh, colCount) {
  sh.getRange(1, 1, 1, colCount).setFontWeight('bold').setBackground('#0F172A').setFontColor('#FFFFFF');
  sh.setFrozenRows(1);
}

function columnToLetter_(column) {
  var temp, letter = '';
  while (column > 0) {
    temp = (column - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    column = (column - temp - 1) / 26;
  }
  return letter;
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
`;
}
