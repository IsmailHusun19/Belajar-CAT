import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { api } from '../lib/api.js'
import { DEFAULT_SKB_FORMASI_ID, SKB_FORMASI } from '../config/exam.js'
import { loadExamSession, saveExamSession } from '../lib/localSession.js'

const StoreContext = createContext(null)
const NAV_PROFILE_HINT_KEY = 'siapcat_nav_profile_v1'

function loadProfileHint() {
  try {
    const raw = window.localStorage.getItem(NAV_PROFILE_HINT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || !parsed.name) return null
    return {
      name: String(parsed.name),
      tickets: Number(parsed.tickets || 0),
      isUnlimited: Boolean(parsed.isUnlimited),
      isVipBuyer: Boolean(parsed.isVipBuyer),
      referralEnabled: Boolean(parsed.referralEnabled),
    }
  } catch {
    return null
  }
}

function saveProfileHint(profile) {
  try {
    if (!profile?.name) {
      window.localStorage.removeItem(NAV_PROFILE_HINT_KEY)
      return null
    }
    const hint = {
      name: String(profile.name),
      tickets: Number(profile.tickets || 0),
      isUnlimited: Boolean(profile.isUnlimited),
      isVipBuyer: Boolean(profile.isVipBuyer),
      referralEnabled: Boolean(profile.referralEnabled),
    }
    window.localStorage.setItem(NAV_PROFILE_HINT_KEY, JSON.stringify(hint))
    return hint
  } catch {
    return null
  }
}

/**
 * Jangkar timestamp endsAt ke jam lokal browser berdasarkan remainingSec dari server
 * agar perbedaan jam komputer/HP peserta tidak memotong waktu atau memicu auto-submit prematur.
 */
function anchorSessionTimer(srvSession) {
  if (!srvSession) return null
  const isTimed = srvSession.isTimed !== false
  const remSec = Math.max(0, Number(srvSession.remainingSec ?? srvSession.durationSec ?? 0))
  const elapsedSec = Math.max(0, Number(srvSession.elapsedSec || 0))
  const now = Date.now()
  return {
    ...srvSession,
    isTimed,
    remainingSec: remSec,
    endsAt: isTimed ? now + remSec * 1000 : null,
    elapsedSec,
    startedLocalAt: now - elapsedSec * 1000,
  }
}

const DEFAULT_META = {
  publicAuthEnabled: true,
  publicAuthNotice:
    'Sistem kami masih dalam tahap pengembangan (on going) dan secepatnya akan segera dipublikasikan.',
  totalQuestions: 0,
  perCategory: {},
  perFormasi: {},
  totalUsers: 0,
  totalAttempts: 0,
  nationalApplicants: null,
  formasi: SKB_FORMASI.map((f) => ({ ...f, questionCount: 0 })),
  rumpunList: [],
  referral: { partnerPct: 40, platformPct: 60 },
  donation: { enabled: false },
  payment: {
    enabled: true,
    mode: 'midtrans_sandbox',
    freeQuestions: 10,
    freeDrillLimit: 5,
    packages: [
      { id: 'pack1', name: '1 Tiket Latihan', price: 2000, tickets: 1, badge: 'Satuan' },
      { id: 'pack3', name: '3 Tiket (1× Full SKD/SKB)', price: 5000, tickets: 3, badge: 'Hemat' },
      { id: 'pack9', name: '9 Tiket (3× Full SKD/SKB)', price: 10000, tickets: 9, badge: 'Paling Hemat' },
    ],
    ticketCosts: { LATIHAN_SKD: 0, TWK: 1, TIU: 1, TKP: 1, SKD: 3, SKB: 3 },
    midtransClientKey: '',
    hasMidtransReady: false,
    whatsappConfirm: '',
  },
}

export function StoreProvider({ children }) {
  const [meta, setMeta] = useState(DEFAULT_META)
  const [loadingMeta, setLoadingMeta] = useState(true)
  const [activeProfile, setActiveProfile] = useState(null)
  const [profileHint, setProfileHint] = useState(() => loadProfileHint())
  const [loadingProfile, setLoadingProfile] = useState(true)
  const [session, setSession] = useState(() => loadExamSession())
  const [donationOpen, setDonationOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)

  const sessionRef = useRef(session)
  sessionRef.current = session
  const profileRef = useRef(activeProfile)
  profileRef.current = activeProfile
  const syncAbortRef = useRef(null)

  // Persist sesi ujian aktif di localStorage agar tahan refresh seketika
  useEffect(() => {
    saveExamSession(session)
  }, [session])

  // Sinkronisasi sesi ujian antar-tab agar tab duplikat tidak saling menimpa jawaban atau mengirim skor 0
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== 'cpns-sim:session:v2') return
      setSession(loadExamSession())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Sinkronkan hint ringan navbar agar refresh tidak memunculkan kilasan tombol Masuk/Daftar
  useEffect(() => {
    if (loadingProfile && !activeProfile) return
    setProfileHint(saveProfileHint(activeProfile))
  }, [activeProfile, loadingProfile])

  const refreshMeta = useCallback(async () => {
    try {
      const data = await api.get('/api/meta')
      setMeta({
        publicAuthEnabled: data.publicAuthEnabled === true,
        publicAuthNotice: data.publicAuthNotice || DEFAULT_META.publicAuthNotice,
        totalQuestions: data.totalQuestions || 0,
        perCategory: data.perCategory || {},
        perFormasi: data.perFormasi || {},
        totalUsers: data.totalUsers || 0,
        totalAttempts: data.totalAttempts || 0,
        nationalApplicants: data.nationalApplicants || null,
        formasi: data.formasi?.length ? data.formasi : DEFAULT_META.formasi,
        rumpunList: Array.isArray(data.rumpunList) ? data.rumpunList : [],
        referral: data.referral || DEFAULT_META.referral,
        donation: data.donation || { enabled: false },
        payment: data.payment || DEFAULT_META.payment,
      })
    } catch (err) {
      console.error('[store] Gagal memuat /api/meta:', err)
    } finally {
      setLoadingMeta(false)
    }
  }, [])

  const reconcileLocalSession = useCallback((profile) => {
    const cur = sessionRef.current
    if (!cur?.id || !profile?.key || cur.user !== profile.key) return
    const aliveOnServer = (profile.pendingSessions || []).some((s) => s.id === cur.id)
    if (!aliveOnServer) {
      setSession((prev) => (prev && prev.id === cur.id ? null : prev))
    }
  }, [])

  const refreshProfile = useCallback(async () => {
    try {
      const res = await api.get('/api/auth/me')
      const prof = res.profile || null
      setActiveProfile(prof)
      if (prof) reconcileLocalSession(prof)
      return prof
    } catch {
      setActiveProfile(null)
      return null
    } finally {
      setLoadingProfile(false)
    }
  }, [reconcileLocalSession])

  useEffect(() => {
    refreshMeta()
    refreshProfile()
  }, [refreshMeta, refreshProfile])

  // Heartbeat 60 detik untuk indikator User Online di Admin
  useEffect(() => {
    if (!activeProfile?.key) return
    const beat = () => api.post('/api/heartbeat', {}).catch(() => {})
    const id = setInterval(beat, 60_000)
    const onVis = () => {
      if (document.visibilityState === 'visible') beat()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [activeProfile?.key])

  const login = useCallback(async (email, password) => {
    const res = await api.post('/api/auth/login', { email, password })
    setActiveProfile(res.profile)
    if (res.profile) reconcileLocalSession(res.profile)
    return res.profile
  }, [reconcileLocalSession])

  const register = useCallback(async (name, email, password, refCode = '') => {
    const res = await api.post('/api/auth/register', { name, email, password, refCode: refCode || undefined })
    setActiveProfile(res.profile)
    return res.profile
  }, [])

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout', {}).catch(() => {})
    setActiveProfile(null)
    setProfileHint(saveProfileHint(null))
    setSession(null)
  }, [])

  const updateProfileName = useCallback(async (name) => {
    const res = await api.patch('/api/auth/profile', { name })
    if (res.profile) setActiveProfile(res.profile)
    return res.profile
  }, [])

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    return api.post('/api/auth/change-password', { currentPassword, newPassword })
  }, [])

  const startExam = useCallback(async (type, formasiId = DEFAULT_SKB_FORMASI_ID, isTimed = true) => {
    const res = await api.post('/api/exams/start', {
      type,
      formasiId: formasiId || (type === 'SKB' ? DEFAULT_SKB_FORMASI_ID : null),
      isTimed: Boolean(isTimed),
    })
    const anchored = anchorSessionTimer(res.session)
    setSession(anchored)
    setActiveProfile((prev) => {
      if (!prev) return prev
      const nextTickets = res.usedTicket
        ? (res.ticketsRemaining ?? Math.max(0, (prev.tickets || 0) - 1))
        : prev.tickets
      const summary = {
        id: anchored.id,
        type: anchored.type,
        formasiId: anchored.formasiId || null,
        formasiNama: anchored.formasiNama || null,
        isTimed: anchored.isTimed !== false,
        durationSec: Number(anchored.durationSec || 0),
        remainingSec: Number(anchored.remainingSec || 0),
        expired: false,
        elapsedSec: Number(anchored.elapsedSec || 0),
        answeredCount: Object.keys(anchored.answers || {}).length,
        totalSoal: (anchored.items || []).length,
        current: Number(anchored.current || 0),
        unlocked: Boolean(anchored.unlocked),
        freeCount: Number(anchored.freeCount || 10),
        ticketCost: Number(anchored.ticketCost || 0),
        status: 'active',
        startedAt: anchored.startedAt,
        updatedAt: new Date().toISOString(),
      }
      const existing = (prev.pendingSessions || []).filter((s) => s.id !== anchored.id)
      return { ...prev, tickets: nextTickets, pendingSessions: [summary, ...existing] }
    })
    return anchored
  }, [])

  const syncSessionToServer = useCallback(async (remainingSec, elapsedSec) => {
    const cur = sessionRef.current
    if (!cur?.id) return null
    saveExamSession({
      ...cur,
      remainingSec: Math.max(0, Math.floor(Number(remainingSec || 0))),
      elapsedSec: Math.max(0, Math.floor(Number(elapsedSec || 0))),
    })
    try {
      if (syncAbortRef.current) syncAbortRef.current.abort()
      const ctrl = new AbortController()
      syncAbortRef.current = ctrl
      return await api.post(
        '/api/exams/pause',
        {
          sessionId: cur.id,
          answers: cur.answers || {},
          flags: cur.flags || {},
          current: cur.current || 0,
          remainingSec,
          elapsedSec,
          pause: false,
        },
        { signal: ctrl.signal }
      )
    } catch (err) {
      if (err?.name === 'AbortError') return { ok: false, aborted: true }
      return { ok: false, status: err?.status || 0, error: err?.message || 'Gagal sinkronisasi' }
    }
  }, [])

  const pauseAndSaveExam = useCallback(
    async (remainingSec, elapsedSec) => {
      if (syncAbortRef.current) {
        syncAbortRef.current.abort()
        syncAbortRef.current = null
      }
      const cur = sessionRef.current
      if (!cur?.id) {
        setSession(null)
        return null
      }
      await api.post('/api/exams/pause', {
        sessionId: cur.id,
        answers: cur.answers || {},
        flags: cur.flags || {},
        current: cur.current || 0,
        remainingSec,
        elapsedSec,
        pause: true,
      })
      setSession(null)
      await refreshProfile()
      return true
    },
    [refreshProfile]
  )

  const resumeServerExam = useCallback(async (sessionId) => {
    const prevLocal = sessionRef.current
    const res = await api.post('/api/exams/resume', { sessionId })
    const anchored = anchorSessionTimer(res.session)
    // Pertahankan jawaban & flag lokal yang belum sempat tersinkron jika melanjutkan sesi yang sama
    if (prevLocal && prevLocal.id === anchored.id) {
      anchored.answers = { ...(anchored.answers || {}), ...(prevLocal.answers || {}) }
      anchored.flags = { ...(anchored.flags || {}), ...(prevLocal.flags || {}) }
      if (Number.isInteger(prevLocal.current)) anchored.current = prevLocal.current
    }
    setSession(anchored)
    return anchored
  }, [])

  const discardServerSession = useCallback(
    async (sessionId) => {
      if (syncAbortRef.current) {
        syncAbortRef.current.abort()
        syncAbortRef.current = null
      }
      if (sessionId) {
        await api.delete(`/api/exams/session/${encodeURIComponent(sessionId)}`).catch(() => {})
      }
      setSession((prev) => (prev && (!sessionId || prev.id === sessionId) ? null : prev))
      await refreshProfile()
    },
    [refreshProfile]
  )

  const unlockActiveExam = useCallback(async () => {
    const cur = sessionRef.current
    if (!cur?.id) throw new Error('Sesi ujian tidak ditemukan.')
    const res = await api.post('/api/exams/unlock', { sessionId: cur.id })
    setSession((prev) => {
      if (!prev || prev.id !== cur.id) return prev
      const nextItems = res.items || prev.items || []
      const cleanedLocal = {}
      for (const [k, v] of Object.entries(prev.answers || {})) {
        const idx = Number(k)
        const oldIt = prev.items?.[idx]
        const newIt = nextItems[idx]
        if (!oldIt || oldIt.locked || !newIt || oldIt.id === newIt.id) {
          cleanedLocal[k] = v
        }
      }
      return {
        ...prev,
        unlocked: true,
        items: nextItems,
        answers: { ...(res.answers || {}), ...cleanedLocal },
      }
    })
    if (res.ticketsRemaining !== undefined) {
      setActiveProfile((prev) => (prev ? { ...prev, tickets: res.ticketsRemaining } : prev))
    }
    return res
  }, [])

  const updateSession = useCallback((updater) => {
    setSession((prev) => {
      if (!prev) return prev
      return typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }
    })
  }, [])

  const discardSession = useCallback(() => {
    setSession(null)
  }, [])

  const finishExam = useCallback(async (elapsedSec = null) => {
    if (syncAbortRef.current) {
      syncAbortRef.current.abort()
      syncAbortRef.current = null
    }
    const cur = sessionRef.current
    if (!cur?.id) return null
    const payload = {
      sessionId: cur.id,
      elapsedSec: Number.isFinite(elapsedSec) ? elapsedSec : undefined,
      answers: cur.answers || {},
    }
    const res = await api.post('/api/exams/finish', payload)
    setSession(null)
    if (res.attempt) {
      setActiveProfile((prev) => {
        if (!prev) return prev
        const existing = prev.attempts || []
        const alreadyHas = existing.some((a) => a.id === res.attempt.id)
        return {
          ...prev,
          attempts: alreadyHas ? existing : [...existing, res.attempt],
          pendingSessions: (prev.pendingSessions || []).filter((s) => s.id !== cur.id),
        }
      })
    }
    return res.attemptId
  }, [])

  const finalizeExpiredSession = useCallback(async (sessionId) => {
    if (!sessionId) return null
    const res = await api.post('/api/exams/finish', { sessionId })
    setSession((prev) => (prev && prev.id === sessionId ? null : prev))
    if (res.attempt) {
      setActiveProfile((prev) => {
        if (!prev) return prev
        const existing = prev.attempts || []
        const alreadyHas = existing.some((a) => a.id === res.attempt.id)
        return {
          ...prev,
          attempts: alreadyHas ? existing : [...existing, res.attempt],
          pendingSessions: (prev.pendingSessions || []).filter((s) => s.id !== sessionId),
        }
      })
    }
    return res.attemptId
  }, [])

  const value = useMemo(() => {
    const activeUser = activeProfile?.key || null
    const activeSession = session && session.user === activeUser ? session : null
    return {
      meta,
      loadingMeta,
      refreshMeta,
      activeUser,
      activeProfile,
      profileHint,
      loadingProfile,
      refreshProfile,
      session,
      activeSession,
      login,
      register,
      logout,
      updateProfileName,
      changePassword,
      startExam,
      syncSessionToServer,
      pauseAndSaveExam,
      resumeServerExam,
      discardServerSession,
      unlockActiveExam,
      updateSession,
      discardSession,
      finishExam,
      finalizeExpiredSession,
      donationOpen,
      setDonationOpen,
      paymentOpen,
      setPaymentOpen,
    }
  }, [
    meta,
    loadingMeta,
    refreshMeta,
    activeProfile,
    profileHint,
    loadingProfile,
    refreshProfile,
    session,
    login,
    register,
    logout,
    updateProfileName,
    changePassword,
    startExam,
    syncSessionToServer,
    pauseAndSaveExam,
    resumeServerExam,
    discardServerSession,
    unlockActiveExam,
    updateSession,
    discardSession,
    finishExam,
    finalizeExpiredSession,
    donationOpen,
    paymentOpen,
  ])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore harus dipanggil di dalam StoreProvider')
  return ctx
}
