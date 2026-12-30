import { useMemo, useState } from 'react';
import { Check, Copy, Download, ArrowRight } from 'lucide-react';
import { SchoolConfig, Subject } from '../types/grades';
import { generateAppsScriptCode } from '../utils/appsScriptGenerator';
import { downloadTextFile } from '../utils/gradeCalculations';

interface AppsScriptViewProps {
  config: SchoolConfig;
  subjects: Subject[];
  onGoToConnection: () => void;
}

export function AppsScriptView({ config, subjects, onGoToConnection }: AppsScriptViewProps) {
  const code = useMemo(() => generateAppsScriptCode(config, subjects), [config, subjects]);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownload = () => {
    downloadTextFile('Code.gs', code, 'text/plain;charset=utf-8;');
  };

  return (
    <div className="space-y-6">
      {/* 4-step deployment checklist */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Panduan Pemasangan Google Apps Script
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Kode di bawah sudah disesuaikan dengan {subjects.filter((s) => s.aktif).length} mata
              pelajaran aktif dan KKM {config.kkm}.
            </p>
          </div>
          <button
            onClick={onGoToConnection}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 transition-colors whitespace-nowrap"
          >
            Lanjut ke Koneksi Data
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div className="p-4 rounded-md border border-slate-200 bg-slate-50/60">
            <div className="font-semibold text-slate-900">01. Buka Editor Script</div>
            <p className="text-slate-600 mt-1.5 leading-relaxed">
              Buat Google Sheet kosong, lalu pilih menu <strong>Ekstensi</strong> →{' '}
              <strong>Apps Script</strong>.
            </p>
          </div>
          <div className="p-4 rounded-md border border-slate-200 bg-slate-50/60">
            <div className="font-semibold text-slate-900">02. Buat Struktur Tab</div>
            <p className="text-slate-600 mt-1.5 leading-relaxed">
              Tempel kode <code className="font-mono">Code.gs</code>, simpan, lalu jalankan fungsi{' '}
              <code className="font-mono">setupStrukturSheet</code> satu kali.
            </p>
          </div>
          <div className="p-4 rounded-md border border-slate-200 bg-slate-50/60">
            <div className="font-semibold text-slate-900">03. Terapkan Aplikasi Web</div>
            <p className="text-slate-600 mt-1.5 leading-relaxed">
              Klik <strong>Terapkan</strong> → <strong>Deployment baru</strong> → jenis{' '}
              <strong>Aplikasi Web</strong>. Atur akses ke <strong>Siapa saja</strong>.
            </p>
          </div>
          <div className="p-4 rounded-md border border-slate-200 bg-slate-50/60">
            <div className="font-semibold text-slate-900">04. Hubungkan URL</div>
            <p className="text-slate-600 mt-1.5 leading-relaxed">
              Salin URL berakhiran <code className="font-mono">/exec</code> dan tempel pada halaman{' '}
              <strong>Koneksi Data</strong>.
            </p>
          </div>
        </div>
      </div>

      {/* API contract summary */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Daftar Endpoint API di dalam Code.gs
        </h3>
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <th className="py-2.5 px-3 w-20">Metode</th>
                <th className="py-2.5 px-3">Query / Payload</th>
                <th className="py-2.5 px-3">Fungsi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold text-sky-700">GET</td>
                <td className="py-2.5 px-3 font-mono text-slate-800">?action=all</td>
                <td className="py-2.5 px-3 text-slate-600">Mengambil data mapel, siswa, dan seluruh nilai Semester I–VI sekaligus</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold text-sky-700">GET</td>
                <td className="py-2.5 px-3 font-mono text-slate-800">?action=semester&amp;s=1</td>
                <td className="py-2.5 px-3 text-slate-600">Mengambil nilai untuk satu semester (ganti s dengan angka 1–6)</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold text-sky-700">GET</td>
                <td className="py-2.5 px-3 font-mono text-slate-800">?action=rekap</td>
                <td className="py-2.5 px-3 text-slate-600">Mengambil baris ringkasan dari tab Rekap_Akhir</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700">POST</td>
                <td className="py-2.5 px-3 font-mono text-slate-800">{`{ semester, nis, scores, attendance, catatan }`}</td>
                <td className="py-2.5 px-3 text-slate-600">Menyimpan atau memperbarui baris nilai siswa langsung ke tab Semester_X</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Code viewer */}
      <div className="bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono text-xs text-slate-300">
            Code.gs · {code.split('\n').length} baris
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 bg-slate-800 border border-slate-700 rounded-md hover:bg-slate-700 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Tersalin' : 'Salin Kode'}
            </button>
            <button
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-950 bg-white rounded-md hover:bg-slate-100 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Code.gs
            </button>
          </div>
        </div>
        <pre className="p-4 overflow-x-auto max-h-[560px] text-[12px] leading-relaxed font-mono text-slate-200 select-all">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}
