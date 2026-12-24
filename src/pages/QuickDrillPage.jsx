import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Zap,
  Play,
  CheckCircle2,
  Eye,
  Clock,
  Sparkles,
  RotateCcw,
  Loader2,
  Trophy,
  Lock,
  Unlock,
  Infinity as InfinityIcon,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import Badge from '../components/ui/Badge.jsx'
import { SKD_DRILLS, FREE_DRILL_LIMIT } from '../config/exam.js'
import { useStore } from '../hooks/useStore.jsx'

export default function QuickDrillPage() {
  const navigate = useNavigate()
  const { meta, activeProfile, loadingProfile } = useStore()
  const [filter, setFilter] = useState('ALL') // ALL | TODO | DONE

  useEffect(() => {
    if (!loadingProfile && !activeProfile) navigate('/', { replace: true })
  }, [loadingProfile, activeProfile, navigate])

  const paywallEnabled = meta?.payment?.enabled !== false
  const freeLimit = Number(meta?.payment?.freeDrillLimit || FREE_DRILL_LIMIT)
  const isPremium = Boolean(
    activeProfile?.isPremium || activeProfile?.isVipBuyer || activeProfile?.isUnlimited || Number(activeProfile?.tickets || 0) > 0
  )

  const drillStats = useMemo(() => {
    const attempts = (activeProfile?.attempts || []).filter((a) => a.type === 'LATIHAN_SKD')
    const byId = new Map()
    for (const a of attempts) {
      const id = a.formasiId || 'latihan-01'
      const prev = byId.get(id)
      if (!prev) {
        byId.set(id, { count: 1, bestTotal: a.total, bestSkala100: a.skala100, lastAttempt: a })
      } else {
        byId.set(id, {
          count: prev.count + 1,
          bestTotal: Math.max(prev.bestTotal, a.total),
          bestSkala100: Math.max(prev.bestSkala100, a.skala100),
          lastAttempt: a,
        })
      }
    }
    const completedCount = byId.size
    const avgBest =
      completedCount > 0
        ? Number(
            (
              [...byId.values()].reduce((sum, x) => sum + Number(x.bestTotal || 0), 0) /
              completedCount
            ).toFixed(1)
          )
        : null
    const accessibleDrills =
      !paywallEnabled || isPremium
        ? SKD_DRILLS
        : SKD_DRILLS.filter((d) => d.number <= freeLimit)
    const nextDrill = accessibleDrills.find((d) => !byId.has(d.id)) || accessibleDrills[0] || SKD_DRILLS[0]
    return { byId, completedCount, avgBest, nextDrill }
  }, [activeProfile, paywallEnabled, isPremium, freeLimit])

  if (loadingProfile) {
    return (
      <AppShell>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
        </div>
      </AppShell>
    )
  }

  if (!activeProfile) return null

  const pct = Math.round((drillStats.completedCount / SKD_DRILLS.length) * 100)
  const visibleDrills = SKD_DRILLS.filter((d) => {
    const done = drillStats.byId.has(d.id)
    if (filter === 'DONE') return done
    if (filter === 'TODO') return !done
    return true
  })

  return (
    <AppShell>
      <div className="animate-fade-in space-y-6">
        {/* Hero Progress 20 Paket Latihan Cepat SKD */}
        <section className="card relative overflow-hidden p-5 sm:p-7">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-accent" />

          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="cyan">
                  <Zap className="h-3.5 w-3.5" />
                  Khusus SKD · 20 Paket × 5 Soal
                </Badge>
                {isPremium || !paywallEnabled ? (
                  <Badge tone="ok">
                    <Unlock className="h-3 w-3" />
                    Premium · Unlimited 0 Tiket
                  </Badge>
                ) : (
                  <Badge tone="warn">
                    <Lock className="h-3 w-3" />
                    Free: #1–#{freeLimit} Gratis
                  </Badge>
                )}
              </div>
              <h1 className="font-editorial text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                Latihan Cepat SKD Campuran
              </h1>
              <p className="max-w-2xl text-xs leading-relaxed text-muted sm:text-sm">
                20 paket latihan singkat berisi masing-masing <strong className="text-fg">5 soal campuran TWK, TIU &amp; TKP 2026</strong> yang diundi acak dari seluruh <strong className="text-fg">740 bank soal SKD terbaru</strong> tanpa duplikat antar paket. Urutan soal &amp; opsi A–E diacak setiap percobaan.
              </p>
            </div>

            <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
              <Link
                to={`/ujian/LATIHAN_SKD/${drillStats.nextDrill.id}`}
                className="btn-primary px-5 py-3 text-xs sm:text-sm"
              >
                <Play className="h-4 w-4" />
                {drillStats.completedCount === 0
                  ? 'Mulai Latihan #1'
                  : `Lanjut ${drillStats.nextDrill.nama}`}
              </Link>
            </div>
          </div>

          {paywallEnabled && (
            <div
              className={clsx(
                'mt-5 flex flex-col items-start justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center',
                isPremium ? 'badge-tone-ok' : 'badge-tone-warn'
              )}
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface">
                  {isPremium ? <InfinityIcon className="h-5 w-5 text-ok" /> : <Lock className="h-4 w-4 text-warn" />}
                </span>
                <div className="text-xs leading-relaxed">
                  {isPremium ? (
                    <>
                      <p className="font-bold text-fg">
                        Status Akun Premium Aktif — Seluruh 20 Latihan Terbuka Tanpa Batas!
                      </p>
                      <p className="mt-0.5 text-muted">
                        Semua paket <strong className="text-fg">Latihan SKD #1 – #20</strong> terbuka penuh dengan{' '}
                        <strong className="text-ok">percobaan tanpa batas (unlimited / 0 tiket)</strong>.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-bold text-fg">
                        Buka Semua Latihan #1–#20 &amp; Unlimited Percobaan dengan Paket Tiket Apapun!
                      </p>
                      <p className="mt-0.5 text-muted">
                        Akun Free hanya dapat mengakses <strong className="text-fg">Latihan #1 – #{freeLimit}</strong>. Cukup beli{' '}
                        <strong className="text-fg">paket tiket apapun (mulai Rp 2.000)</strong>, maka akun otomatis jadi{' '}
                        <strong className="text-ok">Premium</strong>: seluruh 20 latihan terbuka permanen &amp; bisa diulang{' '}
                        <strong className="text-accent">unlimited tanpa potong tiket</strong>!
                      </p>
                    </>
                  )}
                </div>
              </div>
              {!isPremium && (
                <Link to="/tiket" className="btn-primary shrink-0 px-4 py-2 text-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  Upgrade Premium (Rp 2.000)
                </Link>
              )}
            </div>
          )}

          {/* Progress Bar Penyelesaian */}
          <div className="mt-5 rounded-2xl border border-line bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-fg">
                <Trophy className="h-4 w-4 text-warn" />
                <span>
                  Progres Latihan: <span className="font-mono text-accent tabular-nums">{drillStats.completedCount}</span> / 20 Paket ({drillStats.completedCount * 5} / 100 soal)
                </span>
              </div>
              <div className="flex items-center gap-3 text-muted tabular-nums">
                {drillStats.avgBest !== null && (
                  <span>
                    Rata-rata terbaik: <strong className="font-mono text-ok">{drillStats.avgBest}/25</strong>
                  </span>
                )}
                <span className="font-mono font-extrabold text-fg">{pct}%</span>
              </div>
            </div>
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className="h-full rounded-full bg-accent transition-all duration-500"
                style={{ width: `${Math.max(pct > 0 ? 4 : 0, pct)}%` }}
              />
            </div>
          </div>
        </section>

        {/* Bar Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-xl border border-line bg-elevated p-1 text-xs">
            {[
              ['ALL', `Semua (${SKD_DRILLS.length})`],
              ['TODO', `Belum (${SKD_DRILLS.length - drillStats.completedCount})`],
              ['DONE', `Selesai (${drillStats.completedCount})`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={clsx(
                  'cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition',
                  filter === key
                    ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                    : 'text-muted hover:text-fg'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs text-faint">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            Mendukung mode Dengan Waktu (5 mnt) &amp; Tanpa Waktu
          </span>
        </div>

        {/* Grid 20 Kartu Latihan */}
        {visibleDrills.length === 0 ? (
          <div className="card py-12 text-center text-xs text-muted">
            Tidak ada paket latihan pada filter ini.
          </div>
        ) : (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {visibleDrills.map((d) => {
              const stat = drillStats.byId.get(d.id)
              const isDone = Boolean(stat)
              const passedBest = isDone && stat.bestSkala100 >= 70
              const isLocked = paywallEnabled && d.number > freeLimit && !isPremium

              return (
                <article
                  key={d.id}
                  className={clsx(
                    'card relative flex flex-col justify-between overflow-hidden p-4 transition-all duration-150',
                    isLocked
                      ? 'bg-canvas opacity-90'
                      : isDone
                        ? 'border-ok/40 hover:border-ok'
                        : 'hover:border-line-strong'
                  )}
                >
                  <div
                    className={clsx(
                      'absolute inset-x-0 top-0 h-[2.5px]',
                      isLocked ? 'bg-warn/70' : isDone ? 'bg-ok' : 'bg-accent'
                    )}
                  />

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-fg tabular-nums">
                        <span
                          className={clsx(
                            'flex h-7 w-7 items-center justify-center rounded-lg border font-mono text-[11px] font-extrabold',
                            isLocked
                              ? 'badge-tone-warn'
                              : isDone
                                ? 'badge-tone-ok'
                                : 'badge-tone-accent'
                          )}
                        >
                          {isLocked ? <Lock className="h-3.5 w-3.5" /> : `#${String(d.number).padStart(2, '0')}`}
                        </span>
                        <span>{d.nama}</span>
                      </span>

                      {isLocked ? (
                        <span className="inline-flex items-center gap-1 rounded-md border badge-tone-warn px-1.5 py-0.5 text-[10px] font-bold">
                          <Lock className="h-2.5 w-2.5" />
                          Premium
                        </span>
                      ) : isDone ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />
                      ) : (
                        <span className="rounded-md border badge-tone-ok px-1.5 py-0.5 text-[10px] font-semibold">
                          {d.number <= freeLimit ? 'Gratis' : 'Unlimited'}
                        </span>
                      )}
                    </div>

                    <p className="mt-2.5 line-clamp-2 min-h-[32px] text-[11px] leading-relaxed text-muted">
                      {d.fokus}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1">
                      <span className="rounded-md border badge-tone-warn px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums">
                        TWK {d.komposisi.TWK}
                      </span>
                      <span className="rounded-md border badge-tone-cyan px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums">
                        TIU {d.komposisi.TIU}
                      </span>
                      <span className="rounded-md border badge-tone-violet px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums">
                        TKP {d.komposisi.TKP}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[11px]">
                      {isLocked ? (
                        <>
                          <span className="inline-flex items-center gap-1 font-medium text-warn">
                            <Lock className="h-3 w-3" /> Terkunci
                          </span>
                          <span className="text-faint">Khusus Premium</span>
                        </>
                      ) : isDone ? (
                        <>
                          <span className="text-muted">Terbaik:</span>
                          <span
                            className={clsx(
                              'font-mono font-bold tabular-nums',
                              passedBest ? 'text-ok' : 'text-warn'
                            )}
                          >
                            {stat.bestTotal}/25 ({stat.count}×)
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 text-faint">
                            <Clock className="h-3 w-3" /> 5 mnt / Bebas
                          </span>
                          <span className="font-semibold text-ok">0 Tiket</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-1.5">
                    {isLocked ? (
                      <Link
                        to="/tiket"
                        className="btn-ghost min-h-[36px] flex-1 badge-tone-warn px-3 py-1.5 text-xs hover:brightness-95"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Buka Premium
                      </Link>
                    ) : (
                      <>
                        <Link
                          to={`/ujian/LATIHAN_SKD/${d.id}`}
                          className={clsx(
                            'min-h-[36px] flex-1 px-3 py-1.5 text-xs',
                            isDone ? 'btn-ghost' : 'btn-primary'
                          )}
                        >
                          {isDone ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" />
                              Ulangi
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" />
                              Mulai
                            </>
                          )}
                        </Link>

                        {isDone && stat.lastAttempt?.id && (
                          <Link
                            to={`/hasil/${stat.lastAttempt.id}`}
                            title="Lihat hasil & pembahasan terakhir"
                            className="btn-ghost min-h-[36px] px-2.5 py-1.5 text-xs text-accent"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </>
                    )}
                  </div>
                </article>
              )
            })}
          </section>
        )}
      </div>
    </AppShell>
  )
}
