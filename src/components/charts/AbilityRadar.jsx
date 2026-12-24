import { useState } from 'react'

function polarPoint(cx, cy, r, idx, total) {
  const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / Math.max(1, total)
  return {
    x: cx + r * Math.cos(angle),
    y: cy + r * Math.sin(angle),
    cos: Math.cos(angle),
    sin: Math.sin(angle),
  }
}

export default function AbilityRadar({ data = [], emptyText = 'Belum ada data kemampuan.', color = 'var(--color-accent)' }) {
  const [activeIdx, setActiveIdx] = useState(null)

  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-line-strong bg-canvas px-4 text-center text-xs text-muted">
        {emptyText}
      </div>
    )
  }

  const cx = 190
  const cy = 148
  const maxR = 96
  const total = data.length
  const levels = [25, 50, 75, 100]

  const polygonPoints = (pct) =>
    data
      .map((_, i) => {
        const p = polarPoint(cx, cy, (maxR * pct) / 100, i, total)
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
      })
      .join(' ')

  const valuePoints = data.map((item, i) => {
    const val = Math.max(0, Math.min(100, Number(item.nilai || 0)))
    return {
      ...polarPoint(cx, cy, (maxR * val) / 100, i, total),
      subject: item.subject,
      nilai: val,
    }
  })

  const valuePath = valuePoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const activeItem = activeIdx !== null ? valuePoints[activeIdx] : null

  return (
    <div className="flex flex-1 flex-col justify-between gap-3">
      <div className="relative flex h-68 w-full min-w-0 items-center justify-center sm:h-[320px]">
        <svg
          viewBox="0 0 380 296"
          className="h-full w-full max-w-[420px] select-none"
          role="img"
          aria-label="Grafik radar penguasaan materi"
        >
          {/* Grid konsentris 25..100% */}
          {levels.map((lv) =>
            total >= 3 ? (
              <polygon
                key={lv}
                points={polygonPoints(lv)}
                fill="none"
                stroke="var(--color-line-strong)"
                strokeWidth="1"
              />
            ) : (
              <circle
                key={lv}
                cx={cx}
                cy={cy}
                r={(maxR * lv) / 100}
                fill="none"
                stroke="var(--color-line-strong)"
                strokeWidth="1"
              />
            )
          )}

          {/* Garis jari-jari & label sumbu */}
          {data.map((item, i) => {
            const outer = polarPoint(cx, cy, maxR, i, total)
            const lbl = polarPoint(cx, cy, maxR + 18, i, total)
            const anchor = Math.abs(lbl.cos) < 0.2 ? 'middle' : lbl.cos > 0 ? 'start' : 'end'
            const dy = lbl.sin > 0.5 ? 10 : lbl.sin < -0.5 ? -2 : 4
            const shortLabel =
              String(item.subject || '').length > 16
                ? `${String(item.subject).slice(0, 15)}…`
                : String(item.subject || '')
            const isActive = activeIdx === i

            return (
              <g key={item.subject || i}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={outer.x.toFixed(1)}
                  y2={outer.y.toFixed(1)}
                  stroke={isActive ? color : 'var(--color-line-strong)'}
                  strokeWidth={isActive ? '1.4' : '1'}
                  strokeOpacity={isActive ? '0.8' : '1'}
                />
                <text
                  x={lbl.x.toFixed(1)}
                  y={(lbl.y + dy).toFixed(1)}
                  textAnchor={anchor}
                  fill={isActive ? 'var(--color-fg)' : 'var(--color-muted)'}
                  fontSize="10.5"
                  fontWeight={isActive ? '700' : '600'}
                >
                  {shortLabel}
                </text>
              </g>
            )
          })}

          {/* Skala angka radius */}
          {[50, 100].map((lv) => (
            <text
              key={lv}
              x={cx + 4}
              y={cy - (maxR * lv) / 100 + 3}
              fill="var(--color-faint)"
              fontSize="9"
            >
              {lv}
            </text>
          ))}

          {/* Poligon nilai penguasaan */}
          {total >= 3 ? (
            <polygon
              points={valuePath}
              fill={color}
              fillOpacity="0.22"
              stroke={color}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          ) : (
            <polyline
              points={valuePath}
              fill="none"
              stroke={color}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          )}

          {/* Titik interaktif (hover / sentuh) */}
          {valuePoints.map((pt, i) => {
            const isActive = activeIdx === i
            return (
              <g
                key={pt.subject || i}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(i)}
                onMouseLeave={() => setActiveIdx(null)}
                onClick={() => setActiveIdx((cur) => (cur === i ? null : i))}
              >
                <circle cx={pt.x.toFixed(1)} cy={pt.y.toFixed(1)} r="14" fill="transparent" />
                <circle
                  cx={pt.x.toFixed(1)}
                  cy={pt.y.toFixed(1)}
                  r={isActive ? '6' : '4'}
                  fill={isActive ? color : 'var(--color-surface)'}
                  stroke={isActive ? 'var(--color-surface)' : color}
                  strokeWidth="2.2"
                />
              </g>
            )
          })}
        </svg>

        {activeItem && (
          <div className="pointer-events-none absolute top-1.5 right-2 rounded-xl border border-line-strong bg-surface/95 px-3 py-1.5 text-xs shadow-lg">
            <div className="font-semibold text-fg">{activeItem.subject}</div>
            <div className="font-mono text-[11px] font-bold" style={{ color }}>
              Penguasaan: {activeItem.nilai}%
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-line pt-3 sm:grid-cols-3">
        {data.map((item, i) => (
          <button
            key={item.subject}
            type="button"
            onMouseEnter={() => setActiveIdx(i)}
            onMouseLeave={() => setActiveIdx(null)}
            onClick={() => setActiveIdx((cur) => (cur === i ? null : i))}
            className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
              activeIdx === i
                ? 'border-accent bg-accent-soft/60'
                : 'border-line bg-canvas hover:border-line-strong'
            }`}
          >
            <span className="min-w-0 truncate font-medium text-muted" title={item.subject}>
              {item.subject}
            </span>
            <span className="shrink-0 font-mono font-bold text-fg tabular-nums">{item.nilai}%</span>
          </button>
        ))}
      </div>
    </div>
  )
}
