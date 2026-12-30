import { useState, useRef } from 'react';
import {
  RefreshCw,
  Upload,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Link2,
} from 'lucide-react';
import {
  GradeDatabase,
  ROMAN_SEMESTER,
  SEMESTER_NUMBERS,
  SchoolConfig,
  SemesterNumber,
} from '../types/grades';

interface ConnectionViewProps {
  config: SchoolConfig;
  db: GradeDatabase;
  syncing: boolean;
  syncError: string | null;
  syncSuccess: string | null;
  onUpdateConfig: (next: SchoolConfig) => void;
  onFetchAppsScript: (url: string) => Promise<void>;
  onFetchSheetCsv: (url: string, target: 'rekap' | SemesterNumber) => Promise<void>;
  onImportLocalCsv: (csvText: string, target: 'rekap' | SemesterNumber) => void;
  onLoadSample: () => void;
  onClearData: () => void;
}

export function ConnectionView({
  config,
  db,
  syncing,
  syncError,
  syncSuccess,
  onUpdateConfig,
  onFetchAppsScript,
  onFetchSheetCsv,
  onImportLocalCsv,
  onLoadSample,
  onClearData,
}: ConnectionViewProps) {
  const [csvTarget, setCsvTarget] = useState<'rekap' | SemesterNumber>('rekap');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      onImportLocalCsv(content, csvTarget);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Feedback notices */}
      {syncError && (
        <div className="flex items-start gap-2.5 p-4 border border-rose-200 bg-rose-50 text-rose-900 rounded-lg text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
          <div className="space-y-1">
            <div className="font-semibold">Sinkronisasi Gagal</div>
            <p className="leading-relaxed">{syncError}</p>
          </div>
        </div>
      )}

      {syncSuccess && (
        <div className="flex items-start gap-2.5 p-4 border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-lg text-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
          <div className="font-medium">{syncSuccess}</div>
        </div>
      )}

      {/* Current data source summary */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500">Sumber Data Aktif</div>
          <div className="text-base font-semibold text-slate-900 mt-0.5">
            {db.sourceLabel}
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums mt-1">
            {db.students.length} siswa · {db.subjects.filter((s) => s.aktif).length} mapel aktif
            {db.lastSyncedAt
              ? ` · Diperbarui ${new Date(db.lastSyncedAt).toLocaleString('id-ID')}`
              : ''}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onLoadSample}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
          >
            Muat Data Contoh
          </button>
          {db.students.length > 0 && (
            <button
              type="button"
              onClick={onClearData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-md hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Kosongkan Data
            </button>
          )}
        </div>
      </div>

      {/* Method 1: Google Apps Script Web App */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              1. Koneksi Google Apps Script Web App (Direkomendasikan)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Menarik data Siswa, Mapel, dan seluruh tab Semester_1 s.d. Semester_6 sekaligus dalam
              satu panggilan JSON. Mendukung simpan balik (doPost) langsung ke Google Sheet.
            </p>
          </div>
        </div>

        <label className="block">
          <span className="text-xs font-medium text-slate-700">
            URL Deployment Aplikasi Web (berakhiran /exec)
          </span>
          <input
            type="url"
            value={config.gasUrl}
            onChange={(e) => onUpdateConfig({ ...config, gasUrl: e.target.value })}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-600/20"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config.enableWriteBack}
              onChange={(e) => onUpdateConfig({ ...config, enableWriteBack: e.target.checked })}
              className="rounded border-slate-300 text-slate-900 focus:ring-sky-600"
            />
            Aktifkan tombol simpan balik (doPost) ke Google Sheet saat mengedit nilai
          </label>
          <button
            type="button"
            disabled={syncing || !config.gasUrl.trim()}
            onClick={() => onFetchAppsScript(config.gasUrl.trim())}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Menarik Data...' : 'Tarik Data dari Apps Script'}
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-700">Jika muncul pesan error akses:</div>
          <p>
            Pastikan pada Apps Script saat melakukan <strong>Deploy → Deployment baru</strong>,
            pilihan <em>Jalankan sebagai</em> disetel ke <strong>Saya</strong> dan{' '}
            <em>Yang memiliki akses</em> disetel ke <strong>Siapa saja</strong> (Anyone).
          </p>
        </div>
      </div>

      {/* Method 2: Published Google Sheet CSV & Local CSV */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            2. Impor Google Sheet CSV Publik / File Lokal
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Alternatif tanpa Apps Script: publikasikan salah satu tab lewat{' '}
            <strong>File → Bagikan → Publikasikan ke web</strong> (format CSV), atau unggah file{' '}
            <code className="font-mono">.csv</code> langsung.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <label className="md:col-span-4 block">
            <span className="text-xs font-medium text-slate-700">Target Tab Tujuan</span>
            <select
              value={csvTarget}
              onChange={(e) => {
                const v = e.target.value;
                setCsvTarget(v === 'rekap' ? 'rekap' : (Number(v) as SemesterNumber));
              }}
              className="mt-1.5 w-full px-3 py-2.5 text-sm border border-slate-200 rounded-md bg-white"
            >
              <option value="rekap">Rekap_Akhir (Kolom Sem_I s.d. Sem_VI)</option>
              {SEMESTER_NUMBERS.map((sem) => (
                <option key={sem} value={sem}>
                  Semester {ROMAN_SEMESTER[sem]} (Detail Nilai Mapel)
                </option>
              ))}
            </select>
          </label>
          <label className="md:col-span-8 block">
            <span className="text-xs font-medium text-slate-700">
              URL CSV Google Sheet (docs.google.com/spreadsheets/...)
            </span>
            <input
              type="url"
              value={config.sheetCsvUrl}
              onChange={(e) => onUpdateConfig({ ...config, sheetCsvUrl: e.target.value })}
              placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-md"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={syncing || !config.sheetCsvUrl.trim()}
            onClick={() => onFetchSheetCsv(config.sheetCsvUrl.trim(), csvTarget)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            <Link2 className="w-3.5 h-3.5" />
            {syncing ? 'Memuat CSV...' : 'Ambil CSV Google Sheet'}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Unggah File .csv Lokal
          </button>
        </div>
      </div>
    </div>
  );
}
