import clsx from 'clsx'

const ACCENTS = {
  neutral: {
    bar: 'bg-line-strong',
    iconBox: 'badge-tone-neutral',
    value: 'text-fg',
    fill: 'bg-fg',
  },
  accent: {
    bar: 'bg-accent',
    iconBox: 'badge-tone-accent',
    value: 'text-accent',
    fill: 'bg-accent',
  },
  ok: {
    bar: 'bg-ok',
    iconBox: 'badge-tone-ok',
    value: 'text-ok',
    fill: 'bg-ok',
  },
  warn: {
    bar: 'bg-warn',
    iconBox: 'badge-tone-warn',
    value: 'text-warn',
    fill: 'bg-warn',
  },
  bad: {
    bar: 'bg-bad',
    iconBox: 'badge-tone-bad',
    value: 'text-bad',
    fill: 'bg-bad',
  },
}

export default function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = 'neutral',
  progress = null,
}) {
  const style = ACCENTS[tone] || ACCENTS.neutral

  return (
    <div className="card relative min-w-0 overflow-hidden p-4 transition-colors duration-150 hover:border-line-strong sm:p-5">
      <div className={clsx('absolute inset-x-0 top-0 h-[3px]', style.bar)} />

      <div className="flex items-start justify-between gap-2">
        <span className="label min-w-0 leading-snug">{label}</span>
        {Icon && (
          <span
            className={clsx(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border sm:h-9 sm:w-9',
              style.iconBox
            )}
          >
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>

      <div
        className={clsx(
          'mt-2.5 break-words text-xl font-extrabold leading-tight tracking-tight tabular-nums sm:mt-3 sm:text-2xl xl:text-[28px]',
          style.value
        )}
      >
        {value}
      </div>

      {sub && <p className="mt-1 text-[11px] leading-snug text-muted sm:mt-1.5 sm:text-xs">{sub}</p>}

      {progress !== null && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
          <div
            className={clsx('h-full rounded-full transition-all duration-500', style.fill)}
            style={{ width: `${Math.max(4, Math.min(100, progress))}%` }}
          />
        </div>
      )}
    </div>
  )
}
