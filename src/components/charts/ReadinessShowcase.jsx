import clsx from 'clsx'
import { Sparkles, AlertCircle, CheckCircle2, XCircle, TrendingUp, TrendingDown, Minus } from 'lucide-react'
import Badge from '../ui/Badge.jsx'

function ScoreRing({ pct = 0, label, bigValue, subLabel, tone = 'accent' }) {
  const clamped = Math.max(0, Math.min(100, pct))
  const r = 46
  const circ = 2 * Math.PI * r
  const offset = circ - (clamped / 100) * circ

  const strokeColor =
    {
      ok: 'var(--color-ok)',
      warn: 'var(--color-warn)',
      bad: 'var(--color-bad)',
      accent: 'var(--color-accent)',
      muted: 'var(--color-faint)',
    }[tone] || 'var(--color-accent)'

  return (
    <div className="relative flex flex-col items-center justify-center">
      <svg className="h-32 w-32 -rotate-90" viewBox="0 0 112 112">
        <circle cx="56" cy="56" r={r} fill="none" stroke="var(--color-line)" strokeWidth="9" />
        <circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-2xl font-extrabold tracking-tight text-fg tabular-nums">{bigValue}</span>
        <span className="text-[10px] font-bold text-faint uppercase">{label}</span>
      </div>
      {subLabel && <span className="mt-1 text-[11px] font-medium text-muted">{subLabel}</span>}
    </div>
  )
}

function PgMeter({ code, name, value, pg, max, barColor }) {
  const safeVal = value ?? 0
  const valPct = Math.min(100, Math.round((safeVal / max) * 100))
  const pgPct = Math.round((pg / max) * 100)
  const diff = safeVal - pg
  const passed = value !== null && safeVal >= pg

  return (
    <div className="min-w-0 rounded-xl border border-line bg-canvas p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-xs font-extrabold text-fg">{code}</span>
          <span className="hidden truncate text-[11px] text-faint xl:inline">{name}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 font-mono text-xs font-bold tabular-nums">
          <span className="text-fg">{value ?? '—'}</span>
          <span className="text-faint">/ {max}</span>
          {value !== null && (
            <span
              className={clsx(
                'inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px]',
                passed ? 'badge-tone-ok' : 'badge-tone-bad'
              )}
            >
              {passed ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
              {diff >= 0 ? `+${diff}` : diff}
            </span>
          )}
        </div>
      </div>

      {/* Bar + Marker Passing Grade */}
      <div className="relative mt-2.5 h-2.5 w-full rounded-full bg-elevated">
        <div
          className={clsx('h-full rounded-full transition-all duration-500', barColor)}
          style={{ width: `${value !== null ? Math.max(3, valPct) : 0}%` }}
        />
        <div
          className="absolute top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-full bg-fg"
          style={{ left: `${pgPct}%` }}
          title={`Passing Grade ${code}: ${pg}`}
        />
      </div>

      <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-faint tabular-nums">
        <span>0</span>
        <span className="font-semibold text-muted">PG: {pg}</span>
        <span>{max}</span>
      </div>
    </div>
  )
}

export default function ReadinessShowcase({ analysis }) {
  const readinessPct =
    analysis.avgSkd != null ? Math.min(100, Math.round((analysis.avgSkd / 550) * 100)) : 0

  const TrendIcon =
    analysis.trend.dir === 'up'
      ? TrendingUp
      : analysis.trend.dir === 'down'
        ? TrendingDown
        : Minus

  return (
    <div className="card relative min-w-0 overflow-hidden p-5 sm:p-6">
      <div className="absolute inset-x-0 top-0 h-[3px] bg-accent" />

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border badge-tone-accent">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-fg sm:text-base">Analisis Kesiapan &amp; Passing Grade</h2>
            <p className="text-xs text-muted">Evaluasi otomatis dari 3 percobaan SKD resmi terakhir</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <Badge tone={analysis.trend.dir === 'up' ? 'ok' : analysis.trend.dir === 'down' ? 'bad' : 'neutral'}>
            <TrendIcon className="h-3 w-3" />
            {analysis.trend.label}
          </Badge>
          <Badge tone={analysis.tone === 'muted' ? 'neutral' : analysis.tone}>
            {analysis.status}
          </Badge>
        </div>
      </div>

      {/* Ring + Summary */}
      <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        <div className="shrink-0">
          <ScoreRing
            pct={readinessPct}
            bigValue={analysis.avgSkd ?? '—'}
            label="Rata SKD"
            subLabel={analysis.avgSkd != null ? `${readinessPct}% dari 550` : 'Belum ada tes'}
            tone={analysis.tone}
          />
        </div>

        <div className="min-w-0 flex-1 space-y-2.5 text-center sm:text-left">
          <p className="text-sm font-semibold leading-relaxed text-fg">{analysis.summary}</p>
          {analysis.reasons.length > 0 && (
            <ul className="space-y-1.5 text-left text-xs text-muted">
              {analysis.reasons.map((r, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* 3 Passing Grade Meters (TWK / TIU / TKP) */}
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <PgMeter
          code="TWK"
          name="Wawasan Kebangsaan"
          value={analysis.avgTwk}
          pg={analysis.pgMap.TWK}
          max={150}
          barColor="bg-warn"
        />
        <PgMeter
          code="TIU"
          name="Intelegensia Umum"
          value={analysis.avgTiu}
          pg={analysis.pgMap.TIU}
          max={175}
          barColor="bg-cyan"
        />
        <PgMeter
          code="TKP"
          name="Karakteristik Pribadi"
          value={analysis.avgTkp}
          pg={analysis.pgMap.TKP}
          max={225}
          barColor="bg-violet"
        />
      </div>

      {/* 3 Materi Prioritas */}
      {analysis.weakest.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <div className="flex items-center gap-2 text-xs font-bold text-warn">
            <AlertCircle className="h-4 w-4" />
            <span>3 Sub-Materi Prioritas Latihan</span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {analysis.weakest.map((w) => (
              <div
                key={w.sub}
                className="min-w-0 rounded-xl border border-line bg-canvas p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 break-words font-bold text-fg">{w.sub}</span>
                  <span className="shrink-0 rounded-md border badge-tone-bad px-1.5 py-0.5 font-mono font-bold tabular-nums">
                    {w.pct}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                  <div
                    className="h-full rounded-full bg-bad"
                    style={{ width: `${Math.max(6, w.pct)}%` }}
                  />
                </div>
                <p className="mt-2 leading-relaxed text-muted">{w.advice}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
