import { useId, useState } from 'react'
import { TARGET_KOMPETITIF_SKD } from '../../config/exam.js'
import { formatDateShort } from '../../lib/shuffle.js'

function SkdTooltipBox({ row }) {
  if (!row) return null
  return (
    <div className="rounded-xl border border-line-strong bg-surface/95 p-3 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-4 border-b border-line pb-1.5">
        <span className="font-bold text-fg">{row.label}</span>
        <span
          className={
            row.passed
              ? 'rounded-full border badge-tone-ok px-2 py-0.5 text-[10px] font-bold'
              : 'rounded-full border badge-tone-bad px-2 py-0.5 text-[10px] font-bold'
          }
        >
          {row.passed ? 'Lulus PG' : 'Belum PG'}
        </span>
      </div>
      <div className="mt-2 space-y-1 font-mono tabular-nums">
        <div className="flex justify-between gap-4 font-bold text-accent">
          <span>Total SKD</span>
          <span>{row.total} / 550</span>
        </div>
        <div className="flex justify-between gap-4 text-warn">
          <span>TWK (PG 65)</span>
          <span>{row.TWK}</span>
        </div>
        <div className="flex justify-between gap-4 text-cyan">
          <span>TIU (PG 80)</span>
          <span>{row.TIU}</span>
        </div>
        <div className="flex justify-between gap-4 text-violet">
          <span>TKP (PG 166)</span>
          <span>{row.TKP}</span>
        </div>
      </div>
      {row.tanggal && (
        <div className="mt-2 border-t border-line pt-1 text-[10px] text-faint">
          {formatDateShort(row.tanggal)}
        </div>
      )}
    </div>
  )
}

function SkbTooltipBox({ row }) {
  if (!row) return null
  return (
    <div className="rounded-xl border border-line-strong bg-surface/95 p-3 text-xs shadow-lg">
      <div className="font-bold text-fg">{row.label}</div>
      <div className="mt-1.5 space-y-1 font-mono tabular-nums">
        <div className="flex justify-between gap-4 font-bold text-ok">
          <span>Skala 100</span>
          <span>{row.skala100} / 100</span>
        </div>
        <div className="flex justify-between gap-4 text-muted">
          <span>Skor Mentah</span>
          <span>
            {row.total} / {row.maxSkor || 500}
          </span>
        </div>
      </div>
      {row.tanggal && (
        <div className="mt-2 border-t border-line pt-1 text-[10px] text-faint">
          {formatDateShort(row.tanggal)}
        </div>
      )}
    </div>
  )
}

function buildLinePath(pts) {
  if (!pts.length) return ''
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
}

function ResponsiveSvgChart({
  data,
  series,
  maxY,
  yTicks,
  refLines = [],
  renderTooltip,
  ariaLabel,
}) {
  const gradPrefix = useId().replace(/:/g, '')
  const [activeIdx, setActiveIdx] = useState(null)

  const W = 560
  const H = 224
  const padL = 42
  const padR = 16
  const padT = 18
  const padB = 28
  const plotW = W - padL - padR
  const plotH = H - padT - padB

  const xOf = (i) => {
    if (data.length <= 1) return padL + plotW / 2
    const innerPad = 14
    return padL + innerPad + (i / (data.length - 1)) * (plotW - innerPad * 2)
  }

  const yOf = (val) => {
    const clamped = Math.max(0, Math.min(maxY, Number(val || 0)))
    return padT + plotH - (clamped / maxY) * plotH
  }

  const activeRow = activeIdx !== null ? data[activeIdx] : null
  const activeX = activeIdx !== null ? xOf(activeIdx) : 0
  const tooltipOnLeft = activeIdx !== null && activeX > W * 0.58

  return (
    <div className="relative h-60 w-full min-w-0 sm:h-68">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-full w-full select-none"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          {series
            .filter((s) => s.area)
            .map((s) => (
              <linearGradient key={s.key} id={`${gradPrefix}_${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0" />
              </linearGradient>
            ))}
        </defs>

        {/* Grid horizontal & sumbu Y */}
        {yTicks.map((t) => {
          const y = yOf(t)
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--color-line)" strokeDasharray="3 3" strokeWidth="1" />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" fill="var(--color-faint)" fontSize="10">
                {t}
              </text>
            </g>
          )
        })}

        {/* Garis referensi target / PG */}
        {refLines.map((rl) => {
          const y = yOf(rl.y)
          return (
            <g key={rl.label}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke={rl.color} strokeDasharray="4 4" strokeWidth="1.2" />
              <text x={W - padR - 2} y={y - 4} textAnchor="end" fill={rl.color} fontSize="10" fontWeight="600">
                {rl.label}
              </text>
            </g>
          )
        })}

        {/* Garis bantu vertikal saat hover/tap */}
        {activeIdx !== null && (
          <line
            x1={activeX}
            y1={padT}
            x2={activeX}
            y2={padT + plotH}
            stroke="var(--color-line-strong)"
            strokeDasharray="3 3"
            strokeWidth="1.2"
          />
        )}

        {/* Area & garis seri */}
        {series.map((s) => {
          const pts = data.map((row, i) => ({ x: xOf(i), y: yOf(row[s.key]) }))
          const linePath = buildLinePath(pts)
          const areaPath =
            s.area && pts.length >= 2
              ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
              : ''
          return (
            <g key={s.key}>
              {areaPath && <path d={areaPath} fill={`url(#${gradPrefix}_${s.key})`} />}
              {pts.length >= 2 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {pts.map((pt, i) => {
                const isActive = activeIdx === i
                return (
                  <circle
                    key={i}
                    cx={pt.x.toFixed(1)}
                    cy={pt.y.toFixed(1)}
                    r={isActive ? '6' : '4.2'}
                    fill={isActive ? s.color : 'var(--color-surface)'}
                    stroke={isActive ? 'var(--color-surface)' : s.color}
                    strokeWidth="2.4"
                  />
                )
              })}
            </g>
          )
        })}

        {/* Label sumbu X */}
        {data.map((row, i) => {
          // Hindari label tumpang tindih bila titik sangat banyak
          const step = data.length > 10 ? Math.ceil(data.length / 8) : 1
          if (i % step !== 0 && i !== data.length - 1) return null
          return (
            <text
              key={i}
              x={xOf(i).toFixed(1)}
              y={H - 8}
              textAnchor="middle"
              fill={activeIdx === i ? 'var(--color-fg)' : 'var(--color-muted)'}
              fontSize="10.5"
              fontWeight={activeIdx === i ? '700' : '500'}
            >
              {row.label}
            </text>
          )
        })}

        {/* Area sentuh / hover per kolom titik */}
        {data.map((_, i) => {
          const cx = xOf(i)
          const colW = data.length <= 1 ? plotW : Math.max(24, plotW / data.length)
          return (
            <rect
              key={i}
              x={Math.max(padL, cx - colW / 2)}
              y={padT}
              width={colW}
              height={plotH}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setActiveIdx(i)}
              onMouseLeave={() => setActiveIdx(null)}
              onClick={() => setActiveIdx((cur) => (cur === i ? null : i))}
            />
          )
        })}
      </svg>

      {activeRow && (
        <div
          className={`pointer-events-none absolute top-2 z-10 w-48 ${
            tooltipOnLeft ? 'left-3' : 'right-3'
          }`}
        >
          {renderTooltip(activeRow)}
        </div>
      )}
    </div>
  )
}

export function SkdProgressChart({ data = [] }) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-line-strong bg-canvas px-4 text-center text-xs text-muted">
        Belum ada riwayat simulasi SKD. Mulai tes pertama untuk melihat grafik progres Anda.
      </div>
    )
  }

  return (
    <ResponsiveSvgChart
      data={data}
      maxY={550}
      yTicks={[0, 150, 300, 450, 550]}
      series={[{ key: 'total', color: 'var(--color-accent)', area: true }]}
      refLines={[
        { y: 311, color: 'var(--color-warn)', label: 'Min PG (311)' },
        { y: TARGET_KOMPETITIF_SKD, color: 'var(--color-ok)', label: `Kompetitif (${TARGET_KOMPETITIF_SKD})` },
      ]}
      renderTooltip={(row) => <SkdTooltipBox row={row} />}
      ariaLabel="Grafik progres skor total SKD"
    />
  )
}

export function SkdSubtestTrendChart({ data = [] }) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-line-strong bg-canvas px-4 text-center text-xs text-muted">
        Belum ada riwayat simulasi SKD untuk melihat tren TWK, TIU &amp; TKP.
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <ResponsiveSvgChart
        data={data}
        maxY={225}
        yTicks={[0, 75, 150, 225]}
        series={[
          { key: 'TWK', color: 'var(--color-warn)', area: false },
          { key: 'TIU', color: 'var(--color-cyan)', area: false },
          { key: 'TKP', color: 'var(--color-violet)', area: false },
        ]}
        renderTooltip={(row) => <SkdTooltipBox row={row} />}
        ariaLabel="Grafik tren subtes TWK, TIU, dan TKP"
      />
      <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-warn" /> TWK (PG 65)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-cyan" /> TIU (PG 80)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-violet" /> TKP (PG 166)
        </span>
      </div>
    </div>
  )
}

export function SkbProgressChart({ data = [] }) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-line-strong bg-canvas px-4 text-center text-xs text-muted">
        Belum ada riwayat simulasi SKB. Mulai latihan SKB untuk melihat progres Anda.
      </div>
    )
  }

  return (
    <ResponsiveSvgChart
      data={data}
      maxY={100}
      yTicks={[0, 25, 50, 75, 100]}
      series={[{ key: 'skala100', color: 'var(--color-ok)', area: true }]}
      refLines={[{ y: 75, color: 'var(--color-ok)', label: 'Target Baik (75)' }]}
      renderTooltip={(row) => <SkbTooltipBox row={row} />}
      ariaLabel="Grafik progres skor SKB skala 100"
    />
  )
}
