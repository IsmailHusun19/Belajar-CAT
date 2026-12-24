import { useEffect, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Play,
  RotateCcw,
  Eye,
  Lock,
  Ticket,
  Clock,
  Shuffle,
  CheckCircle2,
  Layers,
  Trophy,
  Loader2,
  Sparkles,
  BarChart3,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import Badge from '../components/ui/Badge.jsx'
import { SKD, getExamPacks, getTicketCost } from '../config/exam.js'
import { useStore } from '../hooks/useStore.jsx'

export default function TryoutSkdPage() {
  const navigate = useNavigate()
  const { meta, activeProfile, loadingProfile } = useStore()

  useEffect(() => {
    if (!loadingProfile && !activeProfile) navigate('/', { replace: true })
  }, [loadingProfile, activeProfile, navigate])

  const packs = getExamPacks('SKD')

  const packStats = useMemo(() => {
    const attempts = (activeProfile?.attempts || []).filter((a) => a.type === 'SKD')
    const byId = new Map()
    let bestOverall = null
    for (const a of attempts) {
      const id = a.formasiId || packs[0]?.id
      bestOverall = bestOverall === null ? a.total : Math.max(bestOverall, a.total)
      const prev = byId.get(id)
      if (!prev) {
        byId.set(id, { count: 1, bestTotal: a.total, bestPassed: a.passed, lastAttempt: a })
      } else {
        byId.set(id, {
          count: prev.count + 1,
          bestTotal: Math.max(prev.bestTotal, a.total),
          bestPassed: prev.bestPassed || a.passed,
          lastAttempt: a,
        })
      }
    }
    return { byId, completedCount: byId.size, totalAttempts: attempts.length, bestOverall }
  }, [activeProfile, packs])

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

  const ticketCost = getTicketCost('SKD')
  const paywallEnabled = meta?.payment?.enabled !== false
  const userTickets = Number(activeProfile.tickets || 0)
  const isUnlimited = Boolean(activeProfile.isUnlimited)
  const showUnlimited = isUnlimited || userTickets >= 900000
  const isPremium = Boolean(activeProfile.isPremium || activeProfile.isVipBuyer || isUnlimited || userTickets > 0)
  const isLocked = paywallEnabled && !isUnlimited && userTickets < ticketCost
  const pct = packs.length > 0 ? Math.round((packStats.completedCount / packs.length) * 100) : 0

  return (
    <AppShell>
      <div className="animate-fade-in space-y-6">
        {/* Hero Tryout SKD Penuh */}
        <section className="card relative overflow-hidden p-5 sm:p-7">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-accent" />

          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="accent">
                  <Layers className="h-3.5 w-3.5" />
                  Simulasi Penuh · 110 Soal · 100 Menit
                </Badge>
                <Badge tone={isLocked ? 'warn' : 'ok'}>
                  {isLocked ? <Lock className="h-3 w-3" /> : <Ticket className="h-3 w-3" />}
                  {ticketCost} Tiket / Percobaan
                </Badge>
                <Badge tone="cyan">
                  <BarChart3 className="h-3 w-3" />
                  Masuk Statistik &amp; Kartu Skor
                </Badge>
              </div>
              <h1 className="font-editorial text-2xl font-semibold tracking-tight text-fg sm:text-4xl">
                Tryout SKD Penuh
              </h1>
              <p className="max-w-2xl text-xs leading-relaxed text-muted sm:text-sm">
                Ujian simulasi SKD utuh tanpa pemisah (TWK 30 + TIU 35 + TKP 45 = 110 soal) sesuai standar CAT BKN. Skor langsung masuk grafik progres, Analisis Siap CPNS, dan bisa diunduh sebagai Kartu Skor PNG.
              </p>
            </div>

            <Link
              to="/tiket"
              className="flex shrink-0 items-center gap-3 self-start rounded-2xl border border-line-strong bg-canvas px-4 py-3 transition hover:border-accent lg:self-auto"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border badge-tone-ok">
                <Ticket className="h-5 w-5" />
              </span>
              <div>
                <div className="text-[11px] text-faint">Saldo Tiket Anda</div>
                <div className="font-mono text-lg font-extrabold text-fg tabular-nums">
                  {showUnlimited ? '∞ Unlimited' : `${userTickets.toLocaleString('id-ID')} Tiket`}
                </div>
              </div>
            </Link>
          </div>

          {/* Ringkasan Komposisi & Ambang Batas BKN */}
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {SKD.bagian.map((bag) => (
              <div key={bag.kategori} className="rounded-xl border border-line bg-canvas px-3.5 py-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-fg">
                  <span>{bag.kategori}</span>
                  <span className="font-mono text-accent tabular-nums">PG {bag.passingGrade}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-muted tabular-nums">
                  {bag.jumlah} soal · maks {bag.maxSkor}
                </div>
              </div>
            ))}
            <div className="rounded-xl border border-line bg-canvas px-3.5 py-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-fg">
                <span>Total SKD</span>
                <span className="font-mono text-ok tabular-nums">Maks {SKD.maxSkor}</span>
              </div>
              <div className="mt-0.5 text-[11px] text-muted tabular-nums">
                {SKD.totalSoal} soal · {SKD.durasiMenit} mnt / Bebas
              </div>
            </div>
          </div>

          {/* Progress bar 3 paket */}
          <div className="mt-4 rounded-2xl border border-line bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 font-bold text-fg">
                <Trophy className="h-4 w-4 text-warn" />
                Progres:{' '}
                <span className="font-mono text-accent tabular-nums">{packStats.completedCount}</span> / {packs.length}{' '}
                Paket Selesai
                {packStats.bestOverall !== null && (
                  <span className="font-normal text-muted">
                    · Terbaik <strong className="font-mono text-ok">{packStats.bestOverall}/{SKD.maxSkor}</strong>
                  </span>
                )}
              </span>
              <span className="inline-flex items-center gap-1 text-muted">
                <Shuffle className="h-3.5 w-3.5 text-accent" />
                Urutan soal &amp; opsi A–E diacak setiap coba
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className="h-full rounded-full bg-accent transition-all duration-500"
                style={{ width: `${Math.max(pct > 0 ? 6 : 0, pct)}%` }}
              />
            </div>
          </div>

          {isLocked && (
            <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl border badge-tone-warn p-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-warn/30 bg-surface text-warn">
                  <Lock className="h-4 w-4" />
                </span>
                <div className="text-xs">
                  <p className="font-bold text-fg">
                    {!isPremium
                      ? 'Tryout SKD Penuh Terkunci (Akun Free)'
                      : `Saldo Tiket Belum Cukup (Butuh ${ticketCost} Tiket)`}
                  </p>
                  <p className="mt-0.5 text-muted">
                    Setiap percobaan Tryout SKD Penuh membutuhkan {ticketCost} tiket (saldo Anda {userTickets} tiket). Beli paket tiket mulai Rp 2.000 untuk membuka akses penuh.
                  </p>
                </div>
              </div>
              <Link to="/tiket" className="btn-primary shrink-0 px-4 py-2 text-xs">
                <Sparkles className="h-3.5 w-3.5" />
                Beli Tiket Sekarang
              </Link>
            </div>
          )}
        </section>

        {/* Grid 3 Paket Tryout SKD Full */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {packs.map((pack) => {
            const stat = packStats.byId.get(pack.id)
            const isDone = Boolean(stat)

            return (
              <article
                key={pack.id}
                className={clsx(
                  'card relative flex flex-col justify-between overflow-hidden p-5 transition',
                  isLocked
                    ? 'opacity-90'
                    : isDone
                      ? 'border-ok/40 hover:border-ok'
                      : 'hover:border-line-strong'
                )}
              >
                <div className="absolute inset-x-0 top-0 h-[3px] bg-accent" />

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={clsx(
                          'flex h-9 w-9 items-center justify-center rounded-xl border font-mono text-xs font-extrabold',
                          isLocked ? 'badge-tone-warn' : isDone ? 'badge-tone-ok' : 'badge-tone-accent'
                        )}
                      >
                        {isLocked ? <Lock className="h-4 w-4" /> : `#${pack.number}`}
                      </span>
                      <div>
                        <h2 className="text-base font-extrabold text-fg">{pack.nama}</h2>
                        <span className="text-[11px] text-faint">
                          {pack.totalSoal} Soal · {pack.durasiMenit} Menit / Bebas
                        </span>
                      </div>
                    </div>

                    {isLocked ? (
                      <Badge tone="warn">
                        <Lock className="h-3 w-3" />
                        Terkunci
                      </Badge>
                    ) : isDone ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-ok" />
                    ) : (
                      <Badge tone="accent">{ticketCost} Tiket</Badge>
                    )}
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-muted">{pack.fokus}</p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    <Badge tone="neutral">{pack.totalSoal} Butir</Badge>
                    <Badge tone="neutral">
                      <Clock className="h-3 w-3" />
                      {pack.durasiMenit} mnt
                    </Badge>
                    <Badge tone="cyan">TWK · TIU · TKP</Badge>
                  </div>

                  <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-canvas px-3 py-2 text-xs">
                    {isDone ? (
                      <>
                        <span className="text-muted">
                          Terbaik ({stat.count}×){' '}
                          <span className={stat.bestPassed ? 'font-semibold text-ok' : 'font-semibold text-bad'}>
                            · {stat.bestPassed ? 'Lulus PG' : 'Belum PG'}
                          </span>
                        </span>
                        <span className="font-mono font-bold text-ok tabular-nums">
                          {stat.bestTotal}/{pack.maxSkor}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-faint">Biaya per coba</span>
                        <span className="font-bold text-accent">{ticketCost} Tiket</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-2">
                  {isLocked ? (
                    <Link
                      to="/tiket"
                      className="btn-ghost w-full badge-tone-warn py-2.5 text-xs hover:brightness-95"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      {!isPremium ? `Terkunci · Beli Tiket (${ticketCost})` : `Butuh ${ticketCost} Tiket · Isi Saldo`}
                    </Link>
                  ) : (
                    <>
                      <Link
                        to={`/ujian/SKD/${pack.id}`}
                        className={clsx('flex-1 py-2.5 text-xs', isDone ? 'btn-ghost' : 'btn-primary')}
                      >
                        {isDone ? (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Ulangi ({ticketCost} Tiket)
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" />
                            Mulai Tryout ({ticketCost} Tiket)
                          </>
                        )}
                      </Link>
                      {isDone && stat.lastAttempt?.id && (
                        <Link
                          to={`/hasil/${stat.lastAttempt.id}`}
                          title="Lihat hasil & pembahasan terakhir"
                          className="btn-ghost px-3 py-2.5 text-xs text-accent"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                      )}
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </section>
      </div>
    </AppShell>
  )
}
