import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  User,
  Mail,
  Calendar,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Ticket,
  ShieldCheck,
  Loader2,
  Save,
  Lock,
  Share2,
  LogOut,
  ChevronRight,
  ChevronDown,
  Sparkles,
  Headphones,
  Layers,
  Zap,
  Infinity as InfinityIcon,
  AlertCircle,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import Badge from '../components/ui/Badge.jsx'
import TicketAccessComparison from '../components/ui/TicketAccessComparison.jsx'
import { useStore } from '../hooks/useStore.jsx'
import { formatDateShort } from '../lib/shuffle.js'

function formatRupiah(n) {
  return `Rp ${Number(n || 0).toLocaleString('id-ID')}`
}

function getInitials(name) {
  const parts = String(name || 'P')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return (parts[0] || 'P').slice(0, 2).toUpperCase()
}

const MOBILE_TABS = [
  { id: 'akun', label: 'Akun', icon: User },
  { id: 'keamanan', label: 'Password', icon: KeyRound },
  { id: 'paket', label: 'Info Paket', icon: Ticket },
]

export default function ProfilePage() {
  const navigate = useNavigate()
  const {
    meta,
    activeProfile,
    loadingProfile,
    updateProfileName,
    changePassword,
    logout,
  } = useStore()

  const [mobileTab, setMobileTab] = useState('akun')
  const [displayName, setDisplayName] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [nameMsg, setNameMsg] = useState({ type: '', text: '' })

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [savingPass, setSavingPass] = useState(false)
  const [passMsg, setPassMsg] = useState({ type: '', text: '' })
  const [passFieldErrors, setPassFieldErrors] = useState({})
  const [loggingOut, setLoggingOut] = useState(false)

  const nameInputRef = useRef(null)
  const curPassRef = useRef(null)
  const newPassRef = useRef(null)
  const confirmPassRef = useRef(null)

  useEffect(() => {
    if (!loadingProfile && !activeProfile) navigate('/', { replace: true })
  }, [loadingProfile, activeProfile, navigate])

  useEffect(() => {
    if (activeProfile?.name) setDisplayName(activeProfile.name)
  }, [activeProfile?.name])

  const stats = useMemo(() => {
    const attempts = activeProfile?.attempts || []
    let tryoutCount = 0
    let practiceCount = 0
    for (const a of attempts) {
      if (a.type === 'SKD' || a.type === 'SKB') tryoutCount += 1
      else practiceCount += 1
    }
    return { tryoutCount, practiceCount }
  }, [activeProfile?.attempts])

  if (loadingProfile) {
    return (
      <AppShell>
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted">
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
          <span className="text-sm">Memuat profil peserta...</span>
        </div>
      </AppShell>
    )
  }

  if (!activeProfile) return null

  const payment = meta?.payment || {}
  const freeDrillLimit = Number(payment.freeDrillLimit || 5)
  const packages = payment.packages?.length
    ? payment.packages
    : [
        { id: 'pack1', name: '1 Tiket Latihan', price: 2000, tickets: 1 },
        { id: 'pack3', name: '3 Tiket (1× Full SKD/SKB)', price: 5000, tickets: 3 },
        { id: 'pack9', name: '9 Tiket (3× Full SKD/SKB)', price: 10000, tickets: 9 },
      ]

  const ticketCount = Number(activeProfile.tickets || 0)
  const isUnlimited = Boolean(activeProfile.isUnlimited)
  const showUnlimited = isUnlimited || ticketCount >= 900000
  const isVipBuyer = Boolean(activeProfile.isVipBuyer)
  const isFreeAccount = !isVipBuyer && !isUnlimited && ticketCount === 0
  const initials = getInitials(activeProfile.name)
  const nameChanged = displayName.trim() !== String(activeProfile.name || '').trim()

  const statusLabel = isFreeAccount
    ? 'Akun Free'
    : showUnlimited
      ? 'VIP Unlimited'
      : 'Akun Premium'

  const handleSaveName = async (e) => {
    e.preventDefault()
    setNameMsg({ type: '', text: '' })
    const clean = displayName.trim()
    if (clean.length < 2) {
      setNameMsg({ type: 'error', text: 'Nama lengkap minimal 2 karakter.' })
      nameInputRef.current?.focus()
      return
    }
    setSavingName(true)
    try {
      await updateProfileName(clean)
      setNameMsg({ type: 'ok', text: 'Nama profil berhasil diperbarui.' })
    } catch (err) {
      setNameMsg({ type: 'error', text: err.message || 'Gagal memperbarui nama.' })
    } finally {
      setSavingName(false)
    }
  }

  const validatePassBlur = (field) => {
    setPassFieldErrors((prev) => {
      const next = { ...prev }
      if (field === 'new' && newPassword) {
        if (newPassword.length < 6) next.new = 'Minimal 6 karakter.'
        else if (currentPassword && newPassword === currentPassword) {
          next.new = 'Harus berbeda dari password saat ini.'
        } else {
          delete next.new
        }
      }
      if (field === 'confirm' && confirmPassword) {
        if (confirmPassword !== newPassword) next.confirm = 'Konfirmasi password belum cocok.'
        else delete next.confirm
      }
      return next
    })
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    setPassMsg({ type: '', text: '' })

    if (!currentPassword) {
      setPassFieldErrors({ current: 'Masukkan password saat ini.' })
      curPassRef.current?.focus()
      return
    }
    if (newPassword.length < 6) {
      setPassFieldErrors({ new: 'Password baru minimal 6 karakter.' })
      newPassRef.current?.focus()
      return
    }
    if (newPassword === currentPassword) {
      setPassFieldErrors({ new: 'Password baru harus berbeda dari password saat ini.' })
      newPassRef.current?.focus()
      return
    }
    if (newPassword !== confirmPassword) {
      setPassFieldErrors({ confirm: 'Konfirmasi password baru tidak cocok.' })
      confirmPassRef.current?.focus()
      return
    }

    setPassFieldErrors({})
    setSavingPass(true)
    try {
      await changePassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPassMsg({
        type: 'ok',
        text: 'Password berhasil diganti. Gunakan password baru pada login berikutnya.',
      })
    } catch (err) {
      setPassMsg({ type: 'error', text: err.message || 'Gagal mengganti password.' })
    } finally {
      setSavingPass(false)
    }
  }

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      await logout()
      navigate('/', { replace: true })
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl animate-fade-in space-y-5 sm:space-y-6">
        {/* Kartu Peserta (Hero Identitas) */}
        <section
          className={clsx(
            'card relative overflow-hidden p-5 sm:p-6 lg:p-7',
            !isFreeAccount && 'border-accent/25'
          )}
        >
          {/* Aksen atmosfer tipis di bagian atas kartu peserta */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px"
            style={{
              background: !isFreeAccount
                ? 'linear-gradient(90deg, transparent, rgba(52, 211, 153, 0.7), transparent)'
                : 'linear-gradient(90deg, transparent, rgba(56, 189, 248, 0.45), transparent)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full blur-3xl"
            style={{
              background: !isFreeAccount
                ? 'radial-gradient(circle, rgba(16, 185, 129, 0.16), transparent 70%)'
                : 'radial-gradient(circle, rgba(56, 189, 248, 0.11), transparent 70%)',
            }}
          />

          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            {/* Identitas Peserta */}
            <div className="flex items-center gap-3.5 sm:gap-4">
              <div className="relative shrink-0">
                <div
                  className={clsx(
                    'flex h-15 w-15 items-center justify-center rounded-2xl border font-editorial text-xl font-semibold tracking-tight sm:h-16 sm:w-16 sm:text-2xl',
                    !isFreeAccount
                      ? 'border-accent/35 bg-accent-soft text-accent shadow-[0_0_24px_-8px_rgba(52,211,153,0.55)]'
                      : 'border-line-strong bg-elevated text-fg'
                  )}
                >
                  {initials}
                </div>
                <span
                  title={statusLabel}
                  className={clsx(
                    'absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-surface',
                    !isFreeAccount ? 'bg-accent text-on-accent' : 'bg-elevated text-cyan'
                  )}
                >
                  {!isFreeAccount ? (
                    <Sparkles className="h-2.5 w-2.5" />
                  ) : (
                    <User className="h-2.5 w-2.5" />
                  )}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate font-editorial text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
                    {activeProfile.name}
                  </h1>
                  <Badge tone={!isFreeAccount ? 'ok' : 'cyan'} className="shrink-0">
                    {statusLabel}
                  </Badge>
                </div>

                <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-muted sm:text-sm">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-faint" />
                  <span className="truncate">{activeProfile.email || 'Belum ada email'}</span>
                </p>

                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-faint sm:text-xs">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  <span>Bergabung {formatDateShort(activeProfile.createdAt)}</span>
                </p>
              </div>
            </div>

            {/* Aksi Utama Desktop */}
            <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
              {activeProfile.referralEnabled && (
                <Link
                  to="/referral"
                  className="btn-ghost border-ok/30 bg-ok/8 px-4 text-xs text-ok hover:bg-ok/15"
                >
                  <Share2 className="h-4 w-4" />
                  Mitra Referral
                </Link>
              )}
              <Link to="/tiket" className="btn-emerald px-5 text-sm">
                <Ticket className="h-4 w-4" />
                {isFreeAccount ? 'Beli Tiket Ujian' : 'Tambah Saldo Tiket'}
              </Link>
            </div>
          </div>

          {/* 3 Metrik Ringkas di dalam Kartu Peserta */}
          <div className="relative mt-5 grid grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-xl border border-line bg-canvas/75 px-3 py-2.5 sm:px-4 sm:py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-faint sm:text-xs">
                <Ticket className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span className="truncate">Saldo Tiket</span>
              </div>
              <div className="mt-1 flex min-w-0 items-baseline gap-1 font-mono text-base font-bold text-fg tabular-nums sm:text-xl">
                {showUnlimited ? (
                  <span className="inline-flex min-w-0 items-center gap-1 text-accent">
                    <InfinityIcon className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
                    <span className="truncate font-sans text-xs font-semibold sm:text-sm">
                      Unlimited
                    </span>
                  </span>
                ) : (
                  <>
                    <span className={clsx('truncate', ticketCount > 0 ? 'text-accent' : 'text-fg')}>
                      {ticketCount.toLocaleString('id-ID')}
                    </span>
                    <span className="shrink-0 font-sans text-[10px] font-medium text-faint sm:text-xs">
                      tiket
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-canvas/75 px-3 py-2.5 sm:px-4 sm:py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-faint sm:text-xs">
                <Layers className="h-3.5 w-3.5 shrink-0 text-cyan" />
                <span className="truncate">Tryout Penuh</span>
              </div>
              <div className="mt-1 flex items-baseline gap-1 font-mono text-lg font-bold text-fg tabular-nums sm:text-xl">
                <span>{stats.tryoutCount}</span>
                <span className="font-sans text-[11px] font-medium text-faint sm:text-xs">
                  sesi
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-line bg-canvas/75 px-3 py-2.5 sm:px-4 sm:py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-faint sm:text-xs">
                <Zap className="h-3.5 w-3.5 shrink-0 text-warn" />
                <span className="truncate">Latihan</span>
              </div>
              <div className="mt-1 flex items-baseline gap-1 font-mono text-lg font-bold text-fg tabular-nums sm:text-xl">
                <span>{stats.practiceCount}</span>
                <span className="font-sans text-[11px] font-medium text-faint sm:text-xs">
                  sesi
                </span>
              </div>
            </div>
          </div>

          {/* CTA Mobile Full-Width */}
          <div className="relative mt-4 flex flex-col gap-2 sm:flex-row lg:hidden">
            <Link to="/tiket" className="btn-emerald min-h-[46px] w-full text-sm">
              <Ticket className="h-4 w-4" />
              {isFreeAccount ? 'Beli Tiket Ujian' : 'Tambah Saldo Tiket'}
            </Link>
            {activeProfile.referralEnabled && (
              <Link
                to="/referral"
                className="btn-ghost min-h-[46px] w-full border-ok/30 bg-ok/8 text-sm text-ok hover:bg-ok/15 sm:w-auto sm:shrink-0"
              >
                <Share2 className="h-4 w-4" />
                Mitra Referral
              </Link>
            )}
          </div>
        </section>

        {/* Segmented Switcher Khusus Mobile & Tablet (< lg) agar tidak perlu scroll panjang */}
        <nav
          aria-label="Bagian pengaturan profil"
          className="grid grid-cols-3 gap-1 rounded-2xl border border-line bg-surface p-1 lg:hidden"
        >
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon
            const active = mobileTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setMobileTab(tab.id)
                  if (tab.id === 'paket') {
                    setCompareTouched(true)
                    setCompareOpen(true)
                  }
                }}
                className={clsx(
                  'flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-all duration-150',
                  active
                    ? 'bg-elevated text-fg shadow-xs ring-1 ring-line-strong'
                    : 'text-muted hover:text-fg'
                )}
              >
                <Icon className={clsx('h-3.5 w-3.5 shrink-0', active && 'text-accent')} />
                <span className="truncate">{tab.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Layout Utama: 2 Kolom di Desktop, Fokus Per Tab di Mobile */}
        <div className="grid items-start gap-5 lg:grid-cols-12">
          {/* Kolom Kiri (Form Pengaturan) */}
          <div className="space-y-5 lg:col-span-7">
            {/* Panel 1: Informasi Akun */}
            <section
              id="panel-akun"
              aria-labelledby="heading-akun"
              className={clsx(mobileTab === 'akun' ? 'block' : 'hidden lg:block')}
            >
              <form
                onSubmit={handleSaveName}
                aria-labelledby="heading-akun"
                className="card space-y-5 p-5 sm:p-6"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent-soft text-accent">
                    <User className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <h2 id="heading-akun" className="text-base font-bold text-fg">
                      Informasi Akun
                    </h2>
                    <p className="text-xs text-muted">
                      Nama ini tampil di dashboard dan kartu skor hasil tryout Anda.
                    </p>
                  </div>
                </div>

                {/* Email Terdaftar (Read-only rapi) */}
                <div className="rounded-xl border border-line bg-canvas/65 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-faint">Email terdaftar</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted">
                      <Lock className="h-3 w-3 text-faint" />
                      Tetap
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm font-semibold text-fg">
                    {activeProfile.email || '-'}
                  </p>
                </div>

                {/* Input Nama Lengkap */}
                <div>
                  <label
                    htmlFor="profile-name"
                    className="mb-1.5 block text-xs font-semibold text-muted"
                  >
                    Nama Lengkap <span aria-hidden="true" className="text-accent">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id="profile-name"
                    name="displayName"
                    type="text"
                    value={displayName}
                    onChange={(e) => {
                      setDisplayName(e.target.value)
                      if (nameMsg.text) setNameMsg({ type: '', text: '' })
                    }}
                    autoComplete="name"
                    enterKeyHint="done"
                    minLength={2}
                    maxLength={60}
                    required
                    aria-invalid={nameMsg.type === 'error'}
                    className="input min-h-[48px] text-base sm:text-sm"
                    placeholder="Masukkan nama lengkap Anda"
                  />
                </div>

                {nameMsg.text && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={clsx(
                      'flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium',
                      nameMsg.type === 'ok'
                        ? 'border-ok/30 bg-ok/8 text-ok'
                        : 'border-bad/30 bg-bad/8 text-bad'
                    )}
                  >
                    {nameMsg.type === 'ok' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>{nameMsg.text}</span>
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="submit"
                    disabled={savingName}
                    className={clsx(
                      'min-h-[46px] w-full text-sm sm:w-auto sm:px-5',
                      nameChanged ? 'btn-primary' : 'btn-ghost'
                    )}
                  >
                    {savingName ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Simpan Nama
                  </button>
                  {!nameChanged && (
                    <span className="text-center text-[11px] text-faint sm:text-right">
                      Belum ada perubahan pada nama.
                    </span>
                  )}
                </div>
              </form>

              {/* Pintasan & Keluar Akun di Mobile (Tab Akun) */}
              <div className="card mt-4 divide-y divide-line overflow-hidden lg:hidden">
                <Link
                  to="/dukungan"
                  className="flex min-h-[54px] items-center justify-between gap-3 px-4 py-3 text-sm transition hover:bg-elevated/60"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-elevated text-muted">
                      <Headphones className="h-4 w-4" />
                    </span>
                    <span>
                      <span className="block font-semibold text-fg">Dukungan &amp; Kontak</span>
                      <span className="block text-xs text-faint">
                        Lapor kendala atau request formasi
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left text-sm transition hover:bg-bad/8 disabled:opacity-50"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-bad/25 bg-bad/10 text-bad">
                      {loggingOut ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <LogOut className="h-4 w-4" />
                      )}
                    </span>
                    <span>
                      <span className="block font-semibold text-bad">Keluar dari Akun</span>
                      <span className="block text-xs text-faint">
                        Akhiri sesi di perangkat ini
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-bad/60" />
                </button>
              </div>
            </section>

            {/* Panel 2: Keamanan & Ganti Password */}
            <section
              id="panel-keamanan"
              aria-labelledby="heading-keamanan"
              className={clsx(mobileTab === 'keamanan' ? 'block' : 'hidden lg:block')}
            >
              <form
                onSubmit={handleChangePassword}
                aria-labelledby="heading-keamanan"
                noValidate
                className="card space-y-5 p-5 sm:p-6"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-warn/25 bg-warn/10 text-warn">
                    <KeyRound className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <h2 id="heading-keamanan" className="text-base font-bold text-fg">
                      Keamanan &amp; Password
                    </h2>
                    <p className="text-xs text-muted">
                      Gunakan minimal 6 karakter dan bedakan dari password sebelumnya.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Password Saat Ini */}
                  <div>
                    <label
                      htmlFor="cur-pass"
                      className="mb-1.5 block text-xs font-semibold text-muted"
                    >
                      Password Saat Ini <span aria-hidden="true" className="text-accent">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
                      <input
                        ref={curPassRef}
                        id="cur-pass"
                        name="currentPassword"
                        type={showCurrent ? 'text' : 'password'}
                        value={currentPassword}
                        onChange={(e) => {
                          setCurrentPassword(e.target.value)
                          if (passFieldErrors.current) {
                            setPassFieldErrors((prev) => ({ ...prev, current: undefined }))
                          }
                          if (passMsg.text) setPassMsg({ type: '', text: '' })
                        }}
                        autoComplete="current-password"
                        enterKeyHint="next"
                        required
                        aria-invalid={Boolean(passFieldErrors.current)}
                        aria-describedby={passFieldErrors.current ? 'cur-pass-err' : undefined}
                        className={clsx(
                          'input min-h-[48px] pr-12 pl-10 text-base sm:text-sm',
                          passFieldErrors.current && 'border-bad/75'
                        )}
                        placeholder="Masukkan password saat ini"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrent((v) => !v)}
                        aria-pressed={showCurrent}
                        aria-label={
                          showCurrent ? 'Sembunyikan password saat ini' : 'Tampilkan password saat ini'
                        }
                        className="absolute top-1/2 right-1 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-faint transition hover:text-fg"
                      >
                        {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {passFieldErrors.current && (
                      <p id="cur-pass-err" className="mt-1.5 flex items-center gap-1 text-xs text-bad">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {passFieldErrors.current}
                      </p>
                    )}
                  </div>

                  {/* Password Baru */}
                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2">
                      <label htmlFor="new-pass" className="text-xs font-semibold text-muted">
                        Password Baru <span aria-hidden="true" className="text-accent">*</span>
                      </label>
                      <span id="new-pass-hint" className="text-[11px] text-faint">
                        Minimal 6 karakter
                      </span>
                    </div>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
                      <input
                        ref={newPassRef}
                        id="new-pass"
                        name="newPassword"
                        type={showNew ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value)
                          if (passFieldErrors.new) {
                            setPassFieldErrors((prev) => ({ ...prev, new: undefined }))
                          }
                          if (passMsg.text) setPassMsg({ type: '', text: '' })
                        }}
                        onBlur={() => validatePassBlur('new')}
                        autoComplete="new-password"
                        enterKeyHint="next"
                        minLength={6}
                        maxLength={128}
                        required
                        aria-invalid={Boolean(passFieldErrors.new)}
                        aria-describedby={
                          passFieldErrors.new ? 'new-pass-hint new-pass-err' : 'new-pass-hint'
                        }
                        className={clsx(
                          'input min-h-[48px] pr-12 pl-10 text-base sm:text-sm',
                          passFieldErrors.new && 'border-bad/75'
                        )}
                        placeholder="Buat password baru"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNew((v) => !v)}
                        aria-pressed={showNew}
                        aria-label={
                          showNew ? 'Sembunyikan password baru' : 'Tampilkan password baru'
                        }
                        className="absolute top-1/2 right-1 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-faint transition hover:text-fg"
                      >
                        {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {passFieldErrors.new && (
                      <p id="new-pass-err" className="mt-1.5 flex items-center gap-1 text-xs text-bad">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {passFieldErrors.new}
                      </p>
                    )}
                  </div>

                  {/* Konfirmasi Password Baru */}
                  <div>
                    <label
                      htmlFor="confirm-pass"
                      className="mb-1.5 block text-xs font-semibold text-muted"
                    >
                      Konfirmasi Password Baru{' '}
                      <span aria-hidden="true" className="text-accent">*</span>
                    </label>
                    <div className="relative">
                      <ShieldCheck className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
                      <input
                        ref={confirmPassRef}
                        id="confirm-pass"
                        name="confirmPassword"
                        type={showNew ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value)
                          if (passFieldErrors.confirm) {
                            setPassFieldErrors((prev) => ({ ...prev, confirm: undefined }))
                          }
                          if (passMsg.text) setPassMsg({ type: '', text: '' })
                        }}
                        onBlur={() => validatePassBlur('confirm')}
                        autoComplete="new-password"
                        enterKeyHint="done"
                        minLength={6}
                        maxLength={128}
                        required
                        aria-invalid={Boolean(passFieldErrors.confirm)}
                        aria-describedby={passFieldErrors.confirm ? 'confirm-pass-err' : undefined}
                        className={clsx(
                          'input min-h-[48px] pl-10 text-base sm:text-sm',
                          passFieldErrors.confirm && 'border-bad/75'
                        )}
                        placeholder="Ulangi password baru"
                      />
                    </div>
                    {passFieldErrors.confirm && (
                      <p
                        id="confirm-pass-err"
                        className="mt-1.5 flex items-center gap-1 text-xs text-bad"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {passFieldErrors.confirm}
                      </p>
                    )}
                  </div>
                </div>

                {passMsg.text && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={clsx(
                      'flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium',
                      passMsg.type === 'ok'
                        ? 'border-ok/30 bg-ok/8 text-ok'
                        : 'border-bad/30 bg-bad/8 text-bad'
                    )}
                  >
                    {passMsg.type === 'ok' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>{passMsg.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingPass}
                  className="btn-primary min-h-[46px] w-full text-sm sm:w-auto sm:px-5"
                >
                  {savingPass ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  Simpan Password Baru
                </button>
              </form>
            </section>
          </div>

          {/* Kolom Kanan (Ringkasan Akses, Perbandingan Paket, & Pintasan Desktop) */}
          <div
            id="panel-paket"
            className={clsx('space-y-5 lg:col-span-5', mobileTab === 'paket' ? 'block' : 'hidden lg:block')}
          >
            {/* Status Akses Anda Saat Ini */}
            <section className="card p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-fg">Status Akses Anda</h2>
                <Badge tone={!isFreeAccount ? 'ok' : 'cyan'}>{statusLabel}</Badge>
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-muted sm:text-sm">
                {isFreeAccount ? (
                  <>
                    Anda memakai <strong className="text-fg">Akun Free</strong>.{' '}
                    <strong className="text-accent">Latihan Cepat #1–#{freeDrillLimit}</strong> bisa
                    dikerjakan gratis tanpa batas (0 tiket). Beli tiket mulai{' '}
                    <strong className="text-ok">{formatRupiah(packages[0]?.price || 2000)}</strong>{' '}
                    untuk membuka Latihan Cepat #{freeDrillLimit + 1}–#20, Latihan Subtes, Tryout SKD,
                    Tryout SKB, dan Analisis Peluang Pelamar.
                  </>
                ) : showUnlimited ? (
                  <>
                    Akun Anda memiliki akses <strong className="text-ok">Unlimited</strong> untuk
                    seluruh Latihan Cepat, Latihan Subtes (TWK/TIU/TKP), Tryout SKD, Tryout SKB
                    (100 formasi), dan Analisis Peluang Pelamar di Cek Formasi.
                  </>
                ) : (
                  <>
                    Saldo <strong className="text-ok">{ticketCount.toLocaleString('id-ID')} tiket</strong>{' '}
                    tersimpan permanen tanpa masa kedaluwarsa. Nikmati{' '}
                    <strong className="text-fg">Latihan Cepat #1–#20 (0 tiket)</strong>,{' '}
                    <strong className="text-fg">Latihan Subtes (1 tiket)</strong>, serta{' '}
                    <strong className="text-fg">Tryout SKD &amp; Tryout SKB (3 tiket)</strong>.
                  </>
                )}
              </p>

              {/* Ringkasan Harga Tiket */}
              <div className="mt-4 grid grid-cols-3 gap-2">
                {packages.map((p) => (
                  <Link
                    key={p.id}
                    to="/tiket"
                    className="rounded-xl border border-line bg-canvas/75 px-2.5 py-2.5 text-center transition hover:border-accent/40 hover:bg-elevated/60"
                  >
                    <div className="font-mono text-xs font-bold text-fg tabular-nums sm:text-sm">
                      {p.tickets} Tiket
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold text-accent tabular-nums">
                      {formatRupiah(p.price)}
                    </div>
                  </Link>
                ))}
              </div>

              {/* Perbandingan Lengkap Akun Free vs Paket Tiket (Selaras Halaman Beranda & Beli Tiket) */}
              <div className="mt-5 space-y-3 border-t border-line pt-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-ok" />
                  <h3 className="text-xs font-bold text-fg sm:text-sm">
                    Perbedaan Akun Free &amp; Paket Tiket
                  </h3>
                </div>
                <TicketAccessComparison
                  freeDrillLimit={freeDrillLimit}
                  minPrice={packages[0]?.price || 2000}
                  compact
                  showTariff
                />
              </div>
            </section>

            {/* Pintasan Akun Desktop */}
            <section className="card hidden divide-y divide-line overflow-hidden lg:block">
              <Link
                to="/dukungan"
                className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm transition hover:bg-elevated/60"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-elevated text-muted">
                    <Headphones className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block font-semibold text-fg">Dukungan &amp; Kontak</span>
                    <span className="block text-xs text-faint">
                      Lapor kendala atau request formasi
                    </span>
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left text-sm transition hover:bg-bad/8 disabled:opacity-50"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-bad/25 bg-bad/10 text-bad">
                    {loggingOut ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <LogOut className="h-4 w-4" />
                    )}
                  </span>
                  <span>
                    <span className="block font-semibold text-bad">Keluar dari Akun</span>
                    <span className="block text-xs text-faint">Akhiri sesi di perangkat ini</span>
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-bad/60" />
              </button>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  )
}
