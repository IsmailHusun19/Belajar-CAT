import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Ticket,
  Clock,
  ShieldCheck,
  Brain,
  Users,
  CheckCircle2,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Eye,
  Shuffle,
  Sparkles,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import Badge, { categoryTone } from '../components/ui/Badge.jsx'
import { SUBTEST_EXAMS, getExamPacks, getTicketCost } from '../config/exam.js'
import { useStore } from '../hooks/useStore.jsx'

const SUBTESTS = [
  {
    key: 'TWK',
    icon: ShieldCheck,
    tone: 'warn',
    bar: 'bg-warn',
    iconBox: 'badge-tone-warn',
    desc: 'Nasionalisme, Integritas, Bela Negara, Empat Konsensus Kebangsaan & Bahasa Indonesia.',
  },
  {
    key: 'TIU',
    icon: Brain,
    tone: 'cyan',
    bar: 'bg-cyan',
    iconBox: 'badge-tone-cyan',
    desc: 'Verbal, Numerik & Figural bergambar (silogisme, induktif, deret, matriks & serial gambar).',
  },
  {
    key: 'TKP',
    icon: Users,
    tone: 'violet',
    bar: 'bg-violet',
    iconBox: 'badge-tone-violet',
    desc: 'Pelayanan Publik, Jejaring Kerja, Sosial Budaya, Adaptasi TIK, Profesionalisme & Anti Radikalisme.',
  },
]

const VALID_SUBS = ['TWK', 'TIU', 'TKP']

export default function PracticePage() {
  const navigate = useNavigate()
  const { kategori } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const { meta, activeProfile, loadingProfile } = useStore()

  const paramCat = String(kategori || searchParams.get('tab') || '').toUpperCase()
  const [activeTab, setActiveTab] = useState(VALID_SUBS.includes(paramCat) ? paramCat : 'ALL')

  useEffect(() => {
    if (!loadingProfile && !activeProfile) navigate('/', { replace: true })
  }, [loadingProfile, activeProfile, navigate])

  useEffect(() => {
    const next = String(kategori || searchParams.get('tab') || '').toUpperCase()
    if (next === 'SKD') {
      navigate('/tryout-skd', { replace: true })
      return
    }
    setActiveTab(VALID_SUBS.includes(next) ? next : 'ALL')
  }, [kategori, searchParams, navigate])

  const statsByCat = useMemo(() => {
    const attempts = activeProfile?.attempts || []
    const result = {}
    for (const key of VALID_SUBS) {
      const packs = getExamPacks(key)
      const byId = new Map()
      let bestOverall = null
      for (const a of attempts) {
        if (a.type !== key) continue
        const pid = a.formasiId || packs[0]?.id
        const prev = byId.get(pid)
        bestOverall = bestOverall === null ? a.total : Math.max(bestOverall, a.total)
        if (!prev) {
          byId.set(pid, { count: 1, bestTotal: a.total, bestPassed: a.passed, lastAttempt: a })
        } else {
          byId.set(pid, {
            count: prev.count + 1,
            bestTotal: Math.max(prev.bestTotal, a.total),
            bestPassed: prev.bestPassed || a.passed,
            lastAttempt: a,
          })
        }
      }
      result[key] = { byId, completedCount: byId.size, bestOverall }
    }
    return result
  }, [activeProfile])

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

  const paywallEnabled = meta?.payment?.enabled !== false
  const ticketCost = getTicketCost('TWK')
  const userTickets = Number(activeProfile.tickets || 0)
  const isUnlimited = Boolean(activeProfile.isUnlimited)
  const showUnlimited = isUnlimited || userTickets >= 900000
  const isPremium = Boolean(activeProfile.isPremium || activeProfile.isVipBuyer || isUnlimited || userTickets > 0)
  const isLocked = paywallEnabled && !isUnlimited && userTickets < ticketCost

  const totalCompleted = VALID_SUBS.reduce((s, k) => s + (statsByCat[k]?.completedCount || 0), 0)
  const totalPacks = VALID_SUBS.reduce((s, k) => s + getExamPacks(k).length, 0)
  const visibleSubtests = activeTab === 'ALL' ? SUBTESTS : SUBTESTS.filter((s) => s.key === activeTab)

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab)
    if (kategori) {
      navigate(nextTab === 'ALL' ? '/latihan-subtes' : `/latihan-subtes?tab=${nextTab}`, { replace: true })
    } else if (nextTab === 'ALL') {
      setSearchParams({}, { replace: true })
    } else {
      setSearchParams({ tab: nextTab }, { replace: true })
    }
  }

  return (
    <AppShell>
      <div className="animate-fade-in space-y-6">
        {/* Header */}
        <section className="card relative overflow-hidden p-5 sm:p-7">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-cyan" />

          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="cyan">TWK · TIU · TKP Terpisah</Badge>
                <Badge tone={isLocked ? 'warn' : 'ok'}>
                  {isLocked ? <Lock className="h-3 w-3" /> : <Ticket className="h-3 w-3" />}
                  {ticketCost} Tiket / Percobaan
                </Badge>
                <Badge tone="neutral">Mode Latihan · Tidak Masuk Statistik</Badge>
              </div>
              <h1 className="font-editorial text-2xl font-semibold tracking-tight text-fg sm:text-4xl">
                Latihan Subtes SKD
              </h1>
              <p className="max-w-2xl text-xs leading-relaxed text-muted sm:text-sm">
                Asah satu bidang tertentu (TWK, TIU, atau TKP) secara fokus dengan 3 versi paket per subtes. Urutan soal dan opsi A–E diacak otomatis di setiap percobaan.
              </p>
            </div>

            <Link
              to="/tiket"
              className="flex shrink-0 items-center gap-3 self-start rounded-2xl border border-line-strong bg-canvas px-4 py-3 transition hover:border-accent lg:self-auto"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border badge-tone-accent">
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

          {/* Filter Tab Subtes + Progres */}
          <div className="mt-5 flex flex-col justify-between gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
            <div className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-elevated p-1 text-xs">
              {[
                { key: 'ALL', label: `Semua (${totalPacks})` },
                { key: 'TWK', label: 'TWK · 30 Soal' },
                { key: 'TIU', label: 'TIU · 35 Soal' },
                { key: 'TKP', label: 'TKP · 45 Soal' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => handleTabChange(t.key)}
                  className={clsx(
                    'shrink-0 cursor-pointer rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap transition',
                    activeTab === t.key
                      ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                      : 'text-muted hover:text-fg'
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
              <span>
                Selesai:{' '}
                <strong className="font-mono text-fg tabular-nums">
                  {totalCompleted}/{totalPacks}
                </strong>{' '}
                paket
              </span>
              <span className="hidden items-center gap-1 text-faint sm:inline-flex">
                <Shuffle className="h-3.5 w-3.5 text-accent" />
                Soal &amp; opsi acak
              </span>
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
                      ? 'Latihan Subtes Terkunci (Akun Free)'
                      : `Saldo Tiket Belum Cukup (Butuh ${ticketCost} Tiket)`}
                  </p>
                  <p className="mt-0.5 text-muted">
                    Setiap percobaan latihan subtes membutuhkan {ticketCost} tiket. Beli paket tiket mulai Rp 2.000 untuk membuka semua subtes sekaligus bonus 20 Latihan Cepat unlimited.
                  </p>
                </div>
              </div>
              <Link to="/tiket" className="btn-primary shrink-0 px-4 py-2 text-xs">
                <Sparkles className="h-3.5 w-3.5" />
                Beli Tiket
              </Link>
            </div>
          )}
        </section>

        {/* Daftar Paket per Subtes */}
        <div className="space-y-7">
          {visibleSubtests.map((sub) => {
            const cfg = SUBTEST_EXAMS[sub.key]
            const packs = getExamPacks(sub.key)
            const statGroup = statsByCat[sub.key]
            const Icon = sub.icon

            return (
              <section key={sub.key} className="space-y-3.5">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                  <div className="flex items-start gap-3">
                    <span className={clsx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border', sub.iconBox)}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-extrabold text-fg sm:text-lg">
                          {sub.key} — {cfg.nama}
                        </h2>
                        <Badge tone="ok">PG {cfg.passingGrade}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">{sub.desc}</p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 text-xs text-faint tabular-nums">
                    <span>
                      Progres:{' '}
                      <strong className="font-mono text-fg">
                        {statGroup.completedCount}/{packs.length}
                      </strong>
                    </span>
                    {statGroup.bestOverall !== null && (
                      <span>
                        · Terbaik{' '}
                        <strong className="font-mono text-ok">
                          {statGroup.bestOverall}/{cfg.maxSkor}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {packs.map((pack) => {
                    const stat = statGroup.byId.get(pack.id)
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
                        <div className={`absolute inset-x-0 top-0 h-[3px] ${sub.bar}`} />

                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={clsx(
                                  'flex h-9 w-9 items-center justify-center rounded-xl border font-mono text-xs font-extrabold',
                                  isLocked ? 'badge-tone-warn' : isDone ? 'badge-tone-ok' : sub.iconBox
                                )}
                              >
                                {isLocked ? <Lock className="h-4 w-4" /> : `#${pack.number}`}
                              </span>
                              <div>
                                <h3 className="text-base font-extrabold text-fg">{pack.nama}</h3>
                                <span className="text-[11px] text-faint">
                                  {pack.totalSoal} Soal · {pack.durasiMenit} mnt / Bebas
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
                              <Badge tone={categoryTone(sub.key)}>{ticketCost} Tiket</Badge>
                            )}
                          </div>

                          <p className="mt-3 text-xs leading-relaxed text-muted">{pack.fokus}</p>

                          <div className="mt-4 flex flex-wrap gap-1.5">
                            <Badge tone="neutral">{pack.totalSoal} Butir</Badge>
                            <Badge tone="neutral">
                              <Clock className="h-3 w-3" />
                              {pack.durasiMenit} mnt
                            </Badge>
                            <Badge tone="ok">PG {pack.passingGrade}</Badge>
                          </div>

                          <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-canvas px-3 py-2 text-xs">
                            {isDone ? (
                              <>
                                <span className="text-muted">Terbaik ({stat.count}×)</span>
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
                              Beli Tiket ({ticketCost} Tiket)
                            </Link>
                          ) : (
                            <>
                              <Link
                                to={`/ujian/${sub.key}/${pack.id}`}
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
                                    Mulai ({ticketCost} Tiket)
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
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </AppShell>
  )
}
