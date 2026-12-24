import { Info } from 'lucide-react'
import clsx from 'clsx'

/**
 * Pengingat ringkas bahwa sistem ditujukan untuk simulasi dan belajar.
 */
export default function SimulationNotice({ compact = false, className }) {
  if (compact) {
    return (
      <div
        role="note"
        className={clsx(
          'flex items-center gap-2.5 rounded-xl border border-line bg-elevated/85 px-3.5 py-2.5 text-xs text-muted',
          className
        )}
      >
        <Info className="h-4 w-4 shrink-0 text-accent" />
        <span>
          Sistem ini dirancang khusus untuk <strong className="font-semibold text-fg">simulasi latihan dan pembelajaran CPNS</strong>.
        </span>
      </div>
    )
  }

  return (
    <div
      role="note"
      className={clsx(
        'flex items-start gap-3 rounded-2xl border border-line bg-elevated/85 px-4 py-3.5 text-sm leading-relaxed text-fg',
        className
      )}
    >
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
        <Info className="h-4 w-4" />
      </span>
      <div className="space-y-0.5">
        <p className="text-sm font-bold text-fg">Mode Simulasi &amp; Belajar</p>
        <p className="text-xs leading-relaxed text-muted">
          Sistem ini digunakan semata-mata untuk <strong className="text-fg">simulasi ujian CAT dan pembelajaran mandiri CPNS</strong> guna melatih kecepatan, ketelitian, dan mengukur kesiapan Anda.
        </p>
      </div>
    </div>
  )
}
