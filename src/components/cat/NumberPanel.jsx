import { useState } from 'react'
import { Lock } from 'lucide-react'
import clsx from 'clsx'

export default function NumberPanel({
  items,
  answers,
  flags,
  current,
  onJump,
  examType,
}) {
  const [filterCat, setFilterCat] = useState('ALL')

  const answeredCount = Object.values(answers || {}).filter((v) => v !== null && v !== undefined).length
  const flaggedCount = Object.values(flags || {}).filter(Boolean).length
  const unansweredCount = Math.max(0, items.length - answeredCount)

  const categories = examType === 'SKD' ? ['ALL', 'TWK', 'TIU', 'TKP'] : ['ALL']

  return (
    <div className="card flex flex-col p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold text-fg">Navigasi Nomor Soal</h2>
        <span className="rounded-lg border badge-tone-accent px-2 py-0.5 font-mono text-xs font-bold tabular-nums">
          {answeredCount}/{items.length}
        </span>
      </div>

      {/* Ringkasan status */}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
        <div className="rounded-xl border badge-tone-ok px-2 py-2">
          <div className="font-mono text-sm font-extrabold tabular-nums">{answeredCount}</div>
          <div className="font-medium text-muted">Dijawab</div>
        </div>
        <div className="rounded-xl border badge-tone-warn px-2 py-2">
          <div className="font-mono text-sm font-extrabold tabular-nums">{flaggedCount}</div>
          <div className="font-medium text-muted">Ragu</div>
        </div>
        <div className="rounded-xl border border-line bg-canvas px-2 py-2">
          <div className="font-mono text-sm font-extrabold text-fg tabular-nums">{unansweredCount}</div>
          <div className="font-medium text-muted">Kosong</div>
        </div>
      </div>

      {/* Filter blok kategori untuk SKD */}
      {categories.length > 1 && (
        <div className="mt-3 flex gap-1 rounded-xl border border-line bg-elevated p-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={clsx(
                'flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-semibold transition',
                filterCat === cat
                  ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                  : 'text-muted hover:text-fg'
              )}
            >
              {cat === 'ALL' ? 'Semua' : cat}
            </button>
          ))}
        </div>
      )}

      {/* Grid nomor */}
      <div className="mt-3 grid max-h-[420px] grid-cols-5 gap-2 overflow-y-auto rounded-xl border border-line bg-canvas p-2.5">
        {items.map((item, idx) => {
          if (filterCat !== 'ALL' && item.kategori !== filterCat) return null
          const isCurrent = idx === current
          const isLocked = Boolean(item.locked)
          const isAnswered = !isLocked && answers?.[idx] !== undefined && answers?.[idx] !== null
          const isFlagged = !isLocked && Boolean(flags?.[idx])

          return (
            <button
              key={item.id + '-' + idx}
              type="button"
              onClick={() => onJump(idx)}
              className={clsx(
                'relative flex h-10 w-full cursor-pointer items-center justify-center rounded-lg border font-mono text-xs font-bold tabular-nums transition',
                isCurrent
                  ? 'border-fg bg-fg text-canvas shadow-xs'
                  : isLocked
                    ? 'border-line bg-elevated/60 text-faint hover:border-warn hover:text-warn'
                    : isFlagged
                      ? 'badge-tone-warn'
                      : isAnswered
                        ? 'badge-tone-ok'
                        : 'border-line bg-surface text-muted hover:border-line-strong hover:text-fg'
              )}
            >
              {isLocked ? <Lock className="h-3.5 w-3.5" /> : idx + 1}
              {isFlagged && isAnswered && !isCurrent && (
                <span
                  className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-ok"
                  title="Dijawab & ragu-ragu"
                />
              )}
            </button>
          )
        })}
      </div>

      {/* Legenda */}
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-line pt-3 text-[11px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-ok" /> Dijawab
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-warn" /> Ragu-ragu
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-line-strong bg-surface" /> Belum
        </span>
      </div>
    </div>
  )
}
