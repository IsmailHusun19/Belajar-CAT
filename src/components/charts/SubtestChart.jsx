import { useState } from 'react'

const SUB_COLORS = ['var(--color-warn)', 'var(--color-cyan)', 'var(--color-violet)']

export default function SubtestChart({ avgTwk, avgTiu, avgTkp, pgMap }) {
  const [activeIdx, setActiveIdx] = useState(null)

  if (avgTwk == null) {
    return (
      <div className="flex h-60 items-center justify-center rounded-xl border border-dashed border-line-strong bg-canvas px-4 text-center text-xs text-muted">
        Selesaikan minimal 1 simulasi SKD untuk melihat perbandingan TWK, TIU, TKP vs Passing Grade.
      </div>
    )
  }

  const data = [
    { name: 'TWK', avg: Number(avgTwk || 0), pg: Number(pgMap?.TWK || 65), color: SUB_COLORS[0] },
    { name: 'TIU', avg: Number(avgTiu || 0), pg: Number(pgMap?.TIU || 80), color: SUB_COLORS[1] },
    { name: 'TKP', avg: Number(avgTkp || 0), pg: Number(pgMap?.TKP || 166), color: SUB_COLORS[2] },
  ]

  const W = 420
  const H = 200
  const padL = 38
  const padR = 16
  const padT = 16
  const padB = 28
  const plotW = W - padL - padR
  const plotH = H - padT - padB
  const maxY = 225
  const yTicks = [0, 75, 150, 225]
  const groupW = plotW / data.length
  const barW = 28
  const barGap = 8

  const yOf = (val) => padT + plotH - (Math.max(0, Math.min(maxY, val)) / maxY) * plotH
  const activeItem = activeIdx !== null ? data[activeIdx] : null

  return (
    <div className="space-y-2">
      <div className="relative h-56 w-full min-w-0 sm:h-60">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-full w-full select-none"
          role="img"
          aria-label="Perbandingan rata-rata TWK, TIU, dan TKP terhadap Passing Grade"
        >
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

          {data.map((d, idx) => {
            const centerX = padL + groupW * (idx + 0.5)
            const avgX = centerX - barW - barGap / 2
            const pgX = centerX + barGap / 2
            const avgY = yOf(d.avg)
            const pgY = yOf(d.pg)
            const avgH = Math.max(2, padT + plotH - avgY)
            const pgH = Math.max(2, padT + plotH - pgY)
            const isActive = activeIdx === idx

            return (
              <g
                key={d.name}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                onClick={() => setActiveIdx((cur) => (cur === idx ? null : idx))}
              >
                <rect
                  x={padL + groupW * idx + 4}
                  y={padT}
                  width={groupW - 8}
                  height={plotH}
                  rx="8"
                  fill={isActive ? 'var(--color-elevated)' : 'transparent'}
                />
                <rect x={avgX} y={avgY} width={barW} height={avgH} rx="5" fill={d.color} />
                <text
                  x={avgX + barW / 2}
                  y={avgY - 4}
                  textAnchor="middle"
                  fill={d.color}
                  fontSize="10"
                  fontWeight="700"
                >
                  {d.avg}
                </text>

                <rect x={pgX} y={pgY} width={barW} height={pgH} rx="5" fill="var(--color-line-strong)" />
                <text
                  x={pgX + barW / 2}
                  y={pgY - 4}
                  textAnchor="middle"
                  fill="var(--color-muted)"
                  fontSize="10"
                  fontWeight="600"
                >
                  {d.pg}
                </text>

                <text
                  x={centerX}
                  y={H - 8}
                  textAnchor="middle"
                  fill="var(--color-fg)"
                  fontSize="12"
                  fontWeight="700"
                >
                  {d.name}
                </text>
              </g>
            )
          })}
        </svg>

        {activeItem && (
          <div className="pointer-events-none absolute top-1.5 right-2 rounded-xl border border-line-strong bg-surface/95 px-3 py-2 text-xs shadow-lg">
            <div className="font-bold text-fg">{activeItem.name}</div>
            <div className="mt-1 space-y-0.5 font-mono text-[11px] tabular-nums">
              <div style={{ color: activeItem.color }}>
                Rata-rata Anda: <strong>{activeItem.avg}</strong>
              </div>
              <div className="text-muted">
                Passing Grade: <strong>{activeItem.pg}</strong>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-cyan" /> Rata-rata Anda
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-line-strong" /> Passing Grade
        </span>
      </div>
    </div>
  )
}
