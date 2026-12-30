import { useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Check, Copy, Download, FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import { SchoolConfig, Subject } from '../types/grades';
import { buildSheetSchemaTabs, generateTemplateCsvForTab } from '../utils/appsScriptGenerator';
import { downloadTextFile } from '../utils/gradeCalculations';
import { readLogoFileAsDataUrl, sanitizeLogoUrl } from '../utils/logoHelper';
import { SchoolLogo } from './SchoolLogo';

interface SheetSchemaViewProps {
  config: SchoolConfig;
  subjects: Subject[];
  downloadingExcel?: boolean;
  onDownloadExcel: () => void;
  onUpdateConfig: (next: SchoolConfig) => void;
  onManageSubjects: () => void;
}

export function SheetSchemaView({
  config,
  subjects,
  downloadingExcel = false,
  onDownloadExcel,
  onUpdateConfig,
  onManageSubjects,
}: SheetSchemaViewProps) {
  const tabs = buildSheetSchemaTabs(subjects, config.kkm);
  const [selectedTab, setSelectedTab] = useState<string>('Semester_1..6');
  const [copiedFormula, setCopiedFormula] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoUrlInput, setLogoUrlInput] = useState<string>(
    config.logoUrl && !config.logoUrl.startsWith('data:') ? config.logoUrl : ''
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    try {
      const dataUrl = await readLogoFileAsDataUrl(file);
      if (!dataUrl) {
        throw new Error('File gambar tidak valid.');
      }
      setLogoUrlInput('');
      onUpdateConfig({ ...config, logoUrl: dataUrl });
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Gagal memuat file logo.');
    }
  };

  const handleApplyLogoUrl = () => {
    setLogoError(null);
    const trimmed = logoUrlInput.trim();
    if (!trimmed) {
      onUpdateConfig({ ...config, logoUrl: '' });
      return;
    }
    const safe = sanitizeLogoUrl(trimmed);
    if (!safe) {
      setLogoError('Masukkan URL gambar yang valid (diawali https:// atau http://).');
      return;
    }
    onUpdateConfig({ ...config, logoUrl: safe });
  };

  const handleRemoveLogo = () => {
    setLogoError(null);
    setLogoUrlInput('');
    onUpdateConfig({ ...config, logoUrl: '' });
  };

  const activeSchema = tabs.find((t) => t.tabName === selectedTab) ?? tabs[0];

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFormula(id);
      setTimeout(() => setCopiedFormula(null), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadTemplate = (tabName: string) => {
    const fileKey = tabName === 'Semester_1..6' ? 'Semester_1' : tabName;
    const csv = generateTemplateCsvForTab(fileKey, subjects, config);
    downloadTextFile(`Template_${fileKey}.csv`, csv);
  };

  return (
    <div className="space-y-6">
      {/* Architecture overview strip */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Arsitektur Workbook Google Sheet
            </h2>
            <p className="text-sm text-slate-500 mt-1 max-w-2xl">
              Gunakan 1 file Google Sheet dengan 10 tab berikut agar rumus rata-rata lintas
              semester I–VI dan endpoint Google Apps Script berjalan otomatis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={onDownloadExcel}
              disabled={downloadingExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {downloadingExcel ? 'Menyiapkan .xlsx...' : 'Unduh Template Excel (.xlsx)'}
            </button>
            <button
              onClick={() => handleDownloadTemplate(activeSchema.tabName)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              CSV {activeSchema.tabName === 'Semester_1..6' ? 'Semester_1' : activeSchema.tabName}
            </button>
          </div>
        </div>

        {/* Relationship flow diagram (clean inline blocks) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 py-5 border-b border-slate-100 text-xs">
          <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200">
            <div className="font-mono font-semibold text-slate-900">1. Pengaturan</div>
            <div className="text-slate-500 mt-1">Identitas sekolah, tahun ajaran, dan batas KKM global.</div>
          </div>
          <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200">
            <div className="font-mono font-semibold text-slate-900">2. Siswa & Mapel</div>
            <div className="text-slate-500 mt-1">Master data NIS sebagai kunci unik dan daftar kode mapel.</div>
          </div>
          <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200">
            <div className="font-mono font-semibold text-sky-800">3. Semester_1 s.d. 6</div>
            <div className="text-slate-500 mt-1">Input nilai mapel, absensi (S/I/A), rumus rata-rata & ranking.</div>
          </div>
          <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200">
            <div className="font-mono font-semibold text-emerald-800">4. Rekap_Akhir</div>
            <div className="text-slate-500 mt-1">Gabungan otomatis VLOOKUP dari Semester I sampai VI.</div>
          </div>
        </div>

        {/* Tab selector */}
        <div className="flex flex-wrap items-center gap-1 pt-5 pb-4">
          {tabs.map((tab) => {
            const active = tab.tabName === activeSchema.tabName;
            return (
              <button
                key={tab.tabName}
                onClick={() => setSelectedTab(tab.tabName)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap font-mono ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                }`}
              >
                {tab.tabName}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-600 mb-4">{activeSchema.deskripsi}</p>

        {/* Columns table */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-3 w-14">Kolom</th>
                <th className="py-2.5 px-3">Header (Baris 1)</th>
                <th className="py-2.5 px-3">Tipe</th>
                <th className="py-2.5 px-3">Contoh</th>
                <th className="py-2.5 px-3">Rumus Google Sheet / Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {activeSchema.columns.map((col, idx) => (
                <tr key={`${col.kolom}-${col.header}`} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-mono font-semibold text-slate-500">{col.kolom}</td>
                  <td className="py-2.5 px-3 font-mono font-medium text-slate-900 whitespace-nowrap">
                    {col.header}
                    {col.wajib && <span className="text-rose-600 ml-1" title="Wajib">*</span>}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{col.tipe}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">{col.contoh}</td>
                  <td className="py-2.5 px-3">
                    {col.rumus ? (
                      <div className="flex items-start gap-2">
                        <code className="font-mono text-[11px] bg-slate-100 text-slate-800 px-2 py-1 rounded break-all flex-1">
                          {col.rumus}
                        </code>
                        <button
                          onClick={() => handleCopy(col.rumus ?? '', `${activeSchema.tabName}-${idx}`)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded bg-white shrink-0"
                          title="Salin rumus"
                        >
                          {copiedFormula === `${activeSchema.tabName}-${idx}` ? (
                            <Check className="w-3 h-3 text-emerald-700" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-500">{col.keterangan}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-500 mt-3">
          Catatan locale Google Sheet: jika spreadsheet menggunakan pengaturan bahasa Inggris (United
          States), ganti tanda titik koma (<code className="font-mono">;</code>) pada rumus menjadi
          koma (<code className="font-mono">,</code>). Skrip <code className="font-mono">setupStrukturSheet()</code> otomatis menggunakan format koma standar Apps Script.
        </p>
      </div>

      {/* School metadata & KKM config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Identitas Sekolah, Logo & KKM
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Logo tampil di halaman login, header aplikasi, dan kop cetak.
            </p>
          </div>

          {/* School logo uploader & URL */}
          <div className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex items-center gap-3.5">
              <SchoolLogo logoUrl={config.logoUrl} schoolName={config.namaSekolah} size="lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="text-xs font-medium text-slate-800">Logo Sekolah</div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Unggah Logo
                  </button>
                  {config.logoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-md hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  PNG, JPG, WebP, atau GIF (maks. 1,5 MB).
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={logoUrlInput}
                onChange={(e) => setLogoUrlInput(e.target.value)}
                placeholder="Atau tempel URL logo (https://...)"
                className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
              />
              <button
                type="button"
                onClick={handleApplyLogoUrl}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap"
              >
                Terapkan URL
              </button>
            </div>

            {logoError && (
              <div className="flex items-start gap-1.5 text-[11px] text-rose-700">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{logoError}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <label className="sm:col-span-2 block">
              <span className="font-medium text-slate-700">Nama Sekolah</span>
              <input
                type="text"
                value={config.namaSekolah}
                onChange={(e) => onUpdateConfig({ ...config, namaSekolah: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md text-sm text-slate-900"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Tahun Ajaran</span>
              <input
                type="text"
                value={config.tahunAjaran}
                onChange={(e) => onUpdateConfig({ ...config, tahunAjaran: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md text-sm text-slate-900 font-mono"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Kelas / Rombel Default</span>
              <input
                type="text"
                value={config.kelasDefault}
                onChange={(e) => onUpdateConfig({ ...config, kelasDefault: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md text-sm text-slate-900"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Nama Wali Kelas</span>
              <input
                type="text"
                value={config.waliKelas}
                onChange={(e) => onUpdateConfig({ ...config, waliKelas: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md text-sm text-slate-900"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">NIP Wali Kelas</span>
              <input
                type="text"
                value={config.nipWaliKelas}
                onChange={(e) => onUpdateConfig({ ...config, nipWaliKelas: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md text-sm text-slate-900 font-mono"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">KKM Global (0–100)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={config.kkm}
                onChange={(e) =>
                  onUpdateConfig({
                    ...config,
                    kkm: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md text-sm text-slate-900 font-mono tabular-nums"
              />
            </label>
          </div>
        </div>

        {/* Subject list summary with link to full SubjectManager */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Daftar Mata Pelajaran ({subjects.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola tambah, edit kode/nama/KKM, status aktif, dan hapus mapel.
                </p>
              </div>
              <button
                type="button"
                onClick={onManageSubjects}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Kelola Mapel
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-md divide-y divide-slate-100">
              {subjects.map((s) => (
                <div key={s.kode} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-semibold text-slate-900">{s.kode}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className={s.aktif ? 'text-slate-700' : 'text-slate-400 line-through'}>
                      {s.nama}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap shrink-0">
                    KKM {s.kkm} · {s.aktif ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Perubahan mata pelajaran langsung memperbarui rumus pada tab <code className="font-mono">Semester_1..6</code>, template Excel, dan <code className="font-mono">Code.gs</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
