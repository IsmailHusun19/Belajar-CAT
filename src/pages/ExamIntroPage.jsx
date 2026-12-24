import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Play,
  PlayCircle,
  Clock,
  FileText,
  ShieldCheck,
  Shuffle,
  Keyboard,
  Loader2,
  Infinity as InfinityIcon,
  PauseCircle,
  CheckCircle2,
  Cloud,
  Lock,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import SimulationNotice from '../components/ui/SimulationNotice.jsx'
import ModalDialog from '../components/ui/ModalDialog.jsx'
import Badge, { categoryTone } from '../components/ui/Badge.jsx'
import {
  SKD,
  SUBTEST_EXAMS,
  FREE_DRILL_LIMIT,
  buildSkdDrillConfig,
  DEFAULT_SKD_DRILL_ID,
  getExamPack,
  getDefaultPackId,
  VALID_EXAM_TYPES,
  getTicketCost,
  DEFAULT_SKB_FORMASI_ID,
} from '../config/exam.js'
import { useStore } from '../hooks/useStore.jsx'
import { formatDuration } from '../lib/shuffle.js'

export default function ExamIntroPage() {
  const { tipe, formasiId } = useParams()
  const examKey = String(tipe || '').toUpperCase()
  const resolvedFormasi =
    examKey === 'SKB'
      ? formasiId || DEFAULT_SKB_FORMASI_ID
      : examKey === 'LATIHAN_SKD'
        ? formasiId || DEFAULT_SKD_DRILL_ID
        : formasiId || getDefaultPackId(examKey) || null
  const navigate = useNavigate()
  const {
    meta,
    loadingMeta,
    activeProfile,
    loadingProfile,
    activeSession,
    startExam,
    resumeServerExam,
    finalizeExpiredSession,
    discardServerSession,
  } = useStore()

  const [isTimed, setIsTimed] = useState(true)
  const [starting, setStarting] = useState(false)
  const [resuming, setResuming] = useState(false)
  const [confirmFreshOpen, setConfirmFreshOpen] = useState(false)
  const [error, setError] = useState('')
  const startingRef = useRef(false)

  const formasiObj =
    examKey === 'SKB'
      ? meta.formasi.find((f) => f.id === resolvedFormasi) || (!formasiId ? meta.formasi[0] : null)
      : null
  const isFormasiComingSoon = Boolean(examKey === 'SKB' && formasiObj && formasiObj.status !== 'active')

  const packObj =
    ['SKD', 'TWK', 'TIU', 'TKP'].includes(examKey) ? getExamPack(examKey, resolvedFormasi) : null

  const config =
    examKey === 'SKD'
      ? { ...SKD, jabatan: packObj?.nama || 'SKD Full #1' }
      : examKey === 'LATIHAN_SKD'
        ? buildSkdDrillConfig(resolvedFormasi)
        : SUBTEST_EXAMS[examKey]
          ? { ...SUBTEST_EXAMS[examKey], jabatan: packObj?.nama || `${examKey} #1` }
          : formasiObj
            ? {
                id: 'SKB',
                nama: 'Seleksi Kompetensi Bidang',
                jabatan: formasiObj.nama,
                durasiMenit: formasiObj.durasiMenit,
                totalSoal: formasiObj.totalSoal,
                maxSkor: formasiObj.maxSkor,
                ticketCost: getTicketCost('SKB'),
                bagian: [
                  {
                    kategori: 'SKB',
                    nama: `Kompetensi Teknis ${formasiObj.nama}`,
                    jumlah: formasiObj.totalSoal,
                    maxSkor: formasiObj.maxSkor,
                    passingGrade: null,
                  },
                ],
              }
            : null

  const ticketCost = getTicketCost(examKey)
  const paywallEnabled = meta?.payment?.enabled !== false
  const userTickets = Number(activeProfile?.tickets || 0)
  const isUnlimited = Boolean(activeProfile?.isUnlimited)
  const showUnlimitedBadge = isUnlimited || userTickets >= 900000
  const isPremium = Boolean(activeProfile?.isPremium || activeProfile?.isVipBuyer || isUnlimited || userTickets > 0)
  const freeDrillLimit = Number(meta?.payment?.freeDrillLimit || FREE_DRILL_LIMIT)
  const isAccessLocked =
    paywallEnabled &&
    (examKey === 'LATIHAN_SKD'
      ? (config?.number || 1) > freeDrillLimit && !isPremium
      : ticketCost > 0 && !isUnlimited && userTickets < ticketCost)

  useEffect(() => {
    if (!loadingProfile && !activeProfile) navigate('/', { replace: true })
    else if (!VALID_EXAM_TYPES.includes(examKey)) navigate('/latihan-subtes', { replace: true })
  }, [loadingProfile, activeProfile, examKey, navigate])

  if (loadingProfile || (examKey === 'SKB' && loadingMeta)) {
    return (
      <AppShell>
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted">
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
          <span className="text-sm">Menyiapkan data simulasi...</span>
        </div>
      </AppShell>
    )
  }

  if (!activeProfile) return null

  if (examKey === 'SKB' && !formasiObj) {
    return (
      <AppShell>
        <div className="mx-auto max-w-xl animate-fade-in">
          <div className="card p-6 text-center sm:p-8">
            <h1 className="font-editorial text-2xl font-semibold text-fg">Formasi SKB Tidak Ditemukan</h1>
            <p className="mt-2 text-xs text-muted sm:text-sm">
              Formasi yang Anda buka tidak tersedia di katalog CPNS 2026 saat ini. Silakan pilih formasi dari daftar Tryout SKB.
            </p>
            <Link to="/formasi" className="btn-primary mt-5 inline-flex px-5 text-xs sm:text-sm">
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Daftar Formasi SKB
            </Link>
          </div>
        </div>
      </AppShell>
    )
  }

  if (!config) return null

  const startPath = resolvedFormasi
    ? `/ujian/${examKey}/${resolvedFormasi}/mulai`
    : `/ujian/${examKey}/mulai`

  const matchingCloudSession = (activeProfile.pendingSessions || []).find(
    (s) =>
      s.type === examKey &&
      (!resolvedFormasi || (s.formasiId || '') === resolvedFormasi)
  )

  const hasSameLocalSession =
    activeSession &&
    activeSession.type === examKey &&
    (!resolvedFormasi || (activeSession.formasiId || '') === resolvedFormasi) &&
    (activeSession.isTimed === false || activeSession.endsAt > Date.now())

  const handleStartFresh = async () => {
    if (startingRef.current || isFormasiComingSoon) return
    startingRef.current = true
    setError('')
    setStarting(true)
    const oldCloudId = matchingCloudSession?.id || (hasSameLocalSession ? activeSession?.id : null)
    try {
      await startExam(examKey, resolvedFormasi || formasiObj?.id, isTimed)
      if (oldCloudId) {
        discardServerSession(oldCloudId).catch(() => {})
      }
      setConfirmFreshOpen(false)
      navigate(startPath)
    } catch (err) {
      startingRef.current = false
      setConfirmFreshOpen(false)
      setError(err.message || 'Gagal menyiapkan paket soal dari database.')
    } finally {
      setStarting(false)
    }
  }

  const handleResumeCloud = async () => {
    setError('')
    setResuming(true)
    try {
      if (matchingCloudSession?.expired) {
        const attemptId = await finalizeExpiredSession(matchingCloudSession.id)
        if (attemptId) navigate(`/hasil/${attemptId}`, { replace: true })
        else navigate('/dashboard', { replace: true })
        return
      }
      if (matchingCloudSession) {
        await resumeServerExam(matchingCloudSession.id)
      }
      navigate(startPath)
    } catch (err) {
      setError(err.message || 'Gagal melanjutkan sesi dari cloud.')
    } finally {
      setResuming(false)
    }
  }

  const otherActiveSession =
    activeSession &&
    !hasSameLocalSession &&
    (activeSession.isTimed === false || activeSession.endsAt > Date.now())
      ? activeSession
      : null
  const otherSessionPath = otherActiveSession
    ? otherActiveSession.formasiId
      ? `/ujian/${otherActiveSession.type}/${otherActiveSession.formasiId}/mulai`
      : `/ujian/${otherActiveSession.type}/mulai`
    : null

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl animate-fade-in space-y-5">
        <div className="flex items-center justify-between gap-2">
          <Link
            to={
              examKey === 'SKB'
                ? '/formasi'
                : examKey === 'LATIHAN_SKD'
                  ? '/latihan-cepat'
                  : examKey === 'SKD'
                    ? '/tryout-skd'
                    : `/latihan-subtes?tab=${examKey}`
            }
            className="btn-quiet min-h-[38px] px-2.5 py-1.5 text-xs"
          >
            <ArrowLeft className="h-4 w-4" />
            {examKey === 'SKB'
              ? 'Kembali ke Tryout SKB'
              : examKey === 'LATIHAN_SKD'
                ? 'Kembali ke Latihan Cepat'
                : examKey === 'SKD'
                  ? 'Kembali ke Tryout SKD'
                  : `Kembali ke Latihan Subtes ${examKey}`}
          </Link>
          <div className="flex items-center gap-2">
            {isFormasiComingSoon ? (
              <Badge tone="warn">
                <Lock className="h-3 w-3" />
                Segera Hadir
              </Badge>
            ) : (
              <Badge tone={ticketCost === 0 ? 'ok' : 'warn'}>
                {ticketCost === 0 ? 'Gratis (0 Tiket)' : `${ticketCost} Tiket`}
              </Badge>
            )}
            <Badge tone={examKey === 'SKB' ? 'ok' : examKey === 'LATIHAN_SKD' ? 'cyan' : categoryTone(examKey)}>
              {examKey === 'LATIHAN_SKD' ? config.jabatan : examKey}
              {examKey !== 'LATIHAN_SKD' && config.jabatan ? ` · ${config.jabatan}` : ''}
            </Badge>
          </div>
        </div>

        <SimulationNotice compact />

        <div className="card relative overflow-hidden p-5 sm:p-8">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-accent" />

          <span className="label text-accent">Petunjuk Pelaksanaan Simulasi CAT</span>
          <h1 className="font-editorial mt-1.5 text-2xl font-semibold tracking-tight text-fg sm:text-4xl">
            {config.nama}
            {config.jabatan ? ` — ${config.jabatan}` : ''}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Peserta: <strong className="font-semibold text-fg">{activeProfile.name}</strong> ·{' '}
            {ticketCost === 0 ? (
              <strong className="text-ok">Gratis (0 Tiket)</strong>
            ) : (
              <>
                Biaya akses penuh: <strong className="text-accent">{isUnlimited ? 'Gratis (Unlimited)' : `${ticketCost} Tiket`}</strong> (Saldo Anda:{' '}
                <strong className="font-mono text-fg tabular-nums">{showUnlimitedBadge ? '∞ Unlimited' : `${userTickets.toLocaleString('id-ID')} Tiket`}</strong>)
              </>
            )}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-line bg-canvas p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-faint">
                <FileText className="h-3.5 w-3.5 text-accent" /> Jumlah Soal
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-fg tabular-nums">
                {config.totalSoal} butir
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-faint">
                {isTimed ? (
                  <Clock className="h-3.5 w-3.5 text-warn" />
                ) : (
                  <InfinityIcon className="h-3.5 w-3.5 text-ok" />
                )}{' '}
                Mode Waktu
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-fg tabular-nums">
                {isTimed ? `${config.durasiMenit} menit` : 'Tanpa Waktu'}
              </div>
            </div>
            <div className="col-span-2 rounded-xl border border-line bg-canvas p-4 sm:col-span-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-faint">
                <ShieldCheck className="h-3.5 w-3.5 text-ok" /> Nilai Maksimal
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-fg tabular-nums">
                {config.maxSkor} poin
              </div>
            </div>
          </div>

          {/* Pilihan Mode Waktu */}
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-fg">Pilih Mode Waktu Pengerjaan</h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
                <Cloud className="h-3.5 w-3.5" /> Progres tersimpan otomatis
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">
              Pilih sesuai kebutuhan belajar Anda. Kedua mode mendukung tombol{' '}
              <strong className="text-fg">Selesaikan Nanti</strong> agar ujian tidak hangus bila ada urusan mendadak.
            </p>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setIsTimed(true)}
                className={clsx(
                  'flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition',
                  isTimed
                    ? 'border-accent bg-accent-soft/70 ring-1 ring-accent/20'
                    : 'border-line bg-canvas hover:border-line-strong hover:bg-surface'
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-fg">
                      <Clock className="h-4 w-4 text-warn" />
                      Dengan Waktu
                    </span>
                    {isTimed ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
                    ) : (
                      <span className="h-4 w-4 shrink-0 rounded-full border border-line-strong" />
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge tone="warn">Batas {config.durasiMenit} Menit</Badge>
                    <Badge tone="cyan">Bisa Selesaikan Nanti</Badge>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-muted">
                    Timer hitung mundur <strong className="text-fg">{config.durasiMenit} menit</strong> sesuai standar CAT CPNS.
                    Bila mendadak sibuk, tekan <strong className="text-fg">Selesaikan Nanti</strong> untuk membekukan sisa waktu.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setIsTimed(false)}
                className={clsx(
                  'flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition',
                  !isTimed
                    ? 'border-accent bg-accent-soft/70 ring-1 ring-accent/20'
                    : 'border-line bg-canvas hover:border-line-strong hover:bg-surface'
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-fg">
                      <InfinityIcon className="h-4 w-4 text-ok" />
                      Tanpa Waktu
                    </span>
                    {!isTimed ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
                    ) : (
                      <span className="h-4 w-4 shrink-0 rounded-full border border-line-strong" />
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge tone="ok">Bebas Batas Waktu</Badge>
                    <Badge tone="neutral">Mode Latihan</Badge>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-muted">
                    Kerjakan santai tanpa takut waktu habis dan tidak otomatis terkumpul. Tetap mencatat durasi belajar dan bisa dilanjutkan kapan saja.
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="mt-6">
            <h2 className="text-sm font-bold text-fg">Komposisi &amp; Passing Grade</h2>
            <div className="mt-3 overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-line bg-elevated text-faint">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold sm:px-4">Sub-tes</th>
                    <th className="px-3 py-2.5 font-semibold sm:px-4">Soal</th>
                    <th className="hidden px-4 py-2.5 font-semibold sm:table-cell">Pembobotan</th>
                    <th className="px-3 py-2.5 font-semibold sm:px-4">PG</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {config.bagian.map((b) => (
                    <tr key={b.kategori} className="text-fg">
                      <td className="px-3 py-3 font-medium sm:px-4">
                        <Badge tone={categoryTone(b.kategori)} className="mr-2">
                          {b.kategori}
                        </Badge>
                        <span className="hidden text-muted sm:inline">{b.nama}</span>
                      </td>
                      <td className="px-3 py-3 font-semibold tabular-nums sm:px-4">{b.jumlah}</td>
                      <td className="hidden px-4 py-3 text-muted sm:table-cell">
                        {b.kategori === 'TKP' ? 'Skala 1–5 (kosong 0)' : 'Benar 5, salah/kosong 0'}
                      </td>
                      <td className="px-3 py-3 font-bold tabular-nums text-fg sm:px-4">
                        {b.passingGrade ? b.passingGrade : 'Skala 100'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ul className="mt-6 space-y-2.5 text-xs leading-relaxed text-muted sm:text-sm">
            <li className="flex items-start gap-2.5">
              <Shuffle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>
                Paket soal diacak otomatis beserta urutan opsi A–E setiap kali simulasi dimulai.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <PauseCircle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
              <span>
                Fitur <strong className="text-fg">Selesaikan Nanti</strong> menyimpan jawaban &amp; sisa waktu sehingga Anda bisa lanjut mengerjakan meski berganti perangkat.
              </span>
            </li>
            <li className="hidden items-start gap-2.5 sm:flex">
              <Keyboard className="mt-0.5 h-4 w-4 shrink-0 text-violet" />
              <span>
                Pintasan keyboard aktif: tekan{' '}
                <kbd className="rounded border border-line-strong bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-fg">A</kbd>–
                <kbd className="rounded border border-line-strong bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-fg">E</kbd>{' '}
                pilih jawaban,{' '}
                <kbd className="rounded border border-line-strong bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-fg">←</kbd>/
                <kbd className="rounded border border-line-strong bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-fg">→</kbd>{' '}
                pindah soal, dan{' '}
                <kbd className="rounded border border-line-strong bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-fg">R</kbd>{' '}
                ragu-ragu.
              </span>
            </li>
          </ul>

          {otherActiveSession && (
            <div className="mt-5 flex flex-col items-start justify-between gap-3 rounded-xl border badge-tone-warn p-4 text-xs sm:flex-row sm:items-center">
              <div>
                <p className="font-bold text-fg">
                  Anda masih punya sesi {otherActiveSession.type}
                  {otherActiveSession.formasiNama ? ` · ${otherActiveSession.formasiNama}` : ''} yang aktif
                </p>
                <p className="mt-0.5 text-muted">
                  Memulai ujian baru di sini akan mengganti sesi lokal di browser (timer sesi lama tetap berjalan di server bila bertimer).
                </p>
              </div>
              <Link to={otherSessionPath} className="btn-ghost shrink-0 px-3.5 py-2 text-xs">
                Kembali ke Sesi Aktif
              </Link>
            </div>
          )}

          {(matchingCloudSession || hasSameLocalSession) && (
            <div className={clsx('mt-5 rounded-xl border px-4 py-3.5 text-xs', matchingCloudSession?.expired ? 'badge-tone-bad' : 'badge-tone-cyan')}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-fg">
                    {matchingCloudSession?.expired
                      ? `Waktu sesi ${examKey} telah habis — siap dinilai`
                      : `Ada sesi ${examKey} tersimpan`}
                  </p>
                  <p className="mt-0.5 text-muted">
                    {matchingCloudSession
                      ? `Terjawab ${matchingCloudSession.answeredCount}/${matchingCloudSession.totalSoal} soal · ${
                          matchingCloudSession.expired
                            ? 'Klik Kumpulkan & Nilai agar jawaban tersimpan dinilai'
                            : matchingCloudSession.isTimed
                              ? `Sisa waktu ${formatDuration(matchingCloudSession.remainingSec)}`
                              : 'Mode Tanpa Waktu'
                        }`
                      : `Terjawab ${Object.keys(activeSession.answers || {}).length}/${activeSession.items.length} soal`}
                  </p>
                </div>
                <Badge tone={matchingCloudSession?.expired ? 'bad' : 'cyan'}>
                  {matchingCloudSession?.expired ? 'Waktu Habis' : 'Tersimpan'}
                </Badge>
              </div>
            </div>
          )}

          {error && (
            <div className="mt-5 rounded-xl border badge-tone-bad px-4 py-3 text-xs">
              {error}
            </div>
          )}

          {isFormasiComingSoon && (
            <div className="mt-5 rounded-2xl border border-warn/35 bg-warn/10 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-warn/30 bg-surface text-warn">
                  <Lock className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-fg sm:text-base">
                    Terkunci · Bank Soal {formasiObj.nama} Segera Hadir (Coming Soon)
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
                    Formasi ini masuk dalam daftar 100 Formasi Terfavorit CPNS 2026 dan saat ini masih dikunci sementara tim kami menyusun bank soal khusus beserta pembahasannya. Saldo tiket Anda tidak akan terpotong.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link to="/formasi" className="btn-primary min-h-[38px] px-4 py-2 text-xs">
                      Pilih Formasi SKB Lain
                    </Link>
                    <Link to="/dukungan" className="btn-ghost min-h-[38px] px-4 py-2 text-xs">
                      Request Prioritas Formasi Ini
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}

          {!isFormasiComingSoon && isAccessLocked && !matchingCloudSession && !hasSameLocalSession && (
            <div className="mt-5 flex flex-col items-start justify-between gap-3 rounded-xl border badge-tone-warn p-4 text-xs sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-bold text-fg">
                    {examKey === 'LATIHAN_SKD'
                      ? 'Latihan #6–#20 Khusus Akun Premium'
                      : `Terkunci · Butuh ${ticketCost} Tiket (Saldo Anda: ${userTickets} Tiket)`}
                  </p>
                  <p className="mt-0.5 text-muted">
                    {examKey === 'LATIHAN_SKD'
                      ? 'Beli paket tiket apapun (mulai Rp 2.000) untuk membuka seluruh Latihan #1–#20 dengan percobaan tanpa batas (unlimited).'
                      : `Beli tiket terlebih dahulu untuk mengerjakan ${config.jabatan || examKey}.`}
                  </p>
                </div>
              </div>
              <Link to="/tiket" className="btn-primary shrink-0 px-4 py-2 text-xs">
                Beli Tiket
              </Link>
            </div>
          )}

          <div className="mt-7 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-end">
            {isFormasiComingSoon ? (
              <>
                <Link to="/dukungan" className="btn-ghost w-full sm:w-auto">
                  Request Prioritas Soal
                </Link>
                <Link to="/formasi" className="btn-primary w-full px-6 sm:w-auto">
                  <ArrowLeft className="h-4 w-4" />
                  Kembali ke Daftar Formasi SKB
                </Link>
              </>
            ) : matchingCloudSession || hasSameLocalSession ? (
              <>
                {!isAccessLocked && (
                  <button
                    type="button"
                    disabled={starting || resuming}
                    onClick={() => setConfirmFreshOpen(true)}
                    className="btn-ghost w-full sm:w-auto"
                  >
                    {starting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Menyiapkan...
                      </>
                    ) : (
                      `Mulai Paket Baru (${isTimed ? `${config.durasiMenit} mnt` : 'Tanpa Waktu'})`
                    )}
                  </button>
                )}
                <button
                  type="button"
                  disabled={starting || resuming}
                  onClick={handleResumeCloud}
                  className={examKey === 'SKB' ? 'btn-emerald w-full px-6 sm:w-auto' : 'btn-primary w-full px-6 sm:w-auto'}
                >
                  {resuming ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memuat Sesi...
                    </>
                  ) : (
                    <>
                      <PlayCircle className="h-4 w-4" />
                      {matchingCloudSession?.expired ? 'Kumpulkan & Lihat Nilai' : 'Lanjutkan Sesi Tersimpan'}
                    </>
                  )}
                </button>
              </>
            ) : isAccessLocked ? (
              <Link to="/tiket" className="btn-primary w-full px-6 sm:w-auto">
                <Lock className="h-4 w-4" />
                {examKey === 'LATIHAN_SKD'
                  ? 'Buka Semua Latihan (Beli Paket Apapun)'
                  : `Beli Tiket (Butuh ${ticketCost} Tiket)`}
              </Link>
            ) : (
              <button
                type="button"
                disabled={starting}
                onClick={handleStartFresh}
                className={examKey === 'SKB' ? 'btn-emerald w-full px-6 sm:w-auto' : 'btn-primary w-full px-6 sm:w-auto'}
              >
                {starting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Menyiapkan Soal...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    Mulai Simulasi ({isTimed ? `${config.durasiMenit} Menit` : 'Tanpa Waktu'})
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      <ModalDialog
        open={confirmFreshOpen}
        onClose={() => !starting && setConfirmFreshOpen(false)}
        title="Mulai Paket Baru & Hapus Sesi Tersimpan?"
        description={
          ticketCost > 0 && !isUnlimited
            ? `Sesi ${examKey} tersimpan sebelumnya akan dihapus permanen dan memulai paket baru akan memotong ${ticketCost} tiket dari saldo Anda.`
            : `Sesi ${examKey} tersimpan sebelumnya akan dihapus permanen dan digantikan dengan paket soal acak yang baru.`
        }
        actions={
          <>
            <button
              type="button"
              disabled={starting}
              onClick={() => setConfirmFreshOpen(false)}
              className="btn-ghost"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={starting}
              onClick={handleStartFresh}
              className="btn-primary"
            >
              {starting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyiapkan...
                </>
              ) : ticketCost > 0 && !isUnlimited ? (
                `Ya, Pakai ${ticketCost} Tiket & Mulai Baru`
              ) : (
                'Ya, Mulai Paket Baru'
              )}
            </button>
          </>
        }
      />
    </AppShell>
  )
}
