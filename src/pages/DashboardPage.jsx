import { useEffect, useMemo, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  PlayCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  Award,
  BarChart3,
  Target,
  Eye,
  BookOpen,
  Briefcase,
  Clock,
  Loader2,
  RefreshCw,
  Ticket,
  Cloud,
  Infinity as InfinityIcon,
  PauseCircle,
  User,
  Trash2,
  Share2,
  ArrowRight,
  Filter,
  SearchCheck,
  CheckSquare,
  Square,
  ListChecks,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import SimulationNotice from '../components/ui/SimulationNotice.jsx'
import CpnsTimelineCountdown from '../components/ui/CpnsTimelineCountdown.jsx'
import StatCard from '../components/ui/StatCard.jsx'
import ModalDialog from '../components/ui/ModalDialog.jsx'
import Badge, { categoryTone } from '../components/ui/Badge.jsx'
import {
  SkdProgressChart,
  SkdSubtestTrendChart,
  SkbProgressChart,
} from '../components/charts/ProgressChart.jsx'
import SubtestChart from '../components/charts/SubtestChart.jsx'
import AbilityRadar from '../components/charts/AbilityRadar.jsx'
import ReadinessShowcase from '../components/charts/ReadinessShowcase.jsx'
import MasteryBreakdown from '../components/charts/MasteryBreakdown.jsx'
import { useStore } from '../hooks/useStore.jsx'
import { analyzeUser } from '../lib/analysis.js'
import { loadStatExclusions, saveStatExclusions } from '../lib/localSession.js'
import { formatDateShort, formatDuration, formatDurationHuman } from '../lib/shuffle.js'

export default function DashboardPage() {
  const navigate = useNavigate()
  const {
    meta,
    activeProfile,
    loadingProfile,
    refreshProfile,
    activeSession,
    resumeServerExam,
    finalizeExpiredSession,
    discardServerSession,
  } = useStore()

  const [skbFormasiFilter, setSkbFormasiFilter] = useState('ALL')
  const [progressTab, setProgressTab] = useState('SKD')
  const [radarTab, setRadarTab] = useState('SKD')
  const [historyFilter, setHistoryFilter] = useState('SIMULASI')
  const [refreshing, setRefreshing] = useState(false)
  const [resumingId, setResumingId] = useState(null)
  const [discardingId, setDiscardingId] = useState(null)
  const [resumeError, setResumeError] = useState('')
  const [excludedIds, setExcludedIds] = useState(() => new Set())
  const [statPickerOpen, setStatPickerOpen] = useState(false)

  useEffect(() => {
    if (!loadingProfile && !activeProfile) navigate('/', { replace: true })
  }, [loadingProfile, activeProfile, navigate])

  useEffect(() => {
    setExcludedIds(new Set(loadStatExclusions(activeProfile?.key)))
  }, [activeProfile?.key])

  const toggleStatInclude = (id) => {
    setExcludedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      saveStatExclusions(activeProfile?.key, [...next])
      return next
    })
  }

  const setStatExclusions = (ids) => {
    const next = new Set(ids)
    saveStatExclusions(activeProfile?.key, [...next])
    setExcludedIds(next)
  }

  // Statistik hanya menghitung ujian yang dipilih peserta (yang tidak dikecualikan).
  const includedAttempts = useMemo(
    () => (activeProfile?.attempts || []).filter((a) => !excludedIds.has(a.id)),
    [activeProfile, excludedIds]
  )

  const analysis = useMemo(
    () => analyzeUser(includedAttempts, skbFormasiFilter),
    [includedAttempts, skbFormasiFilter]
  )

  if (loadingProfile) {
    return (
      <AppShell>
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted">
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
          <span className="text-sm">Memuat dashboard peserta dari database...</span>
        </div>
      </AppShell>
    )
  }

  if (!activeProfile) return null

  const attempts = [...(activeProfile.attempts || [])].reverse()
  const simulationAttempts = attempts.filter((a) => a.type === 'SKD' || a.type === 'SKB')
  const practiceAttempts = attempts.filter((a) => a.type !== 'SKD' && a.type !== 'SKB')
  const excludedSimCount = simulationAttempts.filter((a) => excludedIds.has(a.id)).length
  const displayedAttempts =
    historyFilter === 'SIMULASI'
      ? simulationAttempts
      : historyFilter === 'LATIHAN'
        ? practiceAttempts
        : attempts
  const pendingSessions = activeProfile.pendingSessions || []
  const localOnlyAlive =
    activeSession &&
    (activeSession.isTimed === false || activeSession.endsAt > Date.now()) &&
    !pendingSessions.some((s) => s.id === activeSession.id)

  const sessionResumeUrl = activeSession?.formasiId
    ? `/ujian/${activeSession.type}/${activeSession.formasiId}/mulai`
    : `/ujian/${activeSession?.type}/mulai`

  const ticketCount = Number(activeProfile.tickets || 0)
  const isUnlimited = Boolean(activeProfile.isUnlimited)
  const showUnlimited = isUnlimited || ticketCount >= 900000
  const isVipBuyer = Boolean(activeProfile.isVipBuyer)
  const isFreeAccount = !isVipBuyer && !isUnlimited && ticketCount === 0
  const attemptedFormasi = analysis.attemptedFormasi || []

  const handleResumeCloud = async (srv) => {
    setResumeError('')
    setResumingId(srv.id)
    try {
      if (srv.expired) {
        const attemptId = await finalizeExpiredSession(srv.id)
        if (attemptId) navigate(`/hasil/${attemptId}`)
        return
      }
      await resumeServerExam(srv.id)
      const dest = srv.formasiId
        ? `/ujian/${srv.type}/${srv.formasiId}/mulai`
        : `/ujian/${srv.type}/mulai`
      navigate(dest)
    } catch (err) {
      setResumeError(err.message || 'Gagal melanjutkan sesi ujian dari database.')
    } finally {
      setResumingId(null)
    }
  }

  const handleDiscardCloud = async (id) => {
    setDiscardingId(id)
    try {
      await discardServerSession(id)
    } finally {
      setDiscardingId(null)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await refreshProfile()
    setRefreshing(false)
  }

  const TrendIcon =
    analysis.trend.dir === 'up'
      ? TrendingUp
      : analysis.trend.dir === 'down'
        ? TrendingDown
        : Minus

  return (
    <AppShell>
      <div className="animate-fade-in space-y-4 sm:space-y-6">
        <SimulationNotice compact />

        {/* Header Salam */}
        <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end sm:gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="label text-accent">Dashboard Peserta</span>
              <Badge tone={analysis.tone === 'muted' ? 'neutral' : analysis.tone}>
                {analysis.status}
              </Badge>
            </div>
            <h1 className="font-editorial mt-1.5 break-words text-2xl font-semibold tracking-tight text-fg sm:text-4xl">
              Halo, {activeProfile.name}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
              Pantau kesiapan SKD, statistik SKB per formasi, tren kenaikan skor, dan sesi ujian Anda.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="btn-ghost min-h-[38px] shrink-0 self-start px-3.5 py-2 text-xs whitespace-nowrap sm:self-auto"
          >
            <RefreshCw className={clsx('h-3.5 w-3.5 text-accent', refreshing && 'animate-spin')} />
            Segarkan Data
          </button>
        </section>

        {/* Timeline & Hitung Mundur CPNS 2026–2027 */}
        <CpnsTimelineCountdown />

        {/* Pintasan Cepat */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Link
            to="/cek-formasi"
            className="card-interactive group flex min-w-0 items-center justify-between gap-3 p-3.5 sm:p-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border badge-tone-accent">
                <SearchCheck className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-fg">Cek Formasi</div>
                <div className="truncate text-[11px] text-muted">Lowongan &amp; pelamar SSCASN</div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-accent" />
          </Link>

          <Link
            to="/tryout-skd"
            className="card-interactive group flex min-w-0 items-center justify-between gap-3 p-3.5 sm:p-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border badge-tone-cyan">
                <BookOpen className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-fg">Tryout SKD</div>
                <div className="truncate text-[11px] text-muted">110 soal penuh · 3 tiket</div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-cyan" />
          </Link>

          <Link
            to="/formasi"
            className="card-interactive group flex min-w-0 items-center justify-between gap-3 p-3.5 sm:p-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border badge-tone-ok">
                <Briefcase className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-fg">Tryout SKB</div>
                <div className="truncate text-[11px] text-muted">{(meta.formasi || []).length} formasi · 3 tiket</div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-ok" />
          </Link>

          <Link
            to="/tiket"
            className="card-interactive group flex min-w-0 items-center justify-between gap-3 p-3.5 sm:p-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border badge-tone-warn">
                <Ticket className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-fg">
                  {showUnlimited
                    ? 'Premium · ∞ Unlimited'
                    : isFreeAccount
                      ? 'Akun Free · 0 Tiket'
                      : ticketCount > 0
                        ? `${ticketCount.toLocaleString('id-ID')} Tiket Aktif`
                        : 'Akun Premium · 0 Tiket'}
                </div>
                <div className="truncate text-[11px] text-muted">
                  Beli tiket mulai Rp {Number(meta?.payment?.packages?.[0]?.price || 2000).toLocaleString('id-ID')}
                </div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-warn" />
          </Link>

          <Link
            to={activeProfile.referralEnabled ? '/referral' : '/profil'}
            className="card-interactive group flex min-w-0 items-center justify-between gap-3 p-3.5 sm:p-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border badge-tone-violet">
                {activeProfile.referralEnabled ? <Share2 className="h-5 w-5" /> : <User className="h-5 w-5" />}
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-fg">
                  {activeProfile.referralEnabled ? 'Referral Mitra' : 'Profil & Password'}
                </div>
                <div className="truncate text-[11px] text-muted">
                  {activeProfile.referralEnabled ? 'Link mitra & komisi' : 'Info akun & keamanan'}
                </div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-violet" />
          </Link>
        </section>

        {/* Banner Ujian Tertunda */}
        {(pendingSessions.length > 0 || localOnlyAlive) && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="h-4 w-4 text-accent" />
                <h2 className="text-sm font-bold text-fg">
                  Ujian Tertunda (Selesaikan Nanti)
                </h2>
              </div>
              <span className="text-[11px] text-muted">
                Aman dilanjutkan dari HP maupun laptop kapan saja
              </span>
            </div>

            {resumeError && (
              <p className="rounded-xl border badge-tone-bad px-3.5 py-2 text-xs">
                {resumeError}
              </p>
            )}

            <div className="space-y-2.5">
              {pendingSessions.map((srv) => (
                <div
                  key={srv.id}
                  className="card flex flex-col items-start justify-between gap-4 border-accent/35 bg-accent-soft/45 p-4 sm:flex-row sm:items-center sm:p-5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={srv.type === 'SKB' ? 'ok' : categoryTone(srv.type)}>
                        {srv.type}
                        {srv.formasiNama ? ` · ${srv.formasiNama}` : ''}
                      </Badge>
                      <Badge tone={srv.expired ? 'bad' : srv.status === 'paused' ? 'warn' : 'neutral'}>
                        <PauseCircle className="mr-1 h-3 w-3" />
                        {srv.expired ? 'Waktu Habis' : srv.status === 'paused' ? 'Ditunda' : 'Sedang Berjalan'}
                      </Badge>
                      {srv.isTimed ? (
                        <Badge tone={srv.expired ? 'bad' : 'neutral'}>
                          <Clock className="mr-1 h-3 w-3 text-warn" />
                          {srv.expired ? '00:00 (Siap Dinilai)' : `Sisa ${formatDuration(srv.remainingSec)}`}
                        </Badge>
                      ) : (
                        <Badge tone="ok">
                          <InfinityIcon className="mr-1 h-3 w-3" />
                          Tanpa Waktu
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted">
                      Terjawab <strong className="font-mono text-fg tabular-nums">{srv.answeredCount}</strong> dari{' '}
                      <strong className="font-mono text-fg tabular-nums">{srv.totalSoal}</strong> soal · Disimpan{' '}
                      {formatDateShort(srv.updatedAt)}
                    </p>
                  </div>

                  <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
                    <button
                      type="button"
                      disabled={discardingId === srv.id || resumingId === srv.id}
                      onClick={() => handleDiscardCloud(srv.id)}
                      className="btn-ghost flex-1 px-3 py-2 text-xs whitespace-nowrap text-bad hover:border-bad/40 sm:flex-none"
                    >
                      {discardingId === srv.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Batalkan
                    </button>
                    <button
                      type="button"
                      disabled={resumingId === srv.id || discardingId === srv.id}
                      onClick={() => handleResumeCloud(srv)}
                      className="btn-primary flex-1 px-3.5 py-2 text-xs whitespace-nowrap sm:flex-none sm:px-4"
                    >
                      {resumingId === srv.id ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Memuat...
                        </>
                      ) : (
                        <>
                          <PlayCircle className="h-4 w-4 shrink-0" />
                          <span>
                            {srv.expired ? (
                              'Nilai & Lihat Hasil'
                            ) : (
                              <>
                                Lanjutkan<span className="hidden sm:inline"> Ujian</span>
                              </>
                            )}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}

              {localOnlyAlive && (
                <div className="card flex flex-col items-start justify-between gap-4 border-accent/35 bg-accent-soft/45 p-4 sm:flex-row sm:items-center sm:p-5">
                  <div>
                    <p className="text-sm font-bold text-fg">
                      Sesi simulasi {activeSession.type} Anda masih berjalan
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      Terjawab {Object.keys(activeSession.answers || {}).length} dari {activeSession.items.length} soal.
                    </p>
                  </div>
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <button
                      type="button"
                      disabled={discardingId === activeSession.id}
                      onClick={() => handleDiscardCloud(activeSession.id)}
                      className="btn-ghost flex-1 px-3 py-2 text-xs sm:flex-none"
                    >
                      {discardingId === activeSession.id ? 'Membatalkan...' : 'Batalkan'}
                    </button>
                    <Link to={sessionResumeUrl} className="btn-primary flex-1 px-4 py-2 text-xs sm:flex-none">
                      <PlayCircle className="h-4 w-4" />
                      Lanjutkan
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Filter Formasi SKB di Dashboard */}
        {attemptedFormasi.length > 1 && (
          <div className="card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-bold text-accent">
              <Filter className="h-3.5 w-3.5" />
              <span>Filter Statistik SKB di Dashboard:</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSkbFormasiFilter('ALL')}
                className={clsx(
                  'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                  skbFormasiFilter === 'ALL'
                    ? 'bg-accent text-on-accent font-bold'
                    : 'border border-line bg-canvas text-muted hover:text-fg'
                )}
              >
                Semua Formasi ({analysis.allSkbCount})
              </button>
              {attemptedFormasi.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSkbFormasiFilter(f.id)}
                  className={clsx(
                    'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                    skbFormasiFilter === f.id
                      ? 'bg-accent text-on-accent font-bold'
                      : 'border border-line bg-canvas text-muted hover:text-fg'
                  )}
                >
                  {f.nama} ({f.count})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Header Statistik + Tombol Pilih Ujian */}
        <section className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-fg sm:text-base">Statistik Kesiapan Anda</h2>
            <p className="text-xs text-muted">
              {excludedSimCount > 0
                ? `Dihitung dari ${simulationAttempts.length - excludedSimCount} ujian terpilih (${excludedSimCount} disembunyikan).`
                : `Dihitung dari semua ${simulationAttempts.length} ujian simulasi Anda.`}
            </p>
          </div>
          {simulationAttempts.length > 0 && (
            <button
              type="button"
              onClick={() => setStatPickerOpen(true)}
              className="btn-primary min-h-[40px] shrink-0 self-start px-4 py-2 text-xs sm:self-auto"
            >
              <ListChecks className="h-4 w-4" />
              Pilih Ujian untuk Statistik
              {excludedSimCount > 0 && (
                <span className="ml-0.5 rounded-md bg-on-accent/20 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums">
                  {simulationAttempts.length - excludedSimCount}/{simulationAttempts.length}
                </span>
              )}
            </button>
          )}
        </section>

        {/* 4 Kartu Ringkasan */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard
            label="Total Simulasi"
            value={analysis.totalSimulasi}
            sub={`${analysis.skdCount} SKD · ${analysis.allSkbCount} SKB (khusus ujian penuh)`}
            icon={BarChart3}
            tone="neutral"
            progress={Math.min(100, analysis.totalSimulasi * 20)}
          />
          <StatCard
            label="SKD Terbaik"
            value={analysis.bestSkd ?? '—'}
            sub={analysis.bestSkd != null ? `Skala 100: ${((analysis.bestSkd / 550) * 100).toFixed(1)}` : 'Belum ada data'}
            icon={Award}
            tone="accent"
            progress={analysis.bestSkd != null ? Math.round((analysis.bestSkd / 550) * 100) : 0}
          />
          <StatCard
            label="SKB Terbaik"
            value={analysis.bestSkb100 != null ? `${analysis.bestSkb100.toFixed(1)}` : '—'}
            sub={
              analysis.bestSkb != null
                ? `Skor ${analysis.bestSkb} · ${skbFormasiFilter === 'ALL' ? 'Semua Formasi' : attemptedFormasi.find((x) => x.id === skbFormasiFilter)?.nama || 'Formasi'}`
                : analysis.trend.label
            }
            icon={TrendIcon}
            tone="ok"
            progress={analysis.bestSkb100 != null ? Math.round(analysis.bestSkb100) : 0}
          />
          <StatCard
            label="Status Kesiapan"
            value={analysis.status}
            sub={
              analysis.avgSkb100 !== null
                ? `Rata-rata SKB: ${analysis.avgSkb100}/100`
                : 'Dari 3 SKD terakhir'
            }
            icon={Target}
            tone={analysis.tone === 'muted' ? 'neutral' : analysis.tone}
          />
        </section>

        {/* Analisis Kesiapan Visual (Gauge + Meter PG) & Estimasi Nilai Integrasi */}
        <section className="grid gap-5 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-8">
            <ReadinessShowcase analysis={analysis} />
          </div>

          <div className="card relative flex min-w-0 flex-col justify-between overflow-hidden p-5 sm:p-6 lg:col-span-4">
            <div className="absolute inset-x-0 top-0 h-[3px] bg-ok" />

            <div>
              <span className="label text-ok">Estimasi Nilai Integrasi</span>
              <h2 className="mt-1 text-base font-extrabold text-fg">40% SKD + 60% SKB</h2>
              <p className="mt-1 text-xs text-muted">
                Simulasi pembobotan nilai akhir memakai skor terbaik SKD dan SKB Anda.
              </p>

              {analysis.integration ? (
                <div className="mt-5 space-y-4">
                  <div className="rounded-2xl border border-[#255c46] bg-[#10251c] p-5 text-center text-white">
                    <div className="text-xs font-semibold text-emerald-200">Skor Integrasi Akhir</div>
                    <div className="mt-1 font-mono text-4xl font-extrabold text-white tabular-nums sm:text-5xl">
                      {analysis.integration.integrasi}
                    </div>
                    <div className="mt-1 text-[11px] text-emerald-200/75">dari skala 100</div>

                    <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/15 p-0.5">
                      <div className="flex h-full w-full gap-0.5">
                        <div
                          className="h-full rounded-l-full bg-amber-300 transition-all duration-500"
                          style={{ width: `${Math.min(40, analysis.integration.skd100 * 0.4)}%` }}
                        />
                        <div
                          className="h-full rounded-r-full bg-emerald-400 transition-all duration-500"
                          style={{ width: `${Math.min(60, analysis.integration.skb100 * 0.6)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs text-muted">
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3.5 py-2.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-warn" />
                        <span className="truncate font-medium">SKD (40%)</span>
                      </span>
                      <span className="shrink-0 font-mono font-bold text-fg tabular-nums">
                        {analysis.integration.skd100} → {(analysis.integration.skd100 * 0.4).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3.5 py-2.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-ok" />
                        <span className="truncate font-medium">SKB (60%)</span>
                      </span>
                      <span className="shrink-0 font-mono font-bold text-fg tabular-nums">
                        {analysis.integration.skb100} → {(analysis.integration.skb100 * 0.6).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-5 rounded-xl border border-dashed border-line-strong bg-canvas p-6 text-center text-xs leading-relaxed text-muted">
                  Selesaikan minimal 1 simulasi <strong className="text-fg">SKD</strong> dan 1 simulasi{' '}
                  <strong className="text-fg">SKB</strong> untuk melihat estimasi nilai integrasi 40/60.
                </div>
              )}
            </div>

            {analysis.skbStatus && (
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
                <span className="text-muted">Performa SKB</span>
                <Badge tone={analysis.skbStatus.tone}>{analysis.skbStatus.label}</Badge>
              </div>
            )}
          </div>
        </section>

        {/* Grafik Progres & Perbandingan PG */}
        <section className="grid gap-5 lg:grid-cols-12">
          <div className="card min-w-0 p-5 sm:p-6 lg:col-span-7">
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-fg sm:text-base">Grafik Progres Nilai</h2>
                <p className="text-xs text-muted">Pantau kenaikan skor total maupun tiap sub-tes</p>
              </div>
              <div className="flex w-full rounded-xl border border-line bg-elevated p-1 text-[11px] sm:w-auto sm:text-xs">
                {[
                  ['SKD', 'Total SKD'],
                  ['SUB', 'TWK/TIU/TKP'],
                  ['SKB', 'SKB'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setProgressTab(key)}
                    className={clsx(
                      'flex-1 cursor-pointer rounded-lg px-2 py-1.5 text-center font-semibold whitespace-nowrap transition sm:flex-none sm:px-3',
                      progressTab === key
                        ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                        : 'text-muted hover:text-fg'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {progressTab === 'SKD' ? (
              <SkdProgressChart data={analysis.skdProgress} />
            ) : progressTab === 'SUB' ? (
              <SkdSubtestTrendChart data={analysis.skdProgress} />
            ) : (
              <SkbProgressChart data={analysis.skbProgress} />
            )}
          </div>

          <div className="card min-w-0 p-5 sm:p-6 lg:col-span-5">
            <div className="mb-4">
              <h2 className="text-sm font-extrabold text-fg sm:text-base">Perbandingan Sub-tes vs PG</h2>
              <p className="text-xs text-muted">Rata-rata 3 tes terakhir dibanding ambang batas</p>
            </div>
            <SubtestChart
              avgTwk={analysis.avgTwk}
              avgTiu={analysis.avgTiu}
              avgTkp={analysis.avgTkp}
              pgMap={analysis.pgMap}
            />
          </div>
        </section>

        {/* Radar Kemampuan + Peta Penguasaan Sub-Materi */}
        <section className="grid gap-5 lg:grid-cols-12">
          <div className="card flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-6">
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-fg sm:text-base">Radar Kemampuan</h2>
                <p className="text-xs text-muted">Keseimbangan penguasaan tiap bidang tes</p>
              </div>
              <div className="flex w-full rounded-xl border border-line bg-elevated p-1 text-xs sm:w-auto">
                <button
                  type="button"
                  onClick={() => setRadarTab('SKD')}
                  className={clsx(
                    'flex-1 cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition sm:flex-none',
                    radarTab === 'SKD'
                      ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                      : 'text-muted hover:text-fg'
                  )}
                >
                  SKD
                </button>
                <button
                  type="button"
                  onClick={() => setRadarTab('SKB')}
                  className={clsx(
                    'flex-1 cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition sm:flex-none',
                    radarTab === 'SKB'
                      ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                      : 'text-muted hover:text-fg'
                  )}
                >
                  SKB
                </button>
              </div>
            </div>

            {radarTab === 'SKD' ? (
              <AbilityRadar
                data={analysis.skdRadar}
                emptyText="Belum ada data SKD untuk grafik radar kemampuan."
                color="var(--color-cyan)"
              />
            ) : (
              <AbilityRadar
                data={analysis.skbRadar}
                emptyText="Belum ada data SKB untuk grafik radar kemampuan."
                color="var(--color-accent)"
              />
            )}
          </div>

          <div className="card min-w-0 p-5 sm:p-6 lg:col-span-6">
            <div className="mb-4">
              <h2 className="text-sm font-extrabold text-fg sm:text-base">Peta Penguasaan Sub-Materi</h2>
              <p className="text-xs text-muted">Perbandingan materi terkuat vs materi yang perlu diasah</p>
            </div>
            <MasteryBreakdown subMetrics={analysis.subMetrics} />
          </div>
        </section>

        {/* Riwayat Simulasi & Latihan */}
        <section className="card min-w-0 p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-fg sm:text-base">Riwayat Ujian &amp; Pembahasan</h2>
              <p className="text-xs text-muted">
                Statistik, grafik &amp; kartu skor hanya menghitung <strong className="text-fg">Ujian Simulasi Penuh (SKD &amp; SKB)</strong>. Latihan satuan tidak memengaruhi statistik.
              </p>
              <p className="mt-1 text-xs text-muted">
                Centang ujian yang ingin dihitung. Hilangkan centang pada ujian coba-coba agar tidak mengganggu statistik.
                {excludedSimCount > 0 && (
                  <span className="font-semibold text-amber-300">
                    {' '}· {excludedSimCount} ujian disembunyikan dari statistik.
                  </span>
                )}
              </p>
            </div>
            <div className="flex w-full shrink-0 rounded-xl border border-line bg-elevated p-1 text-[11px] sm:w-auto sm:text-xs">
              {[
                ['SIMULASI', `Simulasi (${simulationAttempts.length})`],
                ['LATIHAN', `Latihan (${practiceAttempts.length})`],
                ['ALL', `Semua (${attempts.length})`],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setHistoryFilter(key)}
                  className={clsx(
                    'flex-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-center font-semibold whitespace-nowrap transition sm:flex-none sm:px-3',
                    historyFilter === key
                      ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                      : 'text-muted hover:text-fg'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {displayedAttempts.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-canvas py-10 text-center text-xs text-muted">
              {historyFilter === 'SIMULASI'
                ? 'Belum ada riwayat Ujian Simulasi Penuh (SKD / SKB). Mulai simulasi penuh agar masuk statistik & bisa unduh Kartu Skor!'
                : historyFilter === 'LATIHAN'
                  ? 'Belum ada riwayat latihan satuan (Latihan Cepat / TWK / TIU / TKP).'
                  : 'Belum ada riwayat tes. Buka menu Tryout SKD atau Latihan Cepat untuk mulai!'}
            </div>
          ) : (
            <>
              <div className="mt-4 space-y-3 md:hidden">
                {displayedAttempts.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-line bg-canvas p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <Badge tone={a.type === 'SKD' || a.type === 'LATIHAN_SKD' ? 'cyan' : a.type === 'SKB' ? 'ok' : categoryTone(a.type)}>
                          {a.type === 'LATIHAN_SKD' ? a.formasiNama || 'Latihan SKD' : a.type}
                          {a.type !== 'LATIHAN_SKD' && a.formasiNama ? ` · ${a.formasiNama}` : ''}
                        </Badge>
                        {a.type === 'LATIHAN_SKD' ? (
                          <Badge tone={a.skala100 >= 70 ? 'ok' : a.skala100 >= 50 ? 'warn' : 'bad'}>
                            {a.skala100}/100
                          </Badge>
                        ) : a.type === 'SKB' ? (
                          <Badge tone={a.skala100 >= 75 ? 'ok' : a.skala100 >= 60 ? 'warn' : 'bad'}>
                            {a.skala100}/100
                          </Badge>
                        ) : (
                          <Badge tone={a.passed ? 'ok' : 'bad'}>
                            {a.passed ? 'Lulus PG' : 'Belum PG'}
                          </Badge>
                        )}
                      </div>
                      <span className="font-mono text-base font-bold text-fg tabular-nums">
                        {a.total}
                        <span className="text-xs font-normal text-faint">/{a.maxSkor}</span>
                      </span>
                    </div>

                    <div className="mt-2.5 text-xs text-muted tabular-nums">
                      {a.type === 'SKD' || a.type === 'LATIHAN_SKD'
                        ? `TWK ${a.scores.TWK || 0} · TIU ${a.scores.TIU || 0} · TKP ${a.scores.TKP || 0}`
                        : a.type === 'SKB'
                          ? `Skala 100: ${a.skala100} (${a.correctCount}/${a.totalSoal} benar)`
                          : `Skor ${a.type}: ${a.total}/${a.maxSkor} (${a.correctCount}/${a.totalSoal} maks)`}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                      <span className="flex items-center gap-1.5 text-[11px] text-faint">
                        <Clock className="h-3 w-3 shrink-0" />
                        {formatDateShort(a.finishedAt)}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {(a.type === 'SKD' || a.type === 'SKB') && (
                          <button
                            type="button"
                            onClick={() => toggleStatInclude(a.id)}
                            aria-pressed={!excludedIds.has(a.id)}
                            title={excludedIds.has(a.id) ? 'Masukkan ke statistik' : 'Keluarkan dari statistik'}
                            className={clsx(
                              'btn-ghost min-h-[36px] px-3 py-1.5 text-xs whitespace-nowrap',
                              excludedIds.has(a.id) ? 'text-faint' : 'text-emerald-300'
                            )}
                          >
                            {excludedIds.has(a.id) ? <Square className="h-3.5 w-3.5" /> : <CheckSquare className="h-3.5 w-3.5" />}
                            {excludedIds.has(a.id) ? 'Diabaikan' : 'Dihitung'}
                          </button>
                        )}
                        <Link to={`/hasil/${a.id}`} className="btn-ghost min-h-[36px] px-3 py-1.5 text-xs whitespace-nowrap">
                          <Eye className="h-3.5 w-3.5 text-accent" />
                          Lihat Hasil
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 hidden overflow-x-auto rounded-xl border border-line md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-elevated text-xs text-faint uppercase">
                    <tr>
                      <th className="px-4 py-3 text-center font-semibold" title="Centang = dihitung di statistik">Statistik</th>
                      <th className="px-4 py-3 font-semibold">Tanggal</th>
                      <th className="px-4 py-3 font-semibold">Jenis</th>
                      <th className="px-4 py-3 font-semibold">Rincian Skor</th>
                      <th className="px-4 py-3 font-semibold">Total</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Durasi</th>
                      <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {displayedAttempts.map((a) => (
                      <tr key={a.id} className={clsx('transition hover:bg-canvas', excludedIds.has(a.id) && 'opacity-55')}>
                        <td className="px-4 py-3.5 text-center">
                          {a.type === 'SKD' || a.type === 'SKB' ? (
                            <button
                              type="button"
                              onClick={() => toggleStatInclude(a.id)}
                              aria-pressed={!excludedIds.has(a.id)}
                              title={excludedIds.has(a.id) ? 'Masukkan ke statistik' : 'Keluarkan dari statistik'}
                              className={clsx(
                                'inline-flex cursor-pointer items-center justify-center rounded-md p-1 transition',
                                excludedIds.has(a.id) ? 'text-faint hover:text-muted' : 'text-emerald-400 hover:text-emerald-300'
                              )}
                            >
                              {excludedIds.has(a.id) ? <Square className="h-4 w-4" /> : <CheckSquare className="h-4 w-4" />}
                            </button>
                          ) : (
                            <span className="text-faint" title="Latihan satuan tidak dihitung di statistik">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-xs text-muted">
                          {formatDateShort(a.finishedAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge tone={a.type === 'SKD' || a.type === 'LATIHAN_SKD' ? 'cyan' : a.type === 'SKB' ? 'ok' : categoryTone(a.type)}>
                            {a.type === 'LATIHAN_SKD' ? a.formasiNama || 'Latihan SKD' : a.type}
                            {a.type !== 'LATIHAN_SKD' && a.formasiNama ? ` · ${a.formasiNama}` : ''}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted tabular-nums">
                          {a.type === 'SKD' || a.type === 'LATIHAN_SKD'
                            ? `TWK ${a.scores.TWK || 0} · TIU ${a.scores.TIU || 0} · TKP ${a.scores.TKP || 0}`
                            : a.type === 'SKB'
                              ? `Skala 100: ${a.skala100}`
                              : `Sub-tes ${a.type} (${a.correctCount}/${a.totalSoal} maks)`}
                        </td>
                        <td className="px-4 py-3.5 font-mono font-bold text-fg tabular-nums">
                          {a.total} <span className="font-normal text-faint">/ {a.maxSkor}</span>
                        </td>
                        <td className="px-4 py-3.5">
                          {a.type === 'LATIHAN_SKD' ? (
                            <Badge tone={a.skala100 >= 70 ? 'ok' : a.skala100 >= 50 ? 'warn' : 'bad'}>
                              {a.skala100 >= 70 ? 'Baik' : a.skala100 >= 50 ? 'Cukup' : 'Kurang'}
                            </Badge>
                          ) : a.type === 'SKB' ? (
                            <Badge tone={a.skala100 >= 75 ? 'ok' : a.skala100 >= 60 ? 'warn' : 'bad'}>
                              {a.skala100 >= 75 ? 'Baik' : a.skala100 >= 60 ? 'Cukup' : 'Kurang'}
                            </Badge>
                          ) : (
                            <Badge tone={a.passed ? 'ok' : 'bad'}>
                              {a.passed ? 'Lulus PG' : 'Belum PG'}
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-muted tabular-nums">
                          {formatDurationHuman(a.durationSec)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Link to={`/hasil/${a.id}`} className="btn-ghost min-h-[36px] px-3 py-1.5 text-xs">
                            <Eye className="h-3.5 w-3.5 text-accent" />
                            Lihat
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      <ModalDialog
        open={statPickerOpen}
        onClose={() => setStatPickerOpen(false)}
        title="Pilih Ujian untuk Statistik"
        description="Centang ujian yang ingin dihitung. Hilangkan centang pada ujian coba-coba agar tidak mengganggu statistik, grafik, dan kartu skor Anda."
        maxWidth="max-w-lg"
        actions={
          <button type="button" onClick={() => setStatPickerOpen(false)} className="btn-primary min-h-[40px] px-4 py-2 text-sm">
            Selesai
          </button>
        }
      >
        {simulationAttempts.length === 0 ? (
          <p className="text-sm text-muted">Belum ada ujian simulasi penuh (SKD/SKB).</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted tabular-nums">
                {simulationAttempts.length - excludedSimCount} dari {simulationAttempts.length} dihitung
              </span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setStatExclusions([])} className="btn-ghost min-h-[32px] px-2.5 py-1 text-xs">
                  Centang semua
                </button>
                <button
                  type="button"
                  onClick={() => setStatExclusions(simulationAttempts.map((a) => a.id))}
                  className="btn-ghost min-h-[32px] px-2.5 py-1 text-xs"
                >
                  Kosongkan semua
                </button>
              </div>
            </div>

            <div className="max-h-[52vh] space-y-2 overflow-y-auto pr-1">
              {simulationAttempts.map((a) => {
                const included = !excludedIds.has(a.id)
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => toggleStatInclude(a.id)}
                    aria-pressed={included}
                    className={clsx(
                      'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition',
                      included ? 'border-emerald-400/40 bg-emerald-500/8' : 'border-line bg-canvas opacity-70'
                    )}
                  >
                    {included ? (
                      <CheckSquare className="h-5 w-5 shrink-0 text-emerald-400" />
                    ) : (
                      <Square className="h-5 w-5 shrink-0 text-faint" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Badge tone={a.type === 'SKD' ? 'cyan' : 'ok'}>
                          {a.type}
                          {a.formasiNama ? ` · ${a.formasiNama}` : ''}
                        </Badge>
                      </div>
                      <div className="mt-1 text-[11px] text-muted tabular-nums">{formatDateShort(a.finishedAt)}</div>
                    </div>
                    <span className="shrink-0 text-right">
                      <span className="block font-mono text-sm font-bold text-fg tabular-nums">
                        {a.type === 'SKB' ? `${a.skala100}/100` : a.total}
                      </span>
                      <span className="block text-[10px] font-semibold text-faint">
                        {included ? 'Dihitung' : 'Diabaikan'}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </ModalDialog>
    </AppShell>
  )
}
