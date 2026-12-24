import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import clsx from 'clsx'
import { fmtNum } from '../../lib/cekFormasi/text.js'

const MAX_SHOWN = 80

export default function SearchableSelect({
  label,
  value,
  options = [],
  onChange,
  placeholder = 'Semua',
  hint,
  disabled = false,
}) {
  const inputId = useId()
  const listId = useId()
  const boxRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [hi, setHi] = useState(0)

  const selectedLabel = useMemo(() => {
    if (!value) return ''
    return options.find((o) => o.value === value)?.label ?? value
  }, [options, value])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    const terms = q.split(/\s+/)
    return options.filter((o) => {
      const hay = String(o.label || o.value || '').toLowerCase()
      return terms.every((t) => hay.includes(t))
    })
  }, [options, query])

  const shown = matches.slice(0, MAX_SHOWN)

  useEffect(() => {
    const onDoc = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const pick = (val) => {
    onChange(val)
    setOpen(false)
    setQuery('')
  }

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false)
      setQuery('')
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setHi((i) => Math.min(i + 1, Math.max(0, shown.length - 1)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHi((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter' && open && shown[hi]) {
      e.preventDefault()
      pick(shown[hi].value)
    }
  }

  return (
    <div ref={boxRef} className="relative min-w-0">
      <label htmlFor={inputId} className="mb-1 block text-[11px] font-semibold tracking-wide text-muted">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type="text"
          disabled={disabled}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          value={open ? query : selectedLabel}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true)
            setQuery('')
            setHi(0)
          }}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
            setHi(0)
          }}
          onKeyDown={onKeyDown}
          className={clsx(
            'w-full min-h-[40px] rounded-xl border bg-surface py-2 pr-9 pl-3 text-xs text-fg outline-none transition placeholder:text-faint sm:text-[13px]',
            value
              ? 'border-accent/55 bg-accent-soft/45 font-medium text-fg'
              : 'border-line-strong focus:border-accent focus:ring-2 focus:ring-accent/15',
            disabled && 'cursor-not-allowed opacity-50'
          )}
        />
        {value ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              pick('')
            }}
            aria-label={`Hapus filter ${label}`}
            className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-faint transition hover:bg-hover hover:text-fg"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <ChevronDown
            className={clsx(
              'pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-faint transition-transform',
              open && 'rotate-180 text-accent'
            )}
          />
        )}
      </div>

      {hint && <p className="mt-1 text-[10px] text-faint">{hint}</p>}

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-40 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-line-strong bg-surface p-1 shadow-xl shadow-slate-900/12"
        >
          {value && (
            <li role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick('')
                }}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-muted hover:bg-elevated hover:text-fg"
              >
                <span>Semua {label.toLowerCase()}</span>
              </button>
            </li>
          )}
          {shown.length === 0 ? (
            <li className="px-3 py-3 text-center text-xs text-faint">Tidak ada pilihan cocok</li>
          ) : (
            shown.map((o, idx) => {
              const active = o.value === value
              return (
                <li key={o.value} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault()
                      pick(o.value)
                    }}
                    onMouseEnter={() => setHi(idx)}
                    className={clsx(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition',
                      active
                        ? 'bg-accent-soft font-semibold text-accent'
                        : idx === hi
                          ? 'bg-elevated text-fg'
                          : 'text-muted hover:bg-elevated hover:text-fg'
                    )}
                  >
                    <span className="min-w-0 truncate">{o.label}</span>
                    {o.count !== undefined && (
                      <span className="shrink-0 rounded-md bg-canvas px-1.5 py-0.5 text-[10px] font-semibold text-faint tabular-nums">
                        {fmtNum(o.count)}
                      </span>
                    )}
                  </button>
                </li>
              )
            })
          )}
          {matches.length > MAX_SHOWN && (
            <li className="border-t border-line/70 px-2.5 py-1.5 text-center text-[10px] text-faint">
              +{fmtNum(matches.length - MAX_SHOWN)} pilihan lainnya — ketik untuk mempersempit
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
