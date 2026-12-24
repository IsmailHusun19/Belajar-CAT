import { Clock, CheckCircle2, LayoutGrid, PauseCircle, Infinity as InfinityIcon } from 'lucide-react'
import clsx from 'clsx'
import { formatDuration } from '../../lib/shuffle.js'
import ThemeToggle from '../ui/ThemeToggle.jsx'

export default function ExamHeader({
  examName,
  userName,
  isTimed = true,
  remainingSec = 0,
  elapsedSec = 0,
  answeredCount,
  totalSoal,
  onOpenPause,
  onOpenFinish,
  onToggleMobilePanel,
}) {
  const isDanger = isTimed && remainingSec <= 180
  const isWarn = isTimed && !isDanger && remainingSec <= 600
  const progressPct = totalSoal > 0 ? Math.round((answeredCount / totalSoal) * 100) : 0

  const timerPill = isTimed ? (
    <div
      aria-live="off"
      title="Sisa waktu pengerjaan"
      className={clsx(
        'flex h-9 items-center gap-1.5 rounded-xl border px-2.5 font-mono text-xs font-bold whitespace-nowrap tabular-nums sm:h-10 sm:gap-2 sm:px-3 sm:text-sm',
        isDanger
          ? 'badge-tone-bad'
          : isWarn
            ? 'badge-tone-warn'
            : 'border-line-strong bg-canvas text-fg'
      )}
    >
      <Clock
        className={clsx(
          'h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4',
          isDanger ? 'text-bad' : isWarn ? 'text-warn' : 'text-accent'
        )}
      />
      <span>{formatDuration(remainingSec)}</span>
    </div>
  ) : (
    <div
      aria-live="off"
      title="Mode Tanpa Waktu — tidak ada batas waktu otomatis"
      className="flex h-9 items-center gap-1.5 rounded-xl border badge-tone-ok px-2.5 text-xs font-bold whitespace-nowrap sm:h-10 sm:gap-2 sm:px-3 sm:text-sm"
    >
      <InfinityIcon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
      <span className="hidden font-sans text-xs font-semibold md:inline">Tanpa Waktu ·</span>
      <span className="font-mono tabular-nums">{formatDuration(elapsedSec)}</span>
    </div>
  )

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur-md">
      {/* Mobile (< sm): 2 baris rapi agar judul ujian, progres, timer & tombol tidak saling mepet */}
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-3 py-2.5 sm:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="shrink-0 rounded-md border border-line-strong bg-elevated px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wide text-fg">
              CAT
            </span>
            <h1 className="min-w-0 truncate text-xs font-extrabold text-fg">{examName}</h1>
          </div>
          <span className="shrink-0 rounded-md bg-elevated/80 px-2 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap text-accent tabular-nums">
            {answeredCount}/{totalSoal} terjawab
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          {timerPill}
          <div className="flex shrink-0 items-center gap-1.5">
            <ThemeToggle className="h-9 w-9 rounded-xl" />
            <button
              type="button"
              onClick={onToggleMobilePanel}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line-strong bg-surface text-fg transition hover:bg-elevated"
              aria-label="Buka panel nomor soal"
              title="Nomor soal"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onOpenPause}
              title="Simpan & lanjutkan nanti"
              aria-label="Selesaikan Nanti"
              className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-xl border badge-tone-warn px-2.5 text-xs font-semibold whitespace-nowrap transition hover:brightness-95"
            >
              <PauseCircle className="h-4 w-4 shrink-0" />
              <span>Tunda</span>
            </button>

            <button
              type="button"
              onClick={onOpenFinish}
              className="btn-primary h-9 min-h-0 shrink-0 px-3 py-0 text-xs whitespace-nowrap"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Selesai</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tablet & Desktop (>= sm): 1 baris lega */}
      <div className="mx-auto hidden h-16 max-w-7xl items-center justify-between gap-3 px-6 sm:flex">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="shrink-0 rounded-md border border-line-strong bg-elevated px-2 py-0.5 font-mono text-[10px] font-bold tracking-wide text-fg">
              CAT
            </span>
            <h1 className="truncate text-sm font-extrabold text-fg md:text-base">{examName}</h1>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
            <span className="max-w-[180px] truncate font-medium text-fg">{userName}</span>
            <span className="text-line-strong">•</span>
            <span className="font-mono font-semibold whitespace-nowrap text-accent tabular-nums">
              {answeredCount}/{totalSoal} terjawab
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {timerPill}

          <ThemeToggle className="h-10 w-10 rounded-xl" />

          <button
            type="button"
            onClick={onToggleMobilePanel}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line-strong bg-surface text-fg transition hover:bg-elevated lg:hidden"
            aria-label="Buka panel nomor soal"
            title="Nomor soal"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenPause}
            title="Simpan & lanjutkan nanti"
            aria-label="Selesaikan Nanti"
            className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border badge-tone-warn px-3 text-xs font-semibold whitespace-nowrap transition hover:brightness-95"
          >
            <PauseCircle className="h-4 w-4 shrink-0" />
            <span className="md:hidden">Tunda</span>
            <span className="hidden md:inline">Selesaikan Nanti</span>
          </button>

          <button
            type="button"
            onClick={onOpenFinish}
            className="btn-primary h-10 min-h-0 shrink-0 px-4 py-0 text-sm whitespace-nowrap"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Selesai Ujian</span>
          </button>
        </div>
      </div>

      {/* Progress Bar Pengerjaan */}
      <div className="h-1 w-full bg-elevated">
        <div
          className="h-full bg-accent transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </header>
  )
}
