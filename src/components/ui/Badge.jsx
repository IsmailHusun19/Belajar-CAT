import clsx from 'clsx'

const TONES = {
  neutral: 'badge-tone-neutral',
  accent: 'badge-tone-accent',
  cyan: 'badge-tone-cyan',
  violet: 'badge-tone-violet',
  ok: 'badge-tone-ok',
  warn: 'badge-tone-warn',
  bad: 'badge-tone-bad',
}

export function categoryTone(kategori) {
  if (kategori === 'TWK') return 'warn'
  if (kategori === 'TIU') return 'cyan'
  if (kategori === 'TKP') return 'violet'
  if (kategori === 'SKB') return 'ok'
  return 'accent'
}

export default function Badge({ tone = 'neutral', className, children }) {
  return (
    <span
      className={clsx(
        'inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight leading-snug',
        TONES[tone] || TONES.neutral,
        className
      )}
    >
      {children}
    </span>
  )
}
