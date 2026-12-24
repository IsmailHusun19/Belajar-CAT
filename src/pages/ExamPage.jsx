import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  X,
  Info,
  Loader2,
  Lock,
  Ticket,
  QrCode,
  CheckCircle2,
  Cloud,
  PauseCircle,
} from 'lucide-react'
import clsx from 'clsx'
import ExamHeader from '../components/cat/ExamHeader.jsx'
import QuestionView from '../components/cat/QuestionView.jsx'
import NumberPanel from '../components/cat/NumberPanel.jsx'
import ModalDialog from '../components/ui/ModalDialog.jsx'
import PaymentModal from '../components/ui/PaymentModal.jsx'
import { DEFAULT_SKB_FORMASI_ID, DEFAULT_SKD_DRILL_ID, SUBTEST_EXAMS, getTicketCost } from '../config/exam.js'
import { useStore } from '../hooks/useStore.jsx'
import { useExamTimer } from '../hooks/useCountdown.js'
import { formatDuration } from '../lib/shuffle.js'
import { saveExamSession } from '../lib/localSession.js'

const LETTER_TO_IDX = { a: 0, b: 1, c: 2, d: 3, e: 4 }

export default function ExamPage() {
  const { tipe, formasiId } = useParams()
  const examKey = String(tipe || '').toUpperCase()
  const resolvedFormasi =
    examKey === 'SKB'
      ? formasiId || DEFAULT_SKB_FORMASI_ID
      : examKey === 'LATIHAN_SKD'
        ? formasiId || DEFAULT_SKD_DRILL_ID
        : formasiId || null
  const navigate = useNavigate()
  const {
    meta,
    activeProfile,
    loadingProfile,
    activeSession,
    updateSession,
    unlockActiveExam,
    resumeServerExam,
    syncSessionToServer,
    pauseAndSaveExam,
    finishExam,
  } = useStore()

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [pauseOpen, setPauseOpen] = useState(false)
  const [pausing, setPausing] = useState(false)
  const [pauseError, setPauseError] = useState('')
  const [payModalOpen, setPayModalOpen] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [unlockError, setUnlockError] = useState('')
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [lastSyncedAt, setLastSyncedAt] = useState(null)
  const [syncWarning, setSyncWarning] = useState('')

  const leavingRef = useRef(false)
  const healedSessionIdRef = useRef('')
  const remainingRef = useRef(0)
  const elapsedRef = useRef(0)
  const sessionLatestRef = useRef(activeSession)
  sessionLatestRef.current = activeSession

  // Auto-heal bila sesi lokal memuat nomor soal kosong akibat ID soal lawas yang sudah dirombak
  useEffect(() => {
    if (!activeSession?.id || healedSessionIdRef.current === activeSession.id) return
    const hasBlankItem = (activeSession.items || []).some(
      (it) => it && !it.locked && !String(it.soal || '').trim() && !it.gambar
    )
    if (!hasBlankItem) return
    healedSessionIdRef.current = activeSession.id
    resumeServerExam(activeSession.id).catch(() => {})
  }, [activeSession?.id, activeSession?.items, resumeServerExam])

  useEffect(() => {
    if (leavingRef.current || loadingProfile) return
    if (!activeProfile) {
      navigate('/', { replace: true })
      return
    }
    const formasiMismatch =
      Boolean(formasiId) &&
      Boolean(activeSession?.formasiId) &&
      activeSession.formasiId !== resolvedFormasi
    if (!activeSession || activeSession.type !== examKey || formasiMismatch) {
      navigate(
        resolvedFormasi ? `/ujian/${examKey}/${resolvedFormasi}` : `/ujian/${examKey}`,
        { replace: true }
      )
    }
  }, [activeProfile, loadingProfile, activeSession, examKey, formasiId, resolvedFormasi, navigate])

  const isTimed = activeSession ? activeSession.isTimed !== false : true

  const handleComplete = useCallback(async () => {
    if (leavingRef.current) return
    leavingRef.current = true
    setSubmitting(true)
    setSubmitError('')
    try {
      const attemptId = await finishExam(elapsedRef.current)
      setConfirmOpen(false)
      if (attemptId) {
        navigate(`/hasil/${attemptId}`, { replace: true })
      } else {
        navigate('/dashboard', { replace: true })
      }
    } catch (err) {
      leavingRef.current = false
      setSubmitting(false)
      setSubmitError(err.message || 'Gagal mengirim jawaban ke server. Coba lagi.')
      setConfirmOpen(true)
    }
  }, [finishExam, navigate])

  const handlePauseConfirm = useCallback(async () => {
    if (leavingRef.current || pausing) return
    leavingRef.current = true
    setPausing(true)
    setPauseError('')
    try {
      await pauseAndSaveExam(remainingRef.current, elapsedRef.current)
      setPauseOpen(false)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      leavingRef.current = false
      setPausing(false)
      if (err?.data?.expired || (isTimed && remainingRef.current <= 0)) {
        setPauseOpen(false)
        handleComplete()
        return
      }
      setPauseError(err.message || 'Gagal menyimpan progres ke database. Periksa koneksi lalu coba lagi.')
    }
  }, [pausing, pauseAndSaveExam, navigate, isTimed, handleComplete])

  const { remainingSec, elapsedSec } = useExamTimer({
    isTimed,
    endsAt: activeSession?.endsAt,
    baseElapsedSec: activeSession?.elapsedSec || 0,
    startedLocalAt: activeSession?.startedLocalAt,
    sessionKey: activeSession?.id || '',
    onExpire: handleComplete,
  })
  remainingRef.current = remainingSec
  elapsedRef.current = elapsedSec

  // Auto-sync progres ke database D1 tiap 20 detik, saat tab disembunyikan, dan saat keluar halaman (unmount)
  useEffect(() => {
    if (!activeSession?.id) return
    const runSync = async () => {
      if (leavingRef.current) return
      const res = await syncSessionToServer(remainingRef.current, elapsedRef.current)
      if (!res || res.aborted) return
      if (res.ok) {
        setSyncWarning('')
        if (!res.throttled) setLastSyncedAt(new Date())
      } else if (res.status === 409 && res.error) {
        setSyncWarning('Sesi sudah dijeda di tab lain.')
      } else if (res.status === 401 || res.status === 404 || res.status === 400) {
        setSyncWarning(res.error || 'Sinkronisasi server terganggu.')
      } else {
        setSyncWarning('Koneksi tidak stabil — jawaban tersimpan lokal.')
      }
    }
    const id = setInterval(runSync, 20_000)
    const onVis = () => {
      if (document.visibilityState === 'hidden') runSync()
    }
    const onBeforeUnload = () => {
      if (leavingRef.current || !sessionLatestRef.current?.id) return
      saveExamSession({
        ...sessionLatestRef.current,
        remainingSec: Math.max(0, Math.floor(Number(remainingRef.current || 0))),
        elapsedSec: Math.max(0, Math.floor(Number(elapsedRef.current || 0))),
      })
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('beforeunload', onBeforeUnload)
      // Simpan jawaban <20 detik terakhir ke server bila user keluar lewat tombol Back / navigasi SPA
      const latest = sessionLatestRef.current
      if (!leavingRef.current && latest?.id) {
        fetch('/api/exams/pause', {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'SiapCAT' },
          body: JSON.stringify({
            sessionId: latest.id,
            answers: latest.answers || {},
            flags: latest.flags || {},
            current: latest.current || 0,
            remainingSec: remainingRef.current,
            elapsedSec: elapsedRef.current,
            pause: false,
          }),
        }).catch(() => {})
      }
    }
  }, [activeSession?.id, syncSessionToServer])

  const total = activeSession?.items?.length || 0
  const current = Math.min(activeSession?.current || 0, Math.max(0, total - 1))

  const isTimeUp = isTimed && remainingSec <= 0

  const handleSelectOption = useCallback(
    (displayIdx) => {
      if (isTimeUp || submitting || pausing) return
      updateSession((prev) => {
        if (prev.items?.[prev.current]?.locked) return prev
        return {
          ...prev,
          answers: { ...prev.answers, [prev.current]: displayIdx },
        }
      })
    },
    [updateSession, isTimeUp, submitting, pausing]
  )

  const handleToggleFlag = useCallback(() => {
    if (isTimeUp || submitting || pausing) return
    updateSession((prev) => {
      if (prev.items?.[prev.current]?.locked) return prev
      return {
        ...prev,
        flags: { ...prev.flags, [prev.current]: !prev.flags?.[prev.current] },
      }
    })
  }, [updateSession, isTimeUp, submitting, pausing])

  const handleJump = useCallback(
    (idx) => {
      updateSession((prev) => ({
        ...prev,
        current: Math.max(0, Math.min(prev.items.length - 1, idx)),
      }))
      setMobilePanelOpen(false)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [updateSession]
  )

  useEffect(() => {
    if (!activeSession || confirmOpen || pauseOpen || payModalOpen || mobilePanelOpen || isTimeUp || submitting || pausing) return
    const lockedCurrent = Boolean(activeSession.items?.[current]?.locked)
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
      const key = e.key.toLowerCase()
      if (key in LETTER_TO_IDX) {
        if (lockedCurrent) return
        e.preventDefault()
        handleSelectOption(LETTER_TO_IDX[key])
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        handleJump(current + 1)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        handleJump(current - 1)
      } else if (key === 'r') {
        if (lockedCurrent) return
        e.preventDefault()
        handleToggleFlag()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeSession, confirmOpen, pauseOpen, payModalOpen, mobilePanelOpen, isTimeUp, submitting, pausing, current, handleJump, handleSelectOption, handleToggleFlag])

  const sessionFormasiMismatch =
    Boolean(formasiId) &&
    Boolean(activeSession?.formasiId) &&
    activeSession.formasiId !== resolvedFormasi

  if (loadingProfile || !activeProfile || !activeSession || activeSession.type !== examKey || sessionFormasiMismatch) {
    return null
  }

  const currentItem = activeSession.items[current]
  const answeredCount = Object.values(activeSession.answers || {}).filter((v) => v !== null && v !== undefined).length
  const flaggedCount = Object.values(activeSession.flags || {}).filter(Boolean).length
  const unansweredCount = Math.max(0, total - answeredCount)
  const isFlagged = Boolean(activeSession.flags?.[current])
  const isLockedQuestion = Boolean(currentItem?.locked)
  const freeCount = activeSession.freeCount || meta?.payment?.freeQuestions || 10
  const ticketCost = activeSession.ticketCost || getTicketCost(examKey)
  const userTickets = Number(activeProfile.tickets || 0)
  const isUnlimited = Boolean(activeProfile.isUnlimited)
  const hasEnoughTickets = isUnlimited || userTickets >= ticketCost
  const basePrice = meta?.payment?.packages?.[0]?.price || 2000
  const examName =
    examKey === 'SKB'
      ? `SKB · ${activeSession.formasiNama || 'Pranata Komputer'}`
      : examKey === 'LATIHAN_SKD'
        ? `${activeSession.formasiNama || 'Latihan SKD'} (5 Soal)`
        : SUBTEST_EXAMS[examKey]
          ? `${activeSession.formasiNama || examKey} · ${SUBTEST_EXAMS[examKey].nama}`
          : activeSession.formasiNama || 'Seleksi Kompetensi Dasar'

  const handleUnlockNow = async () => {
    setUnlockError('')
    setUnlocking(true)
    try {
      await unlockActiveExam()
    } catch (err) {
      setUnlockError(err.message || 'Gagal membuka soal. Pastikan tiket/pembayaran aktif.')
    } finally {
      setUnlocking(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col pb-28 lg:pb-8">
      <ExamHeader
        examName={examName}
        userName={activeProfile.name}
        isTimed={isTimed}
        remainingSec={remainingSec}
        elapsedSec={elapsedSec}
        answeredCount={answeredCount}
        totalSoal={total}
        onOpenPause={() => {
          setPauseError('')
          setPauseOpen(true)
        }}
        onOpenFinish={() => setConfirmOpen(true)}
        onToggleMobilePanel={() => setMobilePanelOpen((v) => !v)}
      />

      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-3 py-5 sm:px-6 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-8 xl:col-span-9">
          {isLockedQuestion ? (
            <section className="card relative overflow-hidden p-6 text-center sm:p-10">
              <div className="absolute inset-x-0 top-0 h-[3px] bg-warn" />
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border badge-tone-warn">
                <Lock className="h-7 w-7" />
              </div>
              <h2 className="font-editorial mt-4 text-2xl font-semibold text-fg sm:text-3xl">
                Batas {freeCount} Soal Gratis Tercapai
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted">
                Soal nomor <strong className="text-fg">{freeCount + 1} sampai {total}</strong> masih terkunci.
                Buka akses penuh untuk melanjutkan ujian ini tanpa kehilangan {freeCount} jawaban pertama Anda, lengkap dengan
                pembahasan &amp; analisis kesiapan.
              </p>

              {unlockError && (
                <p className="mx-auto mt-4 max-w-md rounded-xl border badge-tone-bad px-3.5 py-2 text-xs">
                  {unlockError}
                </p>
              )}

              <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                {hasEnoughTickets ? (
                  <button
                    type="button"
                    disabled={unlocking}
                    onClick={handleUnlockNow}
                    className="btn-emerald w-full px-6 py-3 sm:w-auto"
                  >
                    {unlocking ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Ticket className="h-4 w-4" />
                    )}
                    <span>
                      {isUnlimited
                        ? 'Buka Akses Penuh (Akun Unlimited)'
                        : `Pakai ${ticketCost} Tiket Saya (${userTickets} tersedia)`}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPayModalOpen(true)}
                    className="btn-primary w-full px-6 py-3 sm:w-auto"
                  >
                    <QrCode className="h-4 w-4" />
                    <span>
                      Beli Tiket (Butuh {ticketCost} Tiket · Mulai Rp {Number(basePrice).toLocaleString('id-ID')})
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="btn-ghost w-full px-5 py-3 text-xs sm:w-auto sm:text-sm"
                >
                  <CheckCircle2 className="h-4 w-4 text-accent" />
                  <span>Selesai dengan {freeCount} Soal Saja</span>
                </button>
              </div>
            </section>
          ) : (
            <QuestionView
              index={current}
              total={total}
              item={currentItem}
              selectedDisplayIdx={activeSession.answers?.[current]}
              flagged={isFlagged}
              onSelect={handleSelectOption}
            />
          )}

          <div className="card hidden items-center justify-between gap-3 p-4 lg:flex">
            <button
              type="button"
              disabled={current === 0}
              onClick={() => handleJump(current - 1)}
              className="btn-ghost"
            >
              <ChevronLeft className="h-4 w-4" />
              Sebelumnya
            </button>

            <button
              type="button"
              disabled={isLockedQuestion}
              onClick={handleToggleFlag}
              className={clsx(
                'btn border disabled:cursor-not-allowed disabled:opacity-45',
                isFlagged && !isLockedQuestion
                  ? 'badge-tone-warn'
                  : 'border-line-strong bg-surface text-muted hover:border-warn hover:text-fg'
              )}
            >
              <Flag className="h-4 w-4" />
              <span>{isFlagged && !isLockedQuestion ? 'Batal Ragu-ragu' : 'Tandai Ragu-ragu'}</span>
            </button>

            {current < total - 1 ? (
              <button
                type="button"
                onClick={() => handleJump(current + 1)}
                className="btn-primary"
              >
                <span>Simpan &amp; Lanjutkan</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="btn-primary"
              >
                Selesai Ujian
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-faint">
            <p className="flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span>
                {isTimed ? 'Mode Dengan Waktu' : 'Mode Tanpa Waktu'} · Gunakan{' '}
                <strong className="font-semibold text-fg">Selesaikan Nanti</strong> bila ingin melanjutkan di lain waktu.
                <span className="hidden sm:inline"> Pintasan: A–E, ←/→, R.</span>
              </span>
            </p>
            <span className={clsx('inline-flex items-center gap-1 text-[11px] font-semibold', syncWarning ? 'text-warn' : 'text-ok')}>
              <Cloud className="h-3.5 w-3.5 shrink-0" />
              {syncWarning
                ? syncWarning
                : lastSyncedAt
                  ? `Tersimpan otomatis (${lastSyncedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })})`
                  : 'Simpan otomatis aktif'}
            </span>
          </div>
        </div>

        <aside className="hidden lg:col-span-4 lg:block xl:col-span-3">
          <div className="sticky top-22">
            <NumberPanel
              items={activeSession.items}
              answers={activeSession.answers}
              flags={activeSession.flags}
              current={current}
              onJump={handleJump}
              examType={examKey}
            />
          </div>
        </aside>
      </main>

      {/* Sticky Bottom Bar Mobile */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 px-3 py-3 backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          <button
            type="button"
            disabled={current === 0}
            onClick={() => handleJump(current - 1)}
            className="btn-ghost flex-1 px-3 py-2.5 text-xs"
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </button>

          <button
            type="button"
            disabled={isLockedQuestion}
            onClick={handleToggleFlag}
            className={clsx(
              'btn flex-1 border px-3 py-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-45',
              isFlagged && !isLockedQuestion
                ? 'badge-tone-warn'
                : 'border-line-strong bg-surface text-muted'
            )}
          >
            <Flag className="h-3.5 w-3.5" />
            Ragu
          </button>

          {current < total - 1 ? (
            <button
              type="button"
              onClick={() => handleJump(current + 1)}
              className="btn-primary flex-[1.4] px-3 py-2.5 text-xs"
            >
              Lanjut
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="btn-primary flex-[1.4] px-3 py-2.5 text-xs"
            >
              Selesai
            </button>
          )}
        </div>
      </div>

      {/* Laci Panel Nomor Mobile */}
      {mobilePanelOpen && (
        <div className="fixed inset-0 z-30 flex justify-end bg-black/70 backdrop-blur-xs lg:hidden">
          <div className="flex h-full w-full max-w-xs flex-col border-l border-line bg-canvas p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-bold text-fg">Daftar Nomor Soal</span>
              <button
                type="button"
                onClick={() => setMobilePanelOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-elevated text-muted hover:text-fg"
                aria-label="Tutup panel nomor"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <NumberPanel
                items={activeSession.items}
                answers={activeSession.answers}
                flags={activeSession.flags}
                current={current}
                onJump={handleJump}
                examType={examKey}
              />
            </div>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Selesaikan Nanti (Simpan ke Database Cloud) */}
      <ModalDialog
        open={pauseOpen}
        onClose={() => !pausing && setPauseOpen(false)}
        title="Simpan & Selesaikan Nanti?"
        description="Jawaban, tanda ragu-ragu, nomor terakhir, dan sisa waktu Anda akan dibekukan dan disimpan ke database cloud. Anda dapat melanjutkan ujian ini kapan saja dari browser atau perangkat lain."
        actions={
          <>
            <button
              type="button"
              autoFocus
              disabled={pausing}
              onClick={() => setPauseOpen(false)}
              className="btn-ghost"
            >
              Lanjut Mengerjakan
            </button>
            <button
              type="button"
              disabled={pausing}
              onClick={handlePauseConfirm}
              className="btn border badge-tone-warn hover:brightness-95"
            >
              {pausing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <PauseCircle className="h-4 w-4" />
                  Ya, Simpan &amp; Tunda
                </>
              )}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
            <div className="rounded-xl border badge-tone-ok p-3">
              <div className="font-mono text-lg font-bold tabular-nums">{answeredCount}</div>
              <div className="text-muted">Dijawab</div>
            </div>
            <div className="rounded-xl border badge-tone-warn p-3">
              <div className="font-mono text-lg font-bold tabular-nums">{flaggedCount}</div>
              <div className="text-muted">Ragu-ragu</div>
            </div>
            <div className="rounded-xl border border-line bg-canvas p-3">
              <div className="font-mono text-sm font-bold text-fg tabular-nums">
                {isTimed ? formatDuration(remainingSec) : 'Bebas'}
              </div>
              <div className="mt-0.5 text-muted">{isTimed ? 'Sisa Waktu' : 'Tanpa Waktu'}</div>
            </div>
          </div>
          {pauseError && (
            <p className="rounded-xl border badge-tone-bad px-3 py-2 text-xs">
              {pauseError}
            </p>
          )}
        </div>
      </ModalDialog>

      {/* Dialog Konfirmasi Selesai */}
      <ModalDialog
        open={confirmOpen}
        onClose={() => !submitting && !isTimeUp && setConfirmOpen(false)}
        title={isTimeUp ? 'Waktu Ujian Telah Habis' : 'Akhiri & Kumpulkan Ujian?'}
        description={
          isTimeUp
            ? 'Batas waktu sesi ini sudah berakhir. Klik tombol di bawah untuk mengirim jawaban Anda ke server dan melihat hasil nilai.'
            : 'Jawaban akan dikirim ke server untuk dinilai otomatis dan disimpan ke riwayat dashboard Anda.'
        }
        actions={
          <>
            {!isTimeUp && (
              <button
                type="button"
                autoFocus
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                className="btn-ghost"
              >
                Kembali ke Ujian
              </button>
            )}
            <button
              type="button"
              disabled={submitting}
              onClick={handleComplete}
              className="btn-primary"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menilai &amp; Menyimpan...
                </>
              ) : (
                'Ya, Selesai & Lihat Nilai'
              )}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
            <div className="rounded-xl border badge-tone-ok p-3">
              <div className="font-mono text-lg font-bold tabular-nums">{answeredCount}</div>
              <div className="text-muted">Dijawab</div>
            </div>
            <div className="rounded-xl border badge-tone-warn p-3">
              <div className="font-mono text-lg font-bold tabular-nums">{flaggedCount}</div>
              <div className="text-muted">Ragu-ragu</div>
            </div>
            <div className="rounded-xl border border-line bg-canvas p-3">
              <div className="font-mono text-lg font-bold text-fg tabular-nums">{unansweredCount}</div>
              <div className="text-muted">Kosong</div>
            </div>
          </div>
          {submitError && (
            <p className="rounded-xl border badge-tone-bad px-3 py-2 text-xs">
              {submitError}
            </p>
          )}
        </div>
      </ModalDialog>

      {/* Modal Pembayaran QRIS / Midtrans -> otomatis buka soal 11..110 saat lunas */}
      <PaymentModal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        sessionId={activeSession.id}
        onPaid={async () => {
          await handleUnlockNow()
        }}
      />
    </div>
  )
}
