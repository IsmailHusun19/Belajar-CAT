import clsx from 'clsx'
import { Flame, ShieldAlert } from 'lucide-react'
import Badge, { categoryTone } from '../ui/Badge.jsx'

export default function MasteryBreakdown({ subMetrics = [] }) {
  if (!subMetrics.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-line-strong bg-canvas px-4 text-center text-xs text-muted">
        Selesaikan simulasi pertama untuk melihat peta penguasaan tiap sub-materi.
      </div>
    )
  }

  const getItemKey = (m) => m.key || `${m.kategori}::${m.sub}`
  const sortedDesc = [...subMetrics].sort((a, b) => b.pct - a.pct)
  const strengthLimit = sortedDesc.length <= 4 ? Math.ceil(sortedDesc.length / 2) : 4
  const topStrengths = sortedDesc.slice(0, strengthLimit)
  const strengthKeys = new Set(topStrengths.map(getItemKey))
  const needsWork = [...subMetrics]
    .filter((m) => !strengthKeys.has(getItemKey(m)))
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 4)

  const renderRow = (m) => {
    const barColor = m.pct >= 75 ? 'bg-ok' : m.pct >= 55 ? 'bg-cyan' : 'bg-bad'
    return (
      <div key={getItemKey(m)} className="min-w-0 space-y-1.5 rounded-xl border border-line bg-canvas p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <Badge tone={categoryTone(m.kategori)} className="shrink-0 px-2 py-0 text-[10px]">
              {m.kategori}
            </Badge>
            <span className="min-w-0 truncate font-semibold text-fg" title={m.sub}>
              {m.sub}
            </span>
          </div>
          <span className="shrink-0 font-mono font-extrabold text-fg tabular-nums">{m.pct}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
          <div
            className={clsx('h-full rounded-full transition-all duration-500', barColor)}
            style={{ width: `${Math.max(5, m.pct)}%` }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-1 text-[10px] text-faint tabular-nums">
          <span>{m.benar}/{m.total} jawaban maks</span>
          <span>Skor {m.skor}/{m.max}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="min-w-0 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-ok">
          <Flame className="h-3.5 w-3.5 shrink-0" />
          <span>Materi Terkuat</span>
        </div>
        {topStrengths.map(renderRow)}
      </div>

      <div className="min-w-0 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-bad">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span>Perlu Ditingkatkan</span>
        </div>
        {needsWork.length > 0 ? (
          needsWork.map(renderRow)
        ) : (
          <div className="rounded-xl border border-dashed border-line bg-canvas p-4 text-xs text-muted">
            Selesaikan simulasi dengan lebih banyak sub-materi untuk membandingkan area yang perlu ditingkatkan.
          </div>
        )}
      </div>
    </div>
  )
}
