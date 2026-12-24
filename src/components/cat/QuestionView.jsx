import clsx from 'clsx'
import { Flag, Check } from 'lucide-react'
import Badge, { categoryTone } from '../ui/Badge.jsx'
import { svgToDataUri } from '../../lib/shuffle.js'

const LETTERS = ['A', 'B', 'C', 'D', 'E']

export default function QuestionView({
  index,
  total,
  item,
  selectedDisplayIdx,
  flagged,
  onSelect,
}) {
  if (!item) {
    return (
      <div className="card p-6 text-sm text-muted">
        Soal tidak tersedia.
      </div>
    )
  }

  const questionImg = svgToDataUri(item.gambar)
  const opsi = item.opsi || []
  const hasImageOptions = opsi.some((o) => Boolean(o?.gambar))

  return (
    <article className="card overflow-hidden p-4 sm:p-6 lg:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-line bg-elevated px-2.5 py-1 font-mono text-xs font-bold text-fg tabular-nums sm:text-sm">
            Soal {index + 1}
            <span className="font-normal text-faint"> / {total}</span>
          </span>
          <Badge tone={categoryTone(item.kategori)}>{item.kategori}</Badge>
          <Badge tone="neutral">{item.subkategori}</Badge>
        </div>
        {flagged && (
          <Badge tone="warn">
            <Flag className="h-3 w-3" />
            Ragu-ragu
          </Badge>
        )}
      </div>

      <div className="mt-5 space-y-5">
        <p className="question-text text-[15px] font-normal text-fg sm:text-[16px]">{item.soal}</p>

        {questionImg && (
          <div className="overflow-x-auto rounded-2xl border border-line bg-white p-3 sm:p-4">
            <img
              src={questionImg}
              alt={`Ilustrasi soal nomor ${index + 1}`}
              className="mx-auto max-h-72 w-auto max-w-full sm:max-h-80 lg:max-h-96"
            />
          </div>
        )}

        <div
          role="radiogroup"
          aria-label={`Pilihan jawaban soal ${index + 1}`}
          className={clsx(
            hasImageOptions
              ? 'grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-5'
              : 'space-y-2.5'
          )}
        >
          {opsi.map((opt, displayIdx) => {
            const optImg = svgToDataUri(opt?.gambar)
            const isSelected = selectedDisplayIdx === displayIdx

            return (
              <button
                key={displayIdx}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSelect(displayIdx)}
                className={clsx(
                  'group relative w-full cursor-pointer rounded-xl border text-left transition-all duration-150',
                  hasImageOptions
                    ? 'flex flex-col items-center gap-2.5 p-3'
                    : 'flex min-h-[54px] items-start gap-3.5 px-4 py-3.5',
                  isSelected
                    ? 'border-accent bg-accent-soft text-fg ring-1 ring-accent/25'
                    : 'border-line bg-canvas text-fg hover:border-line-strong hover:bg-surface'
                )}
              >
                <span
                  className={clsx(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold transition-all',
                    isSelected
                      ? 'border-accent bg-accent text-on-accent'
                      : 'border-line-strong bg-surface text-muted group-hover:border-fg/40 group-hover:text-fg'
                  )}
                >
                  {isSelected ? <Check className="h-4 w-4" /> : LETTERS[displayIdx]}
                </span>

                {optImg ? (
                  <div className="flex max-w-full flex-col items-center gap-1.5">
                    <img
                      src={optImg}
                      alt={`Opsi ${LETTERS[displayIdx]}`}
                      className="figural-img h-20 w-20 max-w-full border border-line object-contain p-1 sm:h-24 sm:w-24"
                    />
                    {opt?.teks && <span className="text-xs text-muted">{opt.teks}</span>}
                  </div>
                ) : (
                  <span className={clsx('pt-1 text-sm leading-relaxed', isSelected ? 'font-semibold text-fg' : 'text-fg')}>
                    {opt?.teks}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </article>
  )
}
