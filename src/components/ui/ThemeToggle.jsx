import { Moon, Sun } from 'lucide-react'
import clsx from 'clsx'
import { useTheme } from '../../hooks/useTheme.jsx'

export default function ThemeToggle({ className = '', showLabel = false }) {
  const { isDark, toggleTheme } = useTheme()
  const label = isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={clsx(
        'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface text-fg transition hover:border-fg/35 hover:bg-elevated',
        showLabel ? 'h-9 px-3 text-xs font-semibold' : 'h-8 w-8',
        className
      )}
    >
      {isDark ? (
        <Sun className="h-4 w-4 shrink-0 text-warn" />
      ) : (
        <Moon className="h-4 w-4 shrink-0 text-accent" />
      )}
      {showLabel && <span>{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>}
    </button>
  )
}
