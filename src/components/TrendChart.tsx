import { useState } from 'react';
import { formatScore } from '../utils/gradeCalculations';
import { SemesterNumber } from '../types/grades';

export interface TrendPoint {
  semester: SemesterNumber;
  roman: string;
  average: number | null;
  studentCount: number;
}

interface TrendChartProps {
  data: TrendPoint[];
  kkm: number;
  activeSemester?: SemesterNumber;
  onSelectSemester?: (sem: SemesterNumber) => void;
}

export function TrendChart({ data, kkm, activeSemester, onSelectSemester }: TrendChartProps) {
  const [hovered, setHovered] = useState<SemesterNumber | null>(null);

  const width = 680;
  const height = 220;
  const padLeft = 44;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 38;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const minY = 50;
  const maxY = 100;
  const yTicks = [50, 60, 70, 80, 90, 100];

  const getY = (val: number) => {
    const clamped = Math.max(minY, Math.min(maxY, val));
    return padTop + chartH - ((clamped - minY) / (maxY - minY)) * chartH;
  };

  const slotW = chartW / data.length;
  const barW = Math.min(48, slotW * 0.46);
  const kkmY = getY(kkm);

  const points = data
    .map((d, idx) => {
      if (d.average === null) return null;
      return {
        x: padLeft + idx * slotW + slotW / 2,
        y: getY(d.average),
        val: d.average,
        sem: d.semester,
      };
    })
    .filter((p): p is { x: number; y: number; val: number; sem: SemesterNumber } => p !== null);

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');
  const hoveredPoint = hovered !== null ? data.find((d) => d.semester === hovered) : null;

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Perkembangan Rata-rata Semester I–VI
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Klik batang semester untuk membuka rincian mata pelajaran
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-500 font-mono tabular-nums">
          <span>
            {hoveredPoint
              ? `Sem ${hoveredPoint.roman}: ${hoveredPoint.average !== null ? formatScore(hoveredPoint.average) : 'Kosong'} (${hoveredPoint.studentCount} siswa)`
              : `Batas KKM: ${kkm}`}
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[440px]"
          role="img"
          aria-label="Grafik tren rata-rata nilai semester I sampai VI"
        >
          {/* Horizontal grid lines */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[11px]"
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* KKM Threshold dashed line */}
          <line
            x1={padLeft}
            y1={kkmY}
            x2={width - padRight}
            y2={kkmY}
            stroke="#b45309"
            strokeWidth={1.25}
            strokeDasharray="4 4"
          />
          <text
            x={width - padRight}
            y={kkmY - 6}
            textAnchor="end"
            className="fill-amber-700 text-[10px] font-medium"
            style={{ fontFamily: 'IBM Plex Mono, monospace' }}
          >
            KKM {kkm}
          </text>

          {/* Bars */}
          {data.map((d, idx) => {
            const cx = padLeft + idx * slotW + slotW / 2;
            const x = cx - barW / 2;
            const isHovered = hovered === d.semester;
            const isActive = activeSemester === d.semester;
            const barTop = d.average !== null ? getY(d.average) : padTop + chartH;
            const barH = d.average !== null ? padTop + chartH - barTop : 0;
            const fill =
              d.average === null
                ? '#f1f5f9'
                : d.average < kkm
                  ? isHovered || isActive
                    ? '#be123c'
                    : '#e11d48'
                  : isHovered || isActive
                    ? '#0f172a'
                    : '#0369a1';

            return (
              <g
                key={d.semester}
                onMouseEnter={() => setHovered(d.semester)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectSemester?.(d.semester)}
                className={onSelectSemester ? 'cursor-pointer' : ''}
              >
                {/* Invisible hit column */}
                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={chartH + padBottom}
                  fill="transparent"
                />

                {/* Placeholder track when empty */}
                <rect
                  x={x}
                  y={padTop}
                  width={barW}
                  height={chartH}
                  rx={4}
                  fill="#f8fafc"
                  stroke="#e2e8f0"
                  strokeWidth={d.average === null ? 1 : 0}
                  strokeDasharray={d.average === null ? '3 3' : undefined}
                />

                {/* Actual bar */}
                {barH > 0 && (
                  <rect
                    x={x}
                    y={barTop}
                    width={barW}
                    height={barH}
                    rx={4}
                    fill={fill}
                    opacity={isHovered || isActive ? 1 : 0.88}
                    className="transition-opacity duration-150"
                  />
                )}

                {/* Value label above bar */}
                {d.average !== null && (
                  <text
                    x={cx}
                    y={barTop - 6}
                    textAnchor="middle"
                    className="fill-slate-700 text-[11px] font-medium"
                    style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                  >
                    {formatScore(d.average, 1)}
                  </text>
                )}

                {/* X-axis label */}
                <text
                  x={cx}
                  y={height - 14}
                  textAnchor="middle"
                  className={`text-[12px] ${isHovered || isActive ? 'fill-slate-900 font-semibold' : 'fill-slate-600'}`}
                >
                  Sem {d.roman}
                </text>
              </g>
            );
          })}

          {/* Connecting trend line */}
          {points.length > 1 && (
            <polyline
              fill="none"
              stroke="#0f172a"
              strokeWidth={1.5}
              strokeOpacity={0.35}
              points={polyline}
              pointerEvents="none"
            />
          )}
          {points.map((p) => (
            <circle
              key={`dot-${p.sem}`}
              cx={p.x}
              cy={p.y}
              r={hovered === p.sem ? 4 : 3}
              fill="#ffffff"
              stroke="#0f172a"
              strokeWidth={1.5}
              pointerEvents="none"
            />
          ))}
        </svg>
      </div>
    </div>
  );
}

export function MiniSparkline({ values }: { values: (number | null)[] }) {
  const valid = values
    .map((v, i) => (v !== null ? { i, v } : null))
    .filter((p): p is { i: number; v: number } => p !== null);

  if (valid.length === 0) {
    return <span className="text-xs text-slate-400">—</span>;
  }

  const w = 88;
  const h = 24;
  const min = Math.min(60, ...valid.map((p) => p.v)) - 2;
  const max = Math.max(100, ...valid.map((p) => p.v));

  const coords = valid.map((p) => ({
    x: 4 + (p.i / 5) * (w - 8),
    y: h - 4 - ((p.v - min) / (max - min || 1)) * (h - 8),
  }));

  return (
    <svg width={w} height={h} className="overflow-visible" aria-hidden="true">
      {coords.length > 1 && (
        <polyline
          fill="none"
          stroke="#0369a1"
          strokeWidth={1.5}
          points={coords.map((c) => `${c.x},${c.y}`).join(' ')}
        />
      )}
      {coords.map((c, idx) => (
        <circle key={idx} cx={c.x} cy={c.y} r={2} fill="#0f172a" />
      ))}
    </svg>
  );
}
