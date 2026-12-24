import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Clock,
  RotateCcw,
  BookOpenCheck,
  Filter,
  Loader2,
  Lock,
  Share2,
  Download,
  Smartphone,
  Square,
  Sparkles,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import SimulationNotice from '../components/ui/SimulationNotice.jsx'
import ModalDialog from '../components/ui/ModalDialog.jsx'
import Badge, { categoryTone } from '../components/ui/Badge.jsx'
import {
  SKD,
  SUBTEST_EXAMS,
  SKD_DRILLS,
  FREE_DRILL_LIMIT,
  getSkdDrill,
  buildSkdDrillConfig,
  DEFAULT_SKB_FORMASI_ID,
  DEFAULT_SKD_DRILL_ID,
} from '../config/exam.js'
import { useStore } from '../hooks/useStore.jsx'
import { api } from '../lib/api.js'
import { analyzeUser } from '../lib/analysis.js'
import { generateScoreCardPng } from '../lib/scoreCard.js'
import { formatDateShort, formatDurationHuman, svgToDataUri } from '../lib/shuffle.js'

const LETTERS = ['A', 'B', 'C', 'D', 'E']

export default function ResultPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { meta, activeProfile, loadingProfile } = useStore()
  const [attempt, setAttempt] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [catFilter, setCatFilter] = useState('ALL')
  const [cardModalOpen, setCardModalOpen] = useState(false)
  const [cardFormat, setCardFormat] = useState('story')
  const [cardPreview, setCardPreview] = useState(null)
  const [generatingCard, setGeneratingCard] = useState(false)
  const [shareMsg, setShareMsg] = useState('')

  useEffect(() => {
    if (!loadingProfile && !activeProfile) navigate('/', { replace: true })
  }, [loadingProfile, activeProfile, navigate])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    api
      .get(`/api/attempts/${encodeURIComponent(id)}`)
      .then((res) => {
        if (!cancelled) setAttempt(res.attempt)
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Riwayat tidak ditemukan.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  const isFullSimulation = Boolean(attempt && (attempt.type === 'SKD' || attempt.type === 'SKB'))

  useEffect(() => {
    if (!cardModalOpen || !isFullSimulation || !attempt || !activeProfile) return
    let cancelled = false
    setGeneratingCard(true)
    setShareMsg('')
    const readiness =
      attempt.type === 'SKD' ? analyzeUser(activeProfile.attempts || [])?.status || null : null
    generateScoreCardPng({
      attempt,
      userName: activeProfile.name,
      readinessStatus: readiness,
      format: cardFormat,
    })
      .then((res) => {
        if (!cancelled) setCardPreview(res)
      })
      .catch((err) => {
        if (!cancelled) setShareMsg(err.message || 'Gagal membuat kartu skor.')
      })
      .finally(() => {
        if (!cancelled) setGeneratingCard(false)
      })
    return () => {
      cancelled = true
    }
  }, [cardModalOpen, cardFormat, isFullSimulation, attempt, activeProfile])

  if (loadingProfile || loading) {
    return (
      <AppShell>
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted">
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
          <span className="text-sm">Memuat hasil dan pembahasan soal...</span>
        </div>
      </AppShell>
    )
  }

  if (!activeProfile) return null

  if (error || !attempt) {
    return (
      <AppShell>
        <div className="card mx-auto max-w-lg p-8 text-center">
          <h1 className="text-lg font-bold text-fg">Riwayat tidak ditemukan</h1>
          <p className="mt-2 text-sm text-muted">{error || 'Data hasil ujian tidak tersedia.'}</p>
          <Link to="/dashboard" className="btn-primary mt-5">
            Kembali ke Dashboard
          </Link>
        </div>
      </AppShell>
    )
  }

  const isSkd = attempt.type === 'SKD'
  const isDrill = attempt.type === 'LATIHAN_SKD'
  const drillObj = isDrill ? getSkdDrill(attempt.formasiId || DEFAULT_SKD_DRILL_ID) : null
  const nextDrill = isDrill && drillObj ? SKD_DRILLS.find((d) => d.number === drillObj.number + 1) : null
  const subCfg = SUBTEST_EXAMS[attempt.type]
  const isSubtest = Boolean(subCfg)
  const sections = isSkd
    ? SKD.bagian
    : isDrill
      ? buildSkdDrillConfig(attempt.formasiId || DEFAULT_SKD_DRILL_ID).bagian
      : isSubtest
        ? subCfg.bagian
        : [
            {
              kategori: 'SKB',
              nama: `Kompetensi Teknis ${attempt.formasiNama || 'Pranata Komputer'}`,
              maxSkor: attempt.maxSkor,
              passingGrade: null,
            },
          ]

  const retryUrl =
    attempt.type === 'SKB'
      ? `/ujian/SKB/${attempt.formasiId || DEFAULT_SKB_FORMASI_ID}`
      : isDrill
        ? `/ujian/LATIHAN_SKD/${attempt.formasiId || DEFAULT_SKD_DRILL_ID}`
        : attempt.formasiId
          ? `/ujian/${attempt.type}/${attempt.formasiId}`
          : `/ujian/${attempt.type}`

  const paywallEnabled = meta?.payment?.enabled !== false
  const isPremium = Boolean(
    activeProfile.isPremium || activeProfile.isVipBuyer || activeProfile.isUnlimited || Number(activeProfile.tickets || 0) > 0
  )
  const freeLimit = Number(meta?.payment?.freeDrillLimit || FREE_DRILL_LIMIT)
  const nextDrillLocked = Boolean(nextDrill && paywallEnabled && nextDrill.number > freeLimit && !isPremium)

  const filteredItems = (attempt.items || [])
    .map((item, idx) => ({ item, idx, q: item.question }))
    .filter(({ item, q }) => {
      if (!q) return false
      if (catFilter !== 'ALL' && q.kategori !== catFilter) return false
      if (statusFilter === 'RIGHT') return item.skor === 5
      if (statusFilter === 'WRONG') return item.answer !== null && item.skor < 5
      if (statusFilter === 'EMPTY') return item.answer === null
      return true
    })

  const subEntries = Object.entries(attempt.perSub || {}).sort(
    (a, b) => a[1].skor / (a[1].max || 1) - b[1].skor / (b[1].max || 1)
  )

  const heroPassed = isSkd || isSubtest ? attempt.passed : isDrill ? attempt.skala100 >= 70 : attempt.skala100 >= 60

  function handleDownloadCard() {
    if (!cardPreview?.dataUrl) return
    const link = document.createElement('a')
    link.href = cardPreview.dataUrl
    link.download = cardPreview.filename || 'kartu-skor-cpns.png'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setShareMsg('Kartu skor PNG berhasil diunduh ke perangkat Anda.')
  }

  async function handleShareCard() {
    if (!cardPreview?.blob) {
      handleDownloadCard()
      return
    }
    try {
      const file = new File([cardPreview.blob], cardPreview.filename || 'kartu-skor-cpns.png', {
        type: 'image/png',
      })
      const shareText = isSkd
        ? `Skor Try Out SKD CAT CPNS saya: ${attempt.total}/${attempt.maxSkor} (TWK ${attempt.scores?.TWK || 0}, TIU ${attempt.scores?.TIU || 0}, TKP ${attempt.scores?.TKP || 0}). Cek kesiapan CPNS kamu di ${window.location.origin}`
        : `Skor Simulasi SKB ${attempt.formasiNama || ''} saya: ${attempt.skala100}/100 (${attempt.total}/${attempt.maxSkor}). Latihan CAT CPNS di ${window.location.origin}`

      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Kartu Skor Simulasi CAT CPNS',
          text: shareText,
        })
        setShareMsg('Kartu skor berhasil dibagikan.')
        return
      }
      handleDownloadCard()
      setShareMsg('Browser ini tidak mendukung berbagi langsung — kartu skor otomatis diunduh.')
    } catch (err) {
      if (err?.name !== 'AbortError') {
        handleDownloadCard()
      }
    }
  }

  return (
    <AppShell>
      <div className="animate-fade-in space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={isDrill ? '/latihan-cepat' : isSubtest ? `/latihan-subtes?tab=${attempt.type}` : '/dashboard'}
            className="btn-quiet min-h-[38px] px-2.5 py-1.5 text-xs"
          >
            <ArrowLeft className="h-4 w-4" />
            {isDrill
              ? 'Kembali ke Latihan Cepat'
              : isSubtest
                ? `Kembali ke Latihan Subtes ${attempt.type}`
                : 'Kembali ke Dashboard'}
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            {isFullSimulation && (
              <button
                type="button"
                onClick={() => setCardModalOpen(true)}
                className="btn-emerald min-h-[38px] px-4 py-1.5 text-xs"
              >
                <Share2 className="h-3.5 w-3.5" />
                Bagikan / Unduh Kartu Skor
              </button>
            )}
            <Link to={retryUrl} className="btn-ghost min-h-[38px] px-3.5 py-1.5 text-xs">
              <RotateCcw className="h-3.5 w-3.5 text-accent" />
              Ulangi {isDrill ? drillObj?.nama : attempt.type}
            </Link>
            {nextDrill &&
              (nextDrillLocked ? (
                <Link
                  to="/tiket"
                  className="btn-ghost min-h-[38px] badge-tone-warn px-4 py-1.5 text-xs"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Buka {nextDrill.nama}–#20 (Premium)
                </Link>
              ) : (
                <Link
                  to={`/ujian/LATIHAN_SKD/${nextDrill.id}`}
                  className="btn-primary min-h-[38px] px-4 py-1.5 text-xs"
                >
                  Lanjut {nextDrill.nama}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ))}
          </div>
        </div>

        <SimulationNotice compact />

        <section className="card relative overflow-hidden p-5 sm:p-7">
          <div
            className={clsx(
              'absolute inset-x-0 top-0 h-[3px]',
              heroPassed ? 'bg-ok' : 'bg-bad'
            )}
          />

          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={isSkd || isDrill ? 'cyan' : isSubtest ? categoryTone(attempt.type) : 'ok'}>
                  {isDrill ? attempt.formasiNama || 'Latihan SKD' : attempt.type}
                </Badge>
                {isSkd || isSubtest ? (
                  <Badge tone={attempt.passed ? 'ok' : 'bad'}>
                    {attempt.passed ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Memenuhi Passing Grade
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" />
                        Belum Memenuhi PG
                      </>
                    )}
                  </Badge>
                ) : isDrill ? (
                  <Badge tone={attempt.skala100 >= 70 ? 'ok' : attempt.skala100 >= 50 ? 'warn' : 'bad'}>
                    Skala 100: {attempt.skala100}
                  </Badge>
                ) : (
                  <Badge tone={attempt.skala100 >= 75 ? 'ok' : attempt.skala100 >= 60 ? 'warn' : 'bad'}>
                    Skala 100: {attempt.skala100}
                  </Badge>
                )}
                {!isFullSimulation && (
                  <Badge tone="neutral">Mode Latihan · Tidak Masuk Statistik</Badge>
                )}
              </div>

              <h1 className="font-editorial mt-3 text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
                Hasil{' '}
                {isSkd
                  ? 'Seleksi Kompetensi Dasar'
                  : isDrill
                    ? `${attempt.formasiNama || 'Latihan Cepat SKD'} (5 Soal Campuran)`
                    : isSubtest
                      ? `${attempt.type} — ${subCfg.nama}`
                      : `SKB — ${attempt.formasiNama || 'Pranata Komputer'}`}
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span>
                  Peserta: <strong className="text-fg">{activeProfile.name}</strong>
                </span>
                <span>• {formatDateShort(attempt.finishedAt)}</span>
                <span className="inline-flex items-center gap-1">
                  • <Clock className="h-3 w-3 text-accent" /> {formatDurationHuman(attempt.durationSec)}
                </span>
                <span>
                  • Terjawab {attempt.answeredCount}/{attempt.totalSoal}
                </span>
              </p>
            </div>

            <div className="flex items-baseline justify-center gap-2 rounded-2xl border border-line bg-canvas px-6 py-4 sm:justify-start">
              <span className="font-mono text-4xl font-extrabold tracking-tight text-fg tabular-nums">
                {attempt.total}
              </span>
              <span className="font-mono text-sm font-semibold text-faint tabular-nums">/ {attempt.maxSkor}</span>
            </div>
          </div>

          <div className="mt-6 overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-line bg-elevated text-faint">
                <tr>
                  <th className="px-2.5 py-2.5 font-semibold sm:px-4">Sub-tes</th>
                  <th className="px-2.5 py-2.5 font-semibold sm:px-4">Nilai</th>
                  <th className="px-2.5 py-2.5 font-semibold sm:px-4">PG</th>
                  <th className="hidden px-4 py-2.5 font-semibold sm:table-cell">Maks</th>
                  <th className="px-2.5 py-2.5 font-semibold sm:px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sections.map((bag) => {
                  const val = attempt.scores?.[bag.kategori] || 0
                  const ok = bag.passingGrade ? val >= bag.passingGrade : attempt.skala100 >= 60
                  return (
                    <tr key={bag.kategori}>
                      <td className="px-2.5 py-3 font-medium text-fg sm:px-4">
                        <Badge tone={categoryTone(bag.kategori)} className="sm:mr-2">
                          {bag.kategori}
                        </Badge>
                        <span className="hidden text-muted sm:inline">{bag.nama}</span>
                      </td>
                      <td className="px-2.5 py-3 font-bold text-fg tabular-nums sm:px-4">{val}</td>
                      <td className="px-2.5 py-3 text-muted tabular-nums sm:px-4">
                        {bag.passingGrade ?? '—'}
                      </td>
                      <td className="hidden px-4 py-3 text-muted tabular-nums sm:table-cell">{bag.maxSkor}</td>
                      <td className="px-2.5 py-3 sm:px-4">
                        {bag.passingGrade ? (
                          <Badge tone={ok ? 'ok' : 'bad'}>
                            {ok ? 'Lulus' : `-${bag.passingGrade - val}`}
                          </Badge>
                        ) : isDrill ? (
                          <Badge tone={val >= Math.round((bag.maxSkor || 10) * 0.7) ? 'ok' : 'warn'}>
                            {val}/{bag.maxSkor}
                          </Badge>
                        ) : (
                          <Badge tone={attempt.skala100 >= 75 ? 'ok' : attempt.skala100 >= 60 ? 'warn' : 'bad'}>
                            {attempt.skala100}/100
                          </Badge>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {isFullSimulation && (
            <div className="mt-5 flex flex-col justify-between gap-3 rounded-xl border border-accent/25 bg-accent-soft/60 p-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-on-accent">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-bold text-fg">Kartu Skor Siap Bagikan</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Unduh gambar PNG kualitas tinggi (Story WA/IG 9:16 atau Grup WA 1:1) berisi rincian skor &amp; status kesiapan Anda.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCardModalOpen(true)}
                className="btn-primary shrink-0 px-4 py-2 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                Buat Kartu Skor PNG
              </button>
            </div>
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <h2 className="text-base font-bold text-fg">Penguasaan per Sub-Materi</h2>
          <p className="mt-1 text-xs text-muted">
            Diurutkan dari persentase terendah agar mudah menentukan prioritas latihan.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {subEntries.map(([sub, st]) => {
              const pct = st.max > 0 ? Math.round((st.skor / st.max) * 100) : 0
              const barColor = pct >= 75 ? 'bg-ok' : pct >= 55 ? 'bg-cyan' : 'bg-bad'
              return (
                <div key={sub} className="rounded-xl border border-line bg-canvas p-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-fg" title={sub}>
                      {sub}
                    </span>
                    <span className="shrink-0 font-mono font-bold text-fg tabular-nums">{pct}%</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-elevated">
                    <div
                      className={clsx('h-full rounded-full', barColor)}
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-faint tabular-nums">
                    <span>{st.kategori}</span>
                    <span>
                      Skor {st.skor}/{st.max} ({st.benar}/{st.total} maks)
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="h-5 w-5 text-accent" />
              <h2 className="text-lg font-extrabold text-fg">
                Pembahasan Soal ({filteredItems.length})
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Filter className="hidden h-3.5 w-3.5 text-faint sm:block" />
              {(isSkd || isDrill) && (
                <div className="flex rounded-xl border border-line bg-elevated p-1 text-xs">
                  {['ALL', 'TWK', 'TIU', 'TKP'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCatFilter(c)}
                      className={clsx(
                        'cursor-pointer rounded-lg px-2.5 py-1.5 font-semibold transition',
                        catFilter === c
                          ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                          : 'text-muted hover:text-fg'
                      )}
                    >
                      {c === 'ALL' ? 'Semua' : c}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex rounded-xl border border-line bg-elevated p-1 text-xs">
                {[
                  ['ALL', 'Semua'],
                  ['RIGHT', 'Skor 5'],
                  ['WRONG', 'Salah / <5'],
                  ['EMPTY', 'Kosong'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={clsx(
                      'cursor-pointer rounded-lg px-2.5 py-1.5 font-semibold transition',
                      statusFilter === key
                        ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                        : 'text-muted hover:text-fg'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {filteredItems.map(({ item, idx, q }) => {
              const qImg = svgToDataUri(q.gambar)
              const isTkp = q.kategori === 'TKP'
              const hasImgOpts = item.order.some((oIdx) => Boolean(q.opsi[oIdx]?.gambar))
              const tone =
                item.skor === 5
                  ? 'ok'
                  : item.answer === null
                    ? 'neutral'
                    : isTkp && item.skor >= 3
                      ? 'warn'
                      : 'bad'

              return (
                <article key={item.id + '-' + idx} className="card p-4 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-elevated px-2.5 py-0.5 text-xs font-bold text-fg tabular-nums sm:text-sm">
                        No. {idx + 1}
                      </span>
                      <Badge tone={categoryTone(q.kategori)}>{q.kategori}</Badge>
                      <Badge tone="neutral">{q.subkategori}</Badge>
                    </div>
                    <Badge tone={tone}>
                      {item.answer === null
                        ? 'Tidak dijawab (0)'
                        : `Skor: ${item.skor} / 5`}
                    </Badge>
                  </div>

                  <p className="question-text mt-4 text-sm text-fg sm:text-[15px]">{q.soal}</p>

                  {qImg && (
                    <div className="mt-4 overflow-x-auto rounded-xl border border-line-strong bg-[#f8fafc] p-3">
                      <img src={qImg} alt={`Gambar soal ${idx + 1}`} className="mx-auto max-h-72 w-auto max-w-full sm:max-h-80" />
                    </div>
                  )}

                  <div
                    className={clsx(
                      'mt-4',
                      hasImgOpts ? 'grid grid-cols-2 gap-2.5 sm:grid-cols-5' : 'space-y-2'
                    )}
                  >
                    {item.order.map((origIdx, dispIdx) => {
                      const opt = q.opsi?.[origIdx]
                      if (!opt) return null
                      const optImg = svgToDataUri(opt.gambar)
                      const isChosen = item.answer === dispIdx
                      const isBest = opt.skor === 5

                      return (
                        <div
                          key={dispIdx}
                          className={clsx(
                            'rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm',
                            hasImgOpts
                              ? 'flex flex-col items-center gap-2 text-center'
                              : 'flex flex-col justify-between gap-2 sm:flex-row sm:items-start',
                            isBest
                              ? 'badge-tone-ok text-fg'
                              : isChosen
                                ? 'badge-tone-bad text-fg'
                                : 'border-line bg-canvas text-muted'
                          )}
                        >
                          <div className={clsx('flex gap-2.5', hasImgOpts ? 'flex-col items-center' : 'items-start')}>
                            <span className="font-mono font-bold text-fg">{LETTERS[dispIdx]}.</span>
                            {optImg ? (
                              <img
                                src={optImg}
                                alt={`Opsi ${LETTERS[dispIdx]}`}
                                className="figural-img h-20 w-20 border border-line object-contain p-1"
                              />
                            ) : (
                              <span className={isBest || isChosen ? 'font-medium text-fg' : 'text-muted'}>{opt.teks}</span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold">
                            {isChosen && (
                              <span className="rounded-md border border-line bg-surface px-2 py-0.5 text-fg">
                                Jawaban Anda
                              </span>
                            )}
                            {isTkp ? (
                              <span className="font-mono font-bold text-cyan tabular-nums">+{opt.skor}</span>
                            ) : (
                              isBest && <span className="font-bold text-ok">Kunci</span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="mt-4 rounded-xl border border-line bg-canvas p-4 text-xs leading-relaxed text-muted sm:text-sm">
                    <span className="font-bold text-accent">Pembahasan: </span>
                    <span className="text-fg">{q.pembahasan}</span>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      </div>

      {isFullSimulation && (
        <ModalDialog
          open={cardModalOpen}
          onClose={() => setCardModalOpen(false)}
          title="Kartu Skor Siap Share"
          description="Pilih ukuran gambar lalu unduh atau bagikan langsung ke WA Status, IG Story, atau grup belajar CPNS."
          maxWidth="max-w-lg"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-elevated p-1">
              <button
                type="button"
                onClick={() => setCardFormat('story')}
                className={clsx(
                  'flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition',
                  cardFormat === 'story'
                    ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                    : 'text-muted hover:text-fg'
                )}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Story WA / IG (9:16)
              </button>
              <button
                type="button"
                onClick={() => setCardFormat('square')}
                className={clsx(
                  'flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition',
                  cardFormat === 'square'
                    ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                    : 'text-muted hover:text-fg'
                )}
              >
                <Square className="h-3.5 w-3.5" />
                Grup WA / Feed (1:1)
              </button>
            </div>

            <div className="flex min-h-[260px] items-center justify-center rounded-xl border border-line bg-canvas p-3">
              {generatingCard || !cardPreview?.dataUrl ? (
                <div className="flex flex-col items-center gap-2 py-12 text-xs text-muted">
                  <Loader2 className="h-6 w-6 animate-spin text-accent" />
                  <span>Menyiapkan gambar kartu skor...</span>
                </div>
              ) : (
                <img
                  src={cardPreview.dataUrl}
                  alt="Pratinjau Kartu Skor Simulasi CPNS"
                  className="mx-auto max-h-[52vh] w-auto rounded-lg border border-line shadow-lg"
                />
              )}
            </div>

            {shareMsg && (
              <p className="rounded-lg border badge-tone-ok px-3 py-2 text-center text-xs font-medium">
                {shareMsg}
              </p>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                disabled={generatingCard || !cardPreview?.dataUrl}
                onClick={handleDownloadCard}
                className="btn-emerald flex-1 py-2.5 text-xs"
              >
                <Download className="h-4 w-4" />
                Unduh PNG
              </button>
              <button
                type="button"
                disabled={generatingCard || !cardPreview?.dataUrl}
                onClick={handleShareCard}
                className="btn-primary flex-1 py-2.5 text-xs"
              >
                <Share2 className="h-4 w-4" />
                Bagikan Langsung
              </button>
            </div>
          </div>
        </ModalDialog>
      )}
    </AppShell>
  )
}
