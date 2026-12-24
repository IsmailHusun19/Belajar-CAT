import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import clsx from 'clsx'

/**
 * Select2-style searchable dropdown (ringan, responsif mobile/desktop, mendukung grup & navigasi keyboard).
 * options: [{ value, label, sublabel?, group? }]
 */
export default function Select2({
  value,
  options = [],
  onChange,
  placeholder = 'Pilih opsi...',
  searchPlaceholder = 'Ketik untuk mencari...',
  emptyText = 'Tidak ada pilihan cocok',
  ariaLabel = 'Pilih opsi',
  className = '',
}) {
  const listId = useId()
  const boxRef = useRef(null)
  const searchRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [hi, setHi] = useState(0)

  const selectedObj = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    const terms = q.split(/\s+/)
    return options.filter((o) => {
      const hay = `${o.label || ''} ${o.sublabel || ''} ${o.group || ''}`.toLowerCase()
      return terms.every((t) => hay.includes(t))
    })
  }, [options, query])

  // Susun daftar rata dengan indeks untuk keyboard navigation + grouping
  const groupedSections = useMemo(() => {
    const groups = new Map()
    filtered.forEach((opt, flatIdx) => {
      const g = opt.group || ''
      if (!groups.has(g)) groups.set(g, [])
      groups.get(g).push({ ...opt, _flatIdx: flatIdx })
    })
    return [...groups.entries()]
  }, [filtered])

  useEffect(() => {
    if (!open) return
    const onDocClick = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  useEffect(() => {
    if (open) {
      setHi(0)
      requestAnimationFrame(() => searchRef.current?.focus())
    }
  }, [open])

  const pick = (val) => {
    onChange?.(val)
    setOpen(false)
    setQuery('')
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
      setQuery('')
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHi((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHi((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter' && filtered[hi]) {
      e.preventDefault()
      pick(filtered[hi].value)
    }
  }

  return (
    <div ref={boxRef} className={clsx('relative w-full min-w-0', className)}>
      <button
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        className={clsx(
          'flex min-h-[42px] w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border bg-canvas/90 px-3.5 py-2 text-left text-xs transition outline-none sm:text-sm',
          open
            ? 'border-accent ring-3 ring-accent/20'
            : 'border-line-strong hover:border-accent/60 hover:bg-elevated'
        )}
      >
        <div className="min-w-0 flex-1">
          {selectedObj ? (
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate font-semibold text-fg">{selectedObj.label}</span>
            </div>
          ) : (
            <span className="truncate text-faint">{placeholder}</span>
          )}
        </div>
        <ChevronDown
          className={clsx(
            'h-4 w-4 shrink-0 text-faint transition-transform duration-150',
            open && 'rotate-180 text-accent'
          )}
        />
      </button>

      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute right-0 left-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl shadow-black/75 sm:left-auto sm:min-w-[320px]"
        >
          {/* Sticky Search Box di dalam Select2 */}
          <div className="border-b border-line bg-elevated/60 p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setHi(0)
                }}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-line-strong bg-canvas py-1.5 pr-7 pl-8 text-xs text-fg outline-none placeholder:text-faint focus:border-accent"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('')
                    setHi(0)
                    searchRef.current?.focus()
                  }}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded p-0.5 text-faint hover:text-fg"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Daftar Opsi */}
          <div className="max-h-72 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-faint">{emptyText}</div>
            ) : (
              groupedSections.map(([groupName, items]) => (
                <div key={groupName || '_ungrouped'} className="mb-1 last:mb-0">
                  {groupName && (
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-bold tracking-wider text-faint uppercase">
                      {groupName}
                    </div>
                  )}
                  {items.map((opt) => {
                    const isSelected = opt.value === value
                    const isHi = opt._flatIdx === hi
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setHi(opt._flatIdx)}
                        onClick={() => pick(opt.value)}
                        className={clsx(
                          'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition',
                          isSelected
                            ? 'bg-accent-soft text-accent'
                            : isHi
                              ? 'bg-elevated text-fg'
                              : 'text-muted hover:bg-elevated hover:text-fg'
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className={clsx('truncate text-xs', isSelected ? 'font-bold text-accent' : 'font-medium text-fg')}>
                            {opt.label}
                          </div>
                          {opt.sublabel && (
                            <div className="truncate text-[10px] text-faint">{opt.sublabel}</div>
                          )}
                        </div>
                        {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
                      </button>
                    )
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
