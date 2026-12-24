import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  UserPlus,
  LogIn,
  BookOpen,
  GraduationCap,
  Sparkles,
  Loader2,
  Heart,
  ShieldCheck,
  Brain,
  Shapes,
  Mail,
  Lock,
  User,
  Ticket,
  KeyRound,
  CheckCircle2,
  Eye,
  EyeOff,
  Search,
  X,
  Clock,
  Cloud,
  BarChart3,
  ChevronDown,
  Zap,
  Layers,
  Award,
  Briefcase,
  Check,
  HelpCircle,
  PauseCircle,
  Infinity as InfinityIcon,
  SearchCheck,
  TrendingUp,
  GitCompareArrows,
  Crown,
  Wrench,
  Headphones,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import SimulationNotice from '../components/ui/SimulationNotice.jsx'
import CpnsTimelineCountdown from '../components/ui/CpnsTimelineCountdown.jsx'
import NationalApplicantStats from '../components/ui/NationalApplicantStats.jsx'
import Badge from '../components/ui/Badge.jsx'
import { TicketTariffGrid } from '../components/ui/TicketAccessComparison.jsx'
import { useStore } from '../hooks/useStore.jsx'
import { api } from '../lib/api.js'
import { RUMPUN_LIST } from '../data/formasi-catalog.js'

const FAQ_CATS = [
  { id: 'all', label: 'Semua' },
  { id: 'formasi', label: 'Cek Formasi & Peluang' },
  { id: 'simulasi', label: 'Simulasi & SKB' },
  { id: 'tiket', label: 'Tiket & Premium' },
]

const FAQ_ITEMS = [
  {
    cat: 'formasi',
    tag: 'Cek Formasi',
    q: 'Apakah fitur Cek Formasi bisa digunakan gratis sebelum login?',
    a: 'Ya! Anda bisa langsung membuka menu Cek Formasi tanpa login untuk mencari lebih dari 28.000 formasi berdasarkan kualifikasi pendidikan, jenjang, instansi, provinsi, jabatan, dan jenis formasi, lengkap dengan statistik, simpan favorit, serta perbandingan hingga 4 formasi.',
  },
  {
    cat: 'formasi',
    tag: 'Peluang Premium',
    q: 'Bagaimana cara membuka fitur Cek Pelamar & Peluang Persaingan Instansi?',
    a: 'Fitur Cek Pelamar & Tingkat Persaingan (Ringan, Sedang, Ketat beserta persentase peluang, laju harian, proyeksi penutupan, dan urutan instansi paling sepi pelamar) otomatis aktif setelah akun Anda berstatus Premium — cukup beli paket tiket apa pun 1× mulai Rp 2.000.',
  },
  {
    cat: 'formasi',
    tag: 'Transparansi',
    q: 'Dari mana informasi lowongan dan persentase peluang pada fitur Cek Formasi?',
    a: 'Informasi lowongan dan rekap statistik pendaftar dirangkum serta diperbarui secara berkala mengacu pada publikasi informasi publik resmi seleksi CASN dan rilis statistik terbuka dari kanal resmi BKN sebagai alat bantu strategi. Untuk verifikasi final dan pendaftaran, selalu rujuk portal resmi SSCASN.',
  },
  {
    cat: 'simulasi',
    tag: 'Gratis',
    q: 'Apakah saya bisa mencoba simulasi secara gratis sebelum membeli tiket?',
    a: 'Ya! Begitu mendaftar akun secara gratis, Anda langsung dapat mengerjakan Latihan Cepat SKD #1 hingga #5 (campuran TWK, TIU & TKP) berkali-kali tanpa memotong tiket, lengkap dengan skor dan pembahasan tuntas.',
  },
  {
    cat: 'simulasi',
    tag: 'Analisis',
    q: 'Bagaimana cara kerja status Siap CPNS, Radar Kemampuan & 3 Materi Lemah?',
    a: 'Setiap selesai simulasi, sistem otomatis menghitung jarak aman terhadap Passing Grade BKN, tren perkembangan skor, radar penguasaan per sub-materi, status kesiapan (Siap CPNS / Hampir Siap / Perlu Latihan), serta 3 materi terlemah yang perlu diprioritaskan.',
  },
  {
    cat: 'simulasi',
    tag: 'SKB',
    q: 'Bagaimana komposisi soal SKB untuk berbagai formasi jabatan?',
    a: 'Setiap sesi SKB terdiri dari 100 soal (90 menit) yang menggabungkan bank soal kompetensi khusus jabatan dengan kompetensi umum rumpun sesuai kisi-kisi PermenPAN-RB. Khusus Pranata Komputer tersedia 200 bank soal mandiri dari 10 bidang teknis.',
  },
  {
    cat: 'simulasi',
    tag: 'Cloud Sync',
    q: 'Apa itu fitur Selesaikan Nanti dan Mode Tanpa Waktu?',
    a: 'Jawaban tersimpan otomatis di cloud selama ujian. Anda bisa menekan "Selesaikan Nanti" untuk menjeda ujian dan melanjutkannya kapan saja dari HP maupun laptop tanpa memotong tiket lagi, atau memilih Mode Tanpa Waktu untuk belajar santai.',
  },
  {
    cat: 'tiket',
    tag: 'Premium',
    q: 'Apakah tiket bisa hangus dan apa saja keuntungan Akun Premium?',
    a: 'Saldo tiket bersifat permanen dan tidak pernah hangus. Selain itu, pembelian paket tiket apa pun (mulai Rp 2.000) otomatis mengaktifkan Akun Premium: akses Latihan Cepat #1–#20 tanpa batas (0 tiket) serta membuka penuh Analisis Peluang & Pelamar Instansi di Cek Formasi.',
  },
  {
    cat: 'tiket',
    tag: 'Tarif',
    q: 'Berapa tiket yang dibutuhkan untuk tiap jenis simulasi?',
    a: 'Latihan Cepat (5 soal campuran) menggunakan 0 tiket. Latihan Subtes terpisah (TWK 30 soal, TIU 35 soal, atau TKP 45 soal) membutuhkan 1 tiket. Tryout SKD penuh (110 soal · 100 menit) dan Tryout SKB Multi-Formasi (100 soal · 90 menit) membutuhkan 3 tiket.',
  },
  {
    cat: 'tiket',
    tag: 'Pembayaran',
    q: 'Metode pembayaran apa saja yang didukung dan apakah ada program Referral?',
    a: 'Pembayaran terintegrasi otomatis dengan Midtrans (QRIS, DANA, GoPay, OVO, ShopeePay, dan Virtual Account Bank) sehingga tiket langsung masuk sesaat setelah lunas. Tersedia juga program Kemitraan Referral dengan bagi hasil komisi yang dapat dicairkan ke DANA.',
  },
]

function formatRupiah(n) {
  return `Rp ${Number(n || 0).toLocaleString('id-ID')}`
}

export default function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { meta, activeProfile, loadingProfile, login, register, setDonationOpen } = useStore()

  const authSectionRef = useRef(null)
  const emailInputRef = useRef(null)
  const nameInputRef = useRef(null)

  const persistRefCode = (code) => {
    try {
      const clean = String(code || '').trim().toUpperCase()
      if (!clean) return
      localStorage.setItem('cpns_ref_code_v2', JSON.stringify({ code: clean, savedAt: Date.now() }))
      sessionStorage.setItem('cpns_ref_code', clean)
    } catch {
      // ignore
    }
  }

  const [refCode, setRefCode] = useState(() => {
    const fromUrl = String(searchParams.get('ref') || '').trim().toUpperCase()
    if (fromUrl) {
      persistRefCode(fromUrl)
      return fromUrl
    }
    try {
      const raw = localStorage.getItem('cpns_ref_code_v2')
      if (raw) {
        const parsed = JSON.parse(raw)
        const maxAge = 30 * 24 * 60 * 60 * 1000 // 30 hari
        if (parsed?.code && Date.now() - Number(parsed.savedAt || 0) <= maxAge) {
          return String(parsed.code)
        }
        localStorage.removeItem('cpns_ref_code_v2')
      }
      return sessionStorage.getItem('cpns_ref_code') || ''
    } catch {
      return ''
    }
  })

  const [resetToken, setResetToken] = useState(() => String(searchParams.get('resetToken') || '').trim())
  const [mode, setMode] = useState(() => {
    if (searchParams.get('resetToken')) return 'reset'
    const authParam = searchParams.get('auth')
    if (authParam === 'register' || searchParams.get('ref')) return 'register'
    return 'login'
  }) // login | register | forgot | reset
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Interactive landing UI states
  const [previewTab, setPreviewTab] = useState('cat') // cat | readiness
  const [faqCat, setFaqCat] = useState('all')
  const [formasiQuery, setFormasiQuery] = useState('')
  const [rumpunFilter, setRumpunFilter] = useState('ALL')
  const [visibleCount, setVisibleCount] = useState(9)
  const [selectedTargetFormasi, setSelectedTargetFormasi] = useState(null)

  useEffect(() => {
    const rt = String(searchParams.get('resetToken') || '').trim()
    if (rt) {
      navigate(`/reset-password?token=${encodeURIComponent(rt)}`, { replace: true })
      return
    }
    const authParam = searchParams.get('auth')
    if (authParam === 'login' || authParam === 'register') {
      setMode(authParam)
    }
    const fromUrl = String(searchParams.get('ref') || '').trim().toUpperCase()
    if (fromUrl) {
      setRefCode(fromUrl)
      setMode('register')
      persistRefCode(fromUrl)
    }
  }, [searchParams, navigate])

  useEffect(() => {
    if (!loadingProfile && activeProfile) {
      navigate('/dashboard', { replace: true })
    }
  }, [loadingProfile, activeProfile, navigate])

  const focusAuth = (nextMode = 'register', targetFormasi = null) => {
    setMode(nextMode)
    setError('')
    setNotice('')
    if (targetFormasi) setSelectedTargetFormasi(targetFormasi)
    authSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setTimeout(() => {
      if (nextMode === 'register') nameInputRef.current?.focus({ preventScroll: true })
      else emailInputRef.current?.focus({ preventScroll: true })
    }, 260)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    setSubmitting(true)
    try {
      if (mode === 'forgot') {
        const res = await api.post('/api/auth/forgot-password', { email })
        setNotice(res.message || 'Jika email terdaftar, tautan reset password telah dikirim.')
        return
      }
      if (mode === 'reset') {
        if (password !== confirmPassword) {
          setError('Konfirmasi password baru tidak cocok.')
          return
        }
        const res = await api.post('/api/auth/reset-password', { token: resetToken, newPassword: password })
        setNotice(res.message || 'Password berhasil diperbarui. Silakan masuk.')
        setPassword('')
        setConfirmPassword('')
        setResetToken('')
        setMode('login')
        navigate('/', { replace: true })
        return
      }
      if (mode === 'register') {
        await register(name, email, password, refCode)
        try {
          sessionStorage.removeItem('cpns_ref_code')
          localStorage.removeItem('cpns_ref_code_v2')
        } catch {
          // ignore
        }
      } else {
        await login(email, password)
      }
      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Gagal memproses permintaan.')
    } finally {
      setSubmitting(false)
    }
  }

  const payment = meta?.payment || {}
  const publicAuthEnabled = meta?.publicAuthEnabled === true
  const publicAuthNotice =
    meta?.publicAuthNotice ||
    'Sistem kami masih dalam tahap pengembangan (on going) dan secepatnya akan segera dipublikasikan.'
  const freeDrillLimit = Number(payment.freeDrillLimit || 5)
  const packages = payment.packages?.length
    ? payment.packages
    : [
      { id: 'pack1', name: '1 Tiket Latihan', price: 2000, tickets: 1, badge: 'Satuan' },
      { id: 'pack3', name: '3 Tiket (1× Full SKD/SKB)', price: 5000, tickets: 3, badge: 'Hemat' },
      { id: 'pack9', name: '9 Tiket (3× Full SKD/SKB)', price: 10000, tickets: 9, badge: 'Paling Hemat' },
    ]
  const basePrice = packages[0]?.price || 2000

  const allFormasi = meta?.formasi || []
  const rumpunTabs = useMemo(() => {
    const source = meta?.rumpunList?.length ? meta.rumpunList : RUMPUN_LIST
    const counts = {}
    for (const f of allFormasi) {
      const rid = f.rumpunId || 'rumpun-it'
      counts[rid] = (counts[rid] || 0) + 1
    }
    return source.map((r) => ({
      ...r,
      formasiCount: counts[r.id] || 0,
    }))
  }, [meta?.rumpunList, allFormasi])

  const filteredFormasi = useMemo(() => {
    const q = formasiQuery.trim().toLowerCase()
    return allFormasi.filter((f) => {
      if (rumpunFilter !== 'ALL' && (f.rumpunId || 'rumpun-it') !== rumpunFilter) return false
      if (!q) return true
      return (
        String(f.nama || '').toLowerCase().includes(q) ||
        String(f.jenjang || '').toLowerCase().includes(q) ||
        String(f.rumpun || '').toLowerCase().includes(q) ||
        String(f.deskripsi || '').toLowerCase().includes(q)
      )
    })
  }, [allFormasi, rumpunFilter, formasiQuery])

  useEffect(() => {
    setVisibleCount(9)
  }, [rumpunFilter, formasiQuery])

  const shownFormasi = filteredFormasi.slice(0, visibleCount)
  const remainingFormasi = Math.max(0, filteredFormasi.length - shownFormasi.length)

  return (
    <AppShell onPublicAuth={focusAuth}>
      <div className="animate-fade-in space-y-14 overflow-x-clip pb-8 sm:space-y-20">
        {/* ==================== 1. ABOVE-THE-FOLD SPLIT HERO + AUTH ==================== */}
        <section id="top" className="grid items-start gap-8 pt-2 lg:grid-cols-12 lg:items-center lg:gap-10">
          {/* Kiri (7 Kolom): Headline Editorial, Value Prop, Metrik & CTA */}
          <div className="min-w-0 space-y-6 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-3.5 py-1 text-xs font-semibold text-fg">
                <span className="h-2 w-2 rounded-full bg-ok" />
                Standar CAT BKN · KepmenPANRB 674/2026
              </span>
              {payment.enabled && (
                <Badge tone="ok">
                  <Zap className="h-3 w-3" />
                  Gratis {freeDrillLimit} Paket Latihan SKD
                </Badge>
              )}
            </div>

            <div className="space-y-4">
              <h1 className="font-editorial text-4xl font-semibold tracking-tight text-fg leading-[1.08] sm:text-5xl lg:text-[3.5rem]">
                Taklukkan{' '}
                <span className="italic text-accent">SKD &amp; SKB CPNS</span>{' '}
                dengan Simulasi CAT yang Realistis.
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-muted sm:text-base">
                Latihan lengkap <strong className="font-semibold text-fg">SKD 110 Soal</strong> &amp;{' '}
                <strong className="font-semibold text-fg">SKB Multi-Formasi</strong>, dilengkapi direktori{' '}
                <strong className="font-semibold text-fg">Cek Formasi</strong> serta evaluasi otomatis status{' '}
                <strong className="font-semibold text-accent">Siap CPNS</strong>.
              </p>
            </div>

            {/* Dual CTA */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              {publicAuthEnabled ? (
                <button
                  type="button"
                  onClick={() => focusAuth('register')}
                  className="btn-primary w-full px-6 py-3 text-sm sm:w-auto"
                >
                  <span>Coba Gratis Sekarang</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => focusAuth('login')}
                  className="btn-primary w-full px-6 py-3 text-sm sm:w-auto"
                >
                  <Wrench className="h-4 w-4" />
                  <span>Status Pengembangan (On Going)</span>
                </button>
              )}
              <a href="#formasi-showcase" className="btn-ghost w-full px-5 py-3 text-sm sm:w-auto">
                <Briefcase className="h-4 w-4 text-accent" />
                <span>Jelajahi Formasi SKB</span>
              </a>
            </div>

            {/* Strip Metrik Editorial */}
            <div className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-surface p-3.5 sm:p-5">
              <div className="min-w-0 pr-2.5 sm:pr-5">
                <div className="font-mono text-xl font-bold tracking-tight text-fg tabular-nums sm:text-2xl">
                  {(meta.totalQuestions || 6260).toLocaleString('id-ID')}+
                </div>
                <div className="mt-1 text-[11px] leading-snug font-medium text-muted sm:text-xs">
                  Soal HOTS &amp; Bergambar
                </div>
              </div>
              <div className="min-w-0 px-2.5 sm:px-5">
                <div className="font-mono text-xl font-bold tracking-tight text-accent tabular-nums sm:text-2xl">
                  {allFormasi.length || 100}
                </div>
                <div className="mt-1 text-[11px] leading-snug font-medium text-muted sm:text-xs">
                  Formasi · 10 Rumpun
                </div>
              </div>
              <div className="min-w-0 pl-2.5 sm:pl-5">
                <div className="font-mono text-xl font-bold tracking-tight text-fg tabular-nums sm:text-2xl">
                  {meta.totalAttempts > 0 ? `${meta.totalAttempts.toLocaleString('id-ID')}+` : '100%'}
                </div>
                <div className="mt-1 text-[11px] leading-snug font-medium text-muted sm:text-xs">
                  {meta.totalAttempts > 0 ? 'Simulasi Selesai' : 'Penilaian Otomatis'}
                </div>
              </div>
            </div>

            {/* Trust Micro-Badges */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />
                Analisis Siap CPNS otomatis
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-cyan" />
                Cek Formasi &amp; Rasio Instansi
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-warn" />
                Tiket mulai {formatRupiah(basePrice)} (tidak hangus)
              </span>
            </div>
          </div>

          {/* Kanan (5 Kolom): Kartu Auth Langsung + Pintasan Cek Formasi */}
          <div id="auth-panel" ref={authSectionRef} className="min-w-0 space-y-3.5 lg:col-span-5">
            {publicAuthEnabled ? (
              <section className="card relative overflow-hidden border-line-strong p-5 sm:p-6">
                <div className="absolute inset-x-0 top-0 h-[3px] bg-accent" />

                <div className="mb-4">
                  <h2 className="text-lg font-extrabold tracking-tight text-fg">
                    {mode === 'register'
                      ? 'Buat Akun Peserta Gratis'
                      : mode === 'forgot'
                        ? 'Lupa Password Akun'
                        : mode === 'reset'
                          ? 'Atur Password Baru'
                          : 'Masuk ke Ruang Simulasi'}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {mode === 'register'
                      ? `Langsung dapat akses gratis Latihan SKD #1–#${freeDrillLimit}`
                      : 'Riwayat nilai, grafik progres & tiket tersimpan otomatis di akun Anda'}
                  </p>
                </div>

                {/* Tab Switcher Masuk / Daftar */}
                <div className="flex rounded-xl border border-line bg-elevated p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login')
                      setError('')
                      setNotice('')
                    }}
                    className={clsx(
                      'flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 font-semibold transition',
                      mode === 'login' || mode === 'forgot' || mode === 'reset'
                        ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                        : 'text-muted hover:text-fg'
                    )}
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Masuk Akun
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register')
                      setError('')
                      setNotice('')
                    }}
                    className={clsx(
                      'flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 font-semibold transition',
                      mode === 'register'
                        ? 'bg-accent text-on-accent font-bold shadow-xs'
                        : 'text-muted hover:text-fg'
                    )}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Daftar Gratis
                  </button>
                </div>

                {selectedTargetFormasi && (
                  <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl border badge-tone-cyan px-3 py-2 text-xs">
                    <span className="min-w-0 truncate">
                      Target SKB: <strong className="text-fg">{selectedTargetFormasi}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedTargetFormasi(null)}
                      aria-label="Tutup target formasi"
                      className="shrink-0 cursor-pointer rounded p-0.5 hover:bg-surface/60"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
                  {mode === 'register' && refCode && (
                    <div className="flex items-center justify-between rounded-xl border badge-tone-ok px-3.5 py-2 text-xs">
                      <span>
                        Kode referral mitra: <strong className="font-mono text-fg">{refCode}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRefCode('')
                          try {
                            sessionStorage.removeItem('cpns_ref_code')
                            localStorage.removeItem('cpns_ref_code_v2')
                          } catch {
                            // ignore
                          }
                        }}
                        className="cursor-pointer text-[11px] text-muted underline hover:text-fg"
                      >
                        Hapus
                      </button>
                    </div>
                  )}

                  {mode === 'register' && (
                    <div>
                      <label htmlFor="auth-name" className="label block">
                        Nama Lengkap
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          ref={nameInputRef}
                          id="auth-name"
                          name="name"
                          type="text"
                          required
                          minLength={2}
                          maxLength={60}
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Contoh: Budi Santoso"
                          autoComplete="name"
                          enterKeyHint="next"
                          className="input pl-10"
                        />
                        <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
                      </div>
                    </div>
                  )}

                  {mode === 'forgot' && (
                    <div className="rounded-xl border badge-tone-cyan px-3.5 py-2.5 text-xs leading-relaxed">
                      Masukkan email akun Anda. Tautan reset password (berlaku <strong>15 menit</strong>) akan dikirim ke kotak masuk Anda.
                    </div>
                  )}

                  {mode === 'reset' && (
                    <div className="rounded-xl border badge-tone-accent px-3.5 py-2.5 text-xs leading-relaxed">
                      Buat password baru untuk akun Anda. Sesi login lama di perangkat lain akan otomatis dicabut demi keamanan.
                    </div>
                  )}

                  {mode !== 'reset' && (
                    <div>
                      <label htmlFor="auth-email" className="label block">
                        Email
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          ref={emailInputRef}
                          id="auth-email"
                          name="email"
                          type="email"
                          required
                          spellCheck={false}
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nama@email.com"
                          autoComplete="username"
                          enterKeyHint={mode === 'forgot' ? 'done' : 'next'}
                          className="input pl-10"
                        />
                        <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
                      </div>
                    </div>
                  )}

                  {mode !== 'forgot' && (
                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="auth-password" className="label block">
                          {mode === 'reset' ? 'Password Baru' : 'Password'}
                        </label>
                        {mode === 'login' && (
                          <button
                            type="button"
                            onClick={() => {
                              setMode('forgot')
                              setError('')
                              setNotice('')
                            }}
                            className="cursor-pointer text-xs font-semibold text-accent hover:underline"
                          >
                            Lupa password?
                          </button>
                        )}
                      </div>
                      <div className="relative mt-1.5">
                        <input
                          id="auth-password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          maxLength={128}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={mode === 'login' ? 'Masukkan password Anda' : 'Minimal 6 karakter'}
                          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                          enterKeyHint={mode === 'reset' ? 'next' : 'done'}
                          className="input pr-11 pl-10"
                        />
                        <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                          className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-md p-1 text-faint transition hover:text-fg"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  {mode === 'reset' && (
                    <div>
                      <label htmlFor="auth-confirm-password" className="label block">
                        Konfirmasi Password Baru
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="auth-confirm-password"
                          name="confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          maxLength={128}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Ulangi password baru"
                          autoComplete="new-password"
                          enterKeyHint="done"
                          className="input pl-10"
                        />
                        <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
                      </div>
                    </div>
                  )}

                  {notice && (
                    <p className="flex items-start gap-2 rounded-xl border badge-tone-ok px-3.5 py-2.5 text-xs font-medium">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{notice}</span>
                    </p>
                  )}

                  {error && (
                    <p role="alert" className="rounded-xl border badge-tone-bad px-3.5 py-2.5 text-xs font-medium">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className={mode === 'register' || mode === 'reset' ? 'btn-primary w-full py-3' : 'btn-emerald w-full py-3'}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Memproses...</span>
                      </>
                    ) : (
                      <>
                        <span>
                          {mode === 'register'
                            ? 'Daftar Gratis & Masuk Dashboard'
                            : mode === 'forgot'
                              ? 'Kirim Tautan Reset Password'
                              : mode === 'reset'
                                ? 'Simpan Password Baru'
                                : 'Masuk ke Dashboard'}
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>

                  {(mode === 'forgot' || mode === 'reset') && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login')
                        setError('')
                        setNotice('')
                      }}
                      className="btn-quiet w-full py-2 text-xs"
                    >
                      Kembali ke halaman Masuk
                    </button>
                  )}
                </form>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5 text-[11px] text-faint">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-ok" />
                    Riwayat &amp; tiket tersimpan aman
                  </span>
                  <span>Daftar Cepat &amp; Gratis</span>
                </div>
              </section>
            ) : (
              <section className="card relative overflow-hidden border-line-strong p-5 sm:p-6">
                <div className="absolute inset-x-0 top-0 h-[3px] bg-warn" />

                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full border badge-tone-warn px-3 py-1 text-[11px] font-bold">
                    <span className="h-2 w-2 rounded-full bg-warn animate-pulse" />
                    Sedang On Going · Segera Publish
                  </span>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-elevated text-warn">
                    <Wrench className="h-4 w-4" />
                  </span>
                </div>

                <div className="mt-4 space-y-2">
                  <h2 className="text-lg font-extrabold tracking-tight text-fg sm:text-xl">
                    Sistem Masih Dalam Tahap Pengembangan
                  </h2>
                  <p className="text-xs leading-relaxed text-muted sm:text-sm">
                    {publicAuthNotice}
                  </p>
                </div>

                <div className="mt-4 rounded-xl border border-line bg-canvas p-3.5 text-xs leading-relaxed text-muted">
                  <div className="flex items-center gap-2 font-bold text-fg">
                    <Lock className="h-3.5 w-3.5 text-warn" />
                    <span>Login &amp; Pendaftaran Akun Dinonaktifkan Sementara</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                    Tim kami sedang menyempurnakan kualitas bank soal, fitur simulasi CAT, serta keamanan sistem agar siap digunakan dengan optimal saat resmi dirilis.
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-elevated/60 px-3 py-2.5 font-semibold text-faint opacity-75 select-none">
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Masuk (Nonaktif)</span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-elevated/60 px-3 py-2.5 font-semibold text-faint opacity-75 select-none">
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Daftar (Nonaktif)</span>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <Link to="/dukungan" className="btn-ghost flex-1 py-2.5 text-xs">
                    <Headphones className="h-3.5 w-3.5 text-accent" />
                    <span>Hubungi Kami</span>
                  </Link>
                  <a href="#fitur" className="btn-quiet flex-1 py-2.5 text-xs">
                    <span>Lihat Pratinjau Fitur</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5 text-[11px] text-faint">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-ok" />
                    Terima kasih atas kesabaran Anda
                  </span>
                  <span>Segera Hadir</span>
                </div>
              </section>
            )}

            {/* Kartu Pintasan Cek Formasi */}
            <Link
              to="/cek-formasi"
              className="card-interactive group flex min-w-0 items-center justify-between gap-3 p-4"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border badge-tone-cyan">
                  <SearchCheck className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-extrabold text-fg sm:text-sm">Cek Formasi CPNS</span>
                    <Badge tone="ok">Gratis</Badge>
                    <Badge tone="warn">Peluang Premium</Badge>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted sm:truncate">
                    Telusuri lowongan per jurusan &amp; pantau persentase peluang instansi
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-accent transition group-hover:translate-x-0.5" />
            </Link>
          </div>
        </section>

        {/* ==================== 1.5 TIMELINE & HITUNG MUNDUR CPNS 2026–2027 ==================== */}
        <div className="space-y-4">
          <NationalApplicantStats />
          <CpnsTimelineCountdown />
        </div>

        {/* ==================== 2. SPOTLIGHT CEK FORMASI & SIMULASI CAT ==================== */}
        <section id="fitur" className="space-y-16 border-t border-line pt-12 sm:pt-16">
          {/* Blok 1: Visual Split Spotlight — Cek Formasi & Rasio Persaingan */}
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="min-w-0 space-y-4 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="label text-accent">Direktori Lowongan</span>
                <Badge tone="ok">Cari Gratis</Badge>
                <Badge tone="warn">
                  <Crown className="h-3 w-3" />
                  Peluang Premium
                </Badge>
              </div>

              <h2 className="font-editorial text-3xl font-semibold tracking-tight text-fg leading-tight sm:text-4xl">
                Pilih Formasi Pakai Data,{' '}
                <span className="italic text-accent">Bukan Tebak-Tebakan.</span>
              </h2>

              <p className="text-sm leading-relaxed text-muted">
                Cari lowongan sesuai kualifikasi pendidikan Anda dan pantau tingkat persaingan serta persentase peluang per instansi sebelum mendaftar.
              </p>

              <ul className="space-y-2.5 text-sm text-muted">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />
                  <span>Filter cepat jurusan, instansi &amp; provinsi <strong className="text-fg">(Gratis)</strong></span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-warn" />
                  <span>Pantau <strong className="text-fg">tingkat persaingan (Ringan/Sedang/Ketat + %)</strong> &amp; tren harian <strong className="text-fg">(Premium)</strong></span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-cyan" />
                  <span>Bandingkan hingga <strong className="text-fg">4 formasi</strong> berdampingan</span>
                </li>
              </ul>

              <div className="pt-1">
                <Link to="/cek-formasi" className="btn-primary px-5 py-2.5 text-sm">
                  <SearchCheck className="h-4 w-4" />
                  Buka Cek Formasi
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <p className="text-[11px] leading-relaxed text-faint">
                Dirangkum berkala dari publikasi resmi CASN &amp; rilis statistik terbuka BKN sebagai referensi strategi. Verifikasi final tetap di portal SSCASN.
              </p>
            </div>

            {/* Kanan (7 Cols): Pratinjau Visual UI Cek Formasi */}
            <div className="card min-w-0 p-4 sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3.5">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <SearchCheck className="h-4 w-4 shrink-0 text-accent" />
                  <span className="font-bold text-fg">Pratinjau Direktori Formasi</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="rounded-lg border badge-tone-cyan px-2.5 py-1 font-semibold whitespace-nowrap">
                    S-1 Akuntansi
                  </span>
                  <span className="rounded-lg border border-line bg-elevated px-2.5 py-1 font-medium text-muted whitespace-nowrap">
                    Semua Provinsi
                  </span>
                </div>
              </div>

              <div className="mt-3.5 space-y-2.5">
                <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-canvas/90 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm leading-snug font-bold text-fg">
                      Analis Kebijakan · Ahli Pertama
                    </div>
                    <div className="mt-0.5 text-xs text-muted">
                      Kementerian Pendidikan Dasar dan Menengah
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-line/60 pt-2.5 sm:flex-col sm:items-end sm:gap-1 sm:border-t-0 sm:pt-0">
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border badge-tone-ok px-2.5 py-1 font-mono text-xs font-bold whitespace-nowrap tabular-nums">
                      <TrendingUp className="h-3 w-3 shrink-0" />
                      Ringan · 42%
                    </span>
                    <span className="text-[11px] font-medium text-muted whitespace-nowrap tabular-nums">
                      Rp 6,8 – 8,4 jt
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-canvas/90 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm leading-snug font-bold text-fg">
                      Statistisi Ahli Pertama
                    </div>
                    <div className="mt-0.5 text-xs text-muted">
                      Badan Pusat Statistik
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-line/60 pt-2.5 sm:flex-col sm:items-end sm:gap-1 sm:border-t-0 sm:pt-0">
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border badge-tone-cyan px-2.5 py-1 font-mono text-xs font-bold whitespace-nowrap tabular-nums">
                      <TrendingUp className="h-3 w-3 shrink-0" />
                      Sedang · 15%
                    </span>
                    <span className="text-[11px] font-medium text-muted whitespace-nowrap tabular-nums">
                      Rp 6,2 – 7,9 jt
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-canvas/90 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm leading-snug font-bold text-fg">
                      Penelaah Teknis Kebijakan
                    </div>
                    <div className="mt-0.5 text-xs text-muted">
                      Kementerian Hukum
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-line/60 pt-2.5 sm:flex-col sm:items-end sm:gap-1 sm:border-t-0 sm:pt-0">
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border badge-tone-warn px-2.5 py-1 text-[11px] font-bold whitespace-nowrap">
                      <Lock className="h-3 w-3 shrink-0" />
                      Khusus Premium
                    </span>
                    <span className="text-[11px] font-medium text-muted whitespace-nowrap tabular-nums">
                      1.420 kursi
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-faint sm:text-xs">
                <span className="truncate">28.600+ formasi · 23 instansi aktif</span>
                <span className="shrink-0 font-medium text-muted whitespace-nowrap">Update berkala</span>
              </div>
            </div>
          </div>

          {/* Blok 2: Layar CAT & Status Siap CPNS */}
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <span className="label text-accent">Simulasi CAT &amp; Evaluasi Otomatis</span>
                <h2 className="font-editorial mt-1 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                  Layar Ujian Asli &amp; Status{' '}
                  <span className="italic text-accent">Siap CPNS.</span>
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge tone="ok">Siap CPNS</Badge>
                <Badge tone="warn">Hampir Siap</Badge>
                <Badge tone="bad">Fokus 3 Materi Lemah</Badge>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Kiri (6 Cols): Interactive Visual Mockup */}
              <div className="card flex min-w-0 flex-col justify-between p-4 sm:p-6 lg:col-span-6">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3.5">
                    <span className="font-mono text-xs font-semibold text-muted">
                      PRATINJAU RUANG UJIAN
                    </span>
                    <div className="flex rounded-lg border border-line bg-elevated p-0.5 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setPreviewTab('cat')}
                        className={clsx(
                          'cursor-pointer rounded-md px-3 py-1 transition',
                          previewTab === 'cat' ? 'bg-surface text-fg shadow-xs ring-1 ring-line' : 'text-muted hover:text-fg'
                        )}
                      >
                        Layar CAT
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('readiness')}
                        className={clsx(
                          'cursor-pointer rounded-md px-3 py-1 transition',
                          previewTab === 'readiness' ? 'bg-accent text-on-accent font-bold shadow-xs' : 'text-muted hover:text-fg'
                        )}
                      >
                        Status Siap CPNS
                      </button>
                    </div>
                  </div>

                  {previewTab === 'cat' ? (
                    <div className="mt-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="rounded border border-line-strong bg-elevated px-1.5 py-0.5 font-mono text-[10px] font-bold text-fg">
                            CAT
                          </span>
                          <span className="text-xs font-bold text-fg">SKD Full #1 · 110 Soal</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-lg border badge-tone-warn px-2 py-0.5 text-[11px] font-semibold">
                            <PauseCircle className="h-3 w-3" /> Selesaikan Nanti
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg border border-line-strong bg-surface px-2 py-0.5 font-mono text-xs font-bold text-fg tabular-nums">
                            <Clock className="h-3 w-3 text-accent" /> 01:38:42
                          </span>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-12">
                        <div className="min-w-0 space-y-2.5 rounded-xl border border-line bg-canvas p-3.5 sm:col-span-8">
                          <div className="flex items-center gap-1.5">
                            <Badge tone="cyan" className="text-[10px]">TIU</Badge>
                            <Badge tone="neutral" className="text-[10px]">Silogisme · Soal 42/110</Badge>
                          </div>
                          <p className="text-xs leading-relaxed text-fg">
                            Semua ASN wajib menjaga netralitas. Sebagian peserta pelatihan hari ini adalah ASN. Kesimpulan yang paling tepat adalah…
                          </p>
                          <div className="space-y-1.5 pt-1 text-[11px]">
                            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-muted">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-elevated font-bold text-fg">A</span>
                              <span>Semua peserta pelatihan bukan ASN.</span>
                            </div>
                            <div className="flex items-center gap-2 rounded-lg border border-accent bg-accent-soft px-2.5 py-1.5 font-semibold text-fg">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-accent font-bold text-on-accent">
                                <Check className="h-3 w-3" />
                              </span>
                              <span>Sebagian peserta pelatihan wajib menjaga netralitas.</span>
                            </div>
                            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-muted">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-elevated font-bold text-fg">C</span>
                              <span>Semua yang menjaga netralitas adalah peserta.</span>
                            </div>
                          </div>
                        </div>

                        <div className="min-w-0 rounded-xl border border-line bg-canvas p-3 sm:col-span-4">
                          <div className="flex items-center justify-between text-[10px] font-semibold text-muted">
                            <span>Navigasi</span>
                            <span className="font-mono font-bold text-accent tabular-nums">41/110</span>
                          </div>
                          <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center font-mono text-[10px] font-bold">
                            {[35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46].map((n) => (
                              <span
                                key={n}
                                className={clsx(
                                  'flex h-7 items-center justify-center rounded-md border',
                                  n === 42
                                    ? 'border-fg bg-fg text-canvas'
                                    : n === 39
                                      ? 'badge-tone-warn'
                                      : n < 42
                                        ? 'badge-tone-ok'
                                        : 'border-line bg-surface text-faint'
                                )}
                              >
                                {n}
                              </span>
                            ))}
                          </div>
                          <div className="mt-3 space-y-1 text-[10px] text-muted">
                            <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-ok" /> Dijawab</div>
                            <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-warn" /> Ragu-ragu</div>
                            <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm border border-line-strong bg-surface" /> Belum</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border badge-tone-ok p-4">
                        <div>
                          <span className="text-[10px] font-bold tracking-wider uppercase">Status Kesiapan Otomatis</span>
                          <div className="mt-0.5 text-lg font-extrabold text-fg">Siap CPNS · Total 441 / 550</div>
                          <p className="text-xs text-muted">Seluruh sub-tes ≥ 10% di atas Passing Grade BKN</p>
                        </div>
                        <div className="rounded-xl border border-line bg-surface px-3.5 py-2 text-center">
                          <div className="text-[10px] font-semibold text-faint uppercase">Status PG</div>
                          <div className="font-mono text-base font-extrabold text-ok">LULUS ✓</div>
                        </div>
                      </div>

                      <div className="space-y-3 rounded-xl border border-line bg-canvas p-4">
                        {[
                          { label: 'TWK (PG 65)', val: 115, max: 150, pct: 77, bar: 'bg-warn', diff: '+50' },
                          { label: 'TIU (PG 80)', val: 130, max: 175, pct: 74, bar: 'bg-cyan', diff: '+50' },
                          { label: 'TKP (PG 166)', val: 196, max: 225, pct: 87, bar: 'bg-violet', diff: '+30' },
                        ].map((row) => (
                          <div key={row.label} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-fg">{row.label}</span>
                              <span className="font-mono font-bold text-fg tabular-nums">
                                {row.val}/{row.max} <span className="text-[11px] text-ok">({row.diff})</span>
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
                              <div className={clsx('h-full rounded-full', row.bar)} style={{ width: `${row.pct}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-xl border border-line bg-canvas p-3">
                          <div className="text-[10px] font-semibold text-faint uppercase">Tren 3 Tes Terakhir</div>
                          <div className="mt-0.5 font-bold text-ok">Meningkat (+18 poin/tes)</div>
                        </div>
                        <div className="rounded-xl border border-line bg-canvas p-3">
                          <div className="text-[10px] font-semibold text-faint uppercase">Prioritas Latihan</div>
                          <div className="mt-0.5 font-bold text-warn">Serial Gambar &amp; Analitis</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
                  <span>Pintasan keyboard: A–E, ←/→, R (Ragu)</span>
                  <button
                    type="button"
                    onClick={() => focusAuth('register')}
                    className="cursor-pointer font-semibold text-accent hover:underline"
                  >
                    {publicAuthEnabled ? 'Coba langsung →' : 'Segera hadir →'}
                  </button>
                </div>
              </div>

              {/* Kanan (6 Cols): 4 Feature Editorial Cards */}
              <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:col-span-6">
                {[
                  {
                    icon: Brain,
                    tone: 'badge-tone-warn',
                    pill: '110 Soal',
                    title: 'Pola HOTS & FR Terbaru',
                    desc: 'Sesuai KepmenPANRB 674/2026 lengkap pembahasan tuntas tiap nomor.',
                    foot: 'TWK 30 · TIU 35 · TKP 45',
                  },
                  {
                    icon: Shapes,
                    tone: 'badge-tone-cyan',
                    pill: '80+ Visual SVG',
                    title: 'Figural Matriks, Tabel & Acak',
                    desc: 'Matriks 3×3, tabel data, dan graf tajam di HP & laptop; urutan soal dan opsi selalu diacak.',
                    foot: 'Anti hafal pola · Acak A–E otomatis',
                  },
                  {
                    icon: PauseCircle,
                    tone: 'badge-tone-ok',
                    pill: 'Fleksibel',
                    title: 'Selesaikan Nanti',
                    desc: 'Pilih timer standar CAT atau mode santai; jeda kapan saja dan lanjut di perangkat lain.',
                    foot: 'Dengan Waktu · Tanpa Waktu',
                  },
                  {
                    icon: BarChart3,
                    tone: 'badge-tone-violet',
                    pill: 'Auto Radar',
                    title: 'Radar & 3 Materi Lemah',
                    desc: 'Otomatis petakan tren skor, jarak ke Passing Grade, dan 3 materi prioritas.',
                    foot: 'Evaluasi otomatis: Siap CPNS / Belum',
                  },
                ].map((feat) => {
                  const Icon = feat.icon
                  return (
                    <div key={feat.title} className="card flex flex-col justify-between gap-4 p-5 sm:p-6">
                      <div className="flex items-center justify-between gap-2">
                        <span className={clsx('flex h-10 w-10 items-center justify-center rounded-xl border', feat.tone)}>
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className={clsx('rounded-lg border px-2.5 py-1 text-[11px] font-bold tabular-nums', feat.tone)}>
                          {feat.pill}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-base font-extrabold text-fg">{feat.title}</h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-muted">{feat.desc}</p>
                      </div>
                      <div className="border-t border-line pt-3 text-xs font-semibold text-muted">
                        {feat.foot}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 3. KATALOG INTERAKTIF 100 FORMASI SKB ==================== */}
        <section id="formasi-showcase" className="section-deferred card relative overflow-hidden p-5 sm:p-8">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-accent" />

          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="label text-accent">Katalog SKB Multi-Formasi</span>
                <Badge tone="ok">{allFormasi.length || 100} Formasi Aktif</Badge>
                <Badge tone="cyan">{rumpunTabs.length} Rumpun Jabatan</Badge>
              </div>
              <h2 className="font-editorial text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                Temukan Formasi SKB Impian Anda
              </h2>
              <p className="max-w-2xl text-sm leading-relaxed text-muted">
                Seluruh paket SKB disusun <strong className="text-fg">100 soal · 90 menit</strong> memadukan kompetensi teknis jabatan dan kompetensi umum rumpun sesuai kisi-kisi PermenPAN-RB.
              </p>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
              <input
                type="search"
                value={formasiQuery}
                onChange={(e) => setFormasiQuery(e.target.value)}
                placeholder="Cari formasi: Dokter, Guru, Auditor..."
                aria-label="Cari formasi SKB"
                className="input min-h-[42px] py-2 pr-9 pl-10 text-xs sm:text-sm"
              />
              {formasiQuery && (
                <button
                  type="button"
                  onClick={() => setFormasiQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-faint hover:text-fg"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 10 Rumpun Filter Tabs */}
          <div className="mt-5 flex flex-wrap gap-1.5 border-y border-line py-3.5">
            <button
              type="button"
              onClick={() => setRumpunFilter('ALL')}
              className={clsx(
                'cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition',
                rumpunFilter === 'ALL'
                  ? 'bg-fg text-canvas font-bold'
                  : 'border border-line bg-canvas text-muted hover:border-line-strong hover:text-fg'
              )}
            >
              Semua Rumpun ({allFormasi.length})
            </button>
            {rumpunTabs.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRumpunFilter(r.id)}
                className={clsx(
                  'cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition',
                  rumpunFilter === r.id
                    ? 'bg-accent text-on-accent font-bold'
                    : 'border border-line bg-canvas text-muted hover:border-line-strong hover:text-fg'
                )}
              >
                {r.singkat || r.nama}
                {r.formasiCount > 0 && (
                  <span className={clsx('ml-1.5 tabular-nums', rumpunFilter === r.id ? 'text-on-accent/75' : 'text-faint')}>
                    ({r.formasiCount})
                  </span>
                )}
              </button>
            ))}
          </div>

          {shownFormasi.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-line-strong bg-canvas py-10 text-center">
              <p className="text-sm font-semibold text-fg">Formasi &ldquo;{formasiQuery}&rdquo; tidak ditemukan.</p>
              <p className="mt-1 text-xs text-muted">Coba kata kunci lain atau pilih tab &ldquo;Semua Rumpun&rdquo;.</p>
              <button
                type="button"
                onClick={() => {
                  setFormasiQuery('')
                  setRumpunFilter('ALL')
                }}
                className="btn-ghost mt-3 min-h-[36px] px-3.5 py-1.5 text-xs"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <>
              <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {shownFormasi.map((f) => {
                  const isComingSoon = Boolean(f.status && f.status !== 'active')
                  return (
                    <article
                      key={f.id}
                      className={clsx(
                        'group flex flex-col justify-between rounded-2xl border bg-canvas p-4 transition duration-150 hover:bg-surface',
                        isComingSoon ? 'border-line hover:border-warn/45' : 'border-line hover:border-accent/50'
                      )}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="inline-flex items-center gap-1 rounded-md border badge-tone-accent px-2 py-0.5 text-[10px] font-semibold">
                            <Layers className="h-3 w-3 shrink-0" />
                            <span className="max-w-[170px] truncate">{f.rumpun || 'Umum'}</span>
                          </span>
                          {isComingSoon ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border badge-tone-warn px-1.5 py-0.5 text-[10px] font-bold">
                              <Lock className="h-2.5 w-2.5" />
                              Coming Soon
                            </span>
                          ) : (
                            <span className="shrink-0 font-mono text-[10px] font-semibold text-faint tabular-nums">
                              {f.questionCount || 100}+ soal
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2.5 text-sm font-bold text-fg transition group-hover:text-accent">
                          {f.nama}
                        </h3>
                        <p className="mt-0.5 text-[11px] font-medium text-cyan">{f.jenjang}</p>
                        {f.deskripsi && (
                          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">{f.deskripsi}</p>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                        <span className={clsx('text-[11px] tabular-nums', isComingSoon ? 'text-warn' : 'text-faint')}>
                          {isComingSoon
                            ? 'Bank soal sedang disusun'
                            : `${f.totalSoal || 100} soal · ${f.durasiMenit || 90} mnt`}
                        </span>
                        {isComingSoon ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-warn">
                            <Lock className="h-3 w-3" />
                            Segera Hadir
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => focusAuth('register', f.nama)}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-accent transition group-hover:translate-x-0.5"
                          >
                            {publicAuthEnabled ? 'Latihan' : 'Segera Hadir'}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-muted">
                <span className="tabular-nums">
                  Menampilkan <strong className="text-fg">{shownFormasi.length}</strong> dari{' '}
                  <strong className="text-fg">{filteredFormasi.length}</strong> formasi
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {remainingFormasi > 0 && (
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + 12)}
                      className="btn-ghost min-h-[38px] px-4 py-1.5 text-xs"
                    >
                      Tampilkan {Math.min(12, remainingFormasi)} Formasi Lagi
                    </button>
                  )}
                  {visibleCount > 9 && (
                    <button
                      type="button"
                      onClick={() => setVisibleCount(9)}
                      className="btn-quiet min-h-[38px] px-3 py-1.5 text-xs"
                    >
                      Ringkas
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </section>

        {/* ==================== 4. HARGA TIKET TRANSPARAN ==================== */}
        {payment.enabled && (
          <section id="harga" className="section-deferred space-y-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="label text-warn">Sistem Tiket Permanen · Tanpa Langganan Hangus</span>
              <h2 className="font-editorial mt-2 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                Investasi Mulai {formatRupiah(basePrice)} untuk Persiapan Maksimal
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Mulai gratis hari ini. Saat siap try out penuh, beli tiket sekali — simpan permanen di akun Anda tanpa batas waktu kedaluwarsa.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {/* Kartu Free */}
              <div className="card flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-bold text-fg">Akun Free</span>
                    <Badge tone="neutral" className="shrink-0 whitespace-nowrap">Gratis</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <span className="font-mono text-2xl font-extrabold whitespace-nowrap text-fg sm:text-[26px]">Rp 0</span>
                    <span className="text-xs whitespace-nowrap text-faint">/ selamanya</span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted">Cocok untuk uji coba layar CAT &amp; kalibrasi awal.</p>

                  <ul className="mt-5 space-y-2.5 text-xs text-muted">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                      <span>Gratis <strong className="text-fg">Latihan Cepat #1–#{freeDrillLimit}</strong> (0 tiket, unlimited)</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                      <span>Mode Dengan Waktu &amp; Tanpa Waktu</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                      <span><strong className="text-fg">Analisis Siap CAT</strong> (status kesiapan &amp; grafik progres)</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                      <span><strong className="text-fg">Penjelasan lengkap</strong> &amp; kunci jawaban di setiap soalnya</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
                      <span>Akses pencarian &amp; statistik <strong className="text-fg">Cek Formasi</strong></span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => focusAuth('register')}
                  className="btn-ghost mt-6 w-full text-xs"
                >
                  {publicAuthEnabled ? 'Daftar Gratis Sekarang' : 'Segera Hadir (On Going)'}
                </button>
              </div>

              {/* Kartu Paket Tiket Dinamis (Anchor Dark Editorial untuk paket terbaik!) */}
              {packages.map((pkg, idx) => {
                const isBest = idx === packages.length - 1
                const perTicket = Math.round(Number(pkg.price || 0) / Math.max(1, Number(pkg.tickets || 1)))
                return (
                  <div
                    key={pkg.id}
                    className={clsx(
                      'relative flex flex-col justify-between overflow-hidden rounded-2xl border p-6',
                      isBest
                        ? 'border-[#255c46] bg-[#10251c] text-white shadow-lg shadow-black/40'
                        : 'card'
                    )}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className={clsx('min-w-0 text-sm leading-snug font-bold', isBest ? 'text-white' : 'text-fg')}>
                          {pkg.name}
                        </span>
                        {isBest ? (
                          <span className="inline-flex shrink-0 items-center rounded-full bg-amber-300 px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-[#142d22]">
                            {pkg.badge || `${pkg.tickets} Tiket`}
                          </span>
                        ) : (
                          <Badge tone={idx === 1 ? 'cyan' : 'accent'} className="shrink-0 whitespace-nowrap">
                            {pkg.badge || `${pkg.tickets} Tiket`}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className={clsx('font-mono text-2xl font-extrabold whitespace-nowrap tabular-nums sm:text-[26px]', isBest ? 'text-white' : 'text-fg')}>
                          {formatRupiah(pkg.price)}
                        </span>
                        <span className={clsx('text-xs whitespace-nowrap tabular-nums', isBest ? 'text-emerald-200/80' : 'text-faint')}>
                          ({formatRupiah(perTicket)}/tiket)
                        </span>
                      </div>
                      <p className={clsx('mt-1.5 text-xs', isBest ? 'text-emerald-100/85' : 'text-muted')}>
                        Dapat <strong className={isBest ? 'text-amber-300' : 'text-accent'}>{pkg.tickets} Tiket Permanen</strong> + Status Akun Premium.
                      </p>

                      <ul className={clsx('mt-5 space-y-2.5 text-xs', isBest ? 'text-emerald-50/90' : 'text-muted')}>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className={clsx('mt-0.5 h-4 w-4 shrink-0', isBest ? 'text-amber-300' : 'text-ok')} />
                          <span>
                            Bonus <strong className={isBest ? 'text-white' : 'text-fg'}>Latihan Cepat #1–#20 Unlimited</strong> (0 tiket)
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className={clsx('mt-0.5 h-4 w-4 shrink-0', isBest ? 'text-amber-300' : 'text-cyan')} />
                          <span>
                            Dipakai untuk <strong className={isBest ? 'text-white' : 'text-fg'}>Latihan Subtes</strong> (1 tiket), <strong className={isBest ? 'text-white' : 'text-fg'}>Tryout SKD</strong> &amp; <strong className={isBest ? 'text-white' : 'text-fg'}>Tryout SKB</strong> (3 tiket)
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className={clsx('mt-0.5 h-4 w-4 shrink-0', isBest ? 'text-amber-300' : 'text-ok')} />
                          <span>
                            <strong className={isBest ? 'text-white' : 'text-fg'}>Analisis SiapCAT</strong> otomatis &amp; <strong className={isBest ? 'text-white' : 'text-fg'}>penjelasan di setiap soalnya</strong>
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className={clsx('mt-0.5 h-4 w-4 shrink-0', isBest ? 'text-amber-300' : 'text-warn')} />
                          <span>
                            Buka <strong className={isBest ? 'text-white' : 'text-fg'}>Analisis Peluang &amp; Pelamar Instansi</strong> di Cek Formasi
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className={clsx('mt-0.5 h-4 w-4 shrink-0', isBest ? 'text-amber-300' : 'text-accent')} />
                          <span>Tiket tidak hangus + fitur Selesaikan Nanti</span>
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => focusAuth('register')}
                      className={clsx(
                        'mt-6 inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition',
                        isBest
                          ? 'bg-white text-[#142d22] hover:bg-amber-50'
                          : 'btn-primary'
                      )}
                    >
                      <Ticket className="h-4 w-4" />
                      {publicAuthEnabled ? 'Mulai & Pilih Paket Ini' : 'Segera Hadir saat Publish'}
                    </button>
                  </div>
                )
              })}
            </div>

            {/* Strip Transparansi Tarif — Selaras 4 Menu Latihan & Tryout */}
            <TicketTariffGrid freeDrillLimit={freeDrillLimit} variant="strip" />
          </section>
        )}

        {/* ==================== 5. CARA KERJA 3 LANGKAH ==================== */}
        <section className="section-deferred space-y-6 border-t border-line pt-12 sm:pt-16">
          <div className="text-center">
            <span className="label text-accent">Alur Latihan Terarah</span>
            <h2 className="font-editorial mt-1.5 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
              Mulai Simulasi CAT dalam 3 Langkah
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                num: '01',
                title: 'Daftar Akun Gratis',
                desc: 'Cukup masukkan nama, email, dan password. Akun langsung aktif dengan akses gratis Latihan Cepat SKD #1–#5.',
                tone: 'badge-tone-accent',
              },
              {
                num: '02',
                title: 'Pilih Mode & Formasi',
                desc: 'Uji kecepatan dengan mode Dengan Waktu (CAT BKN) atau belajar santai Tanpa Waktu di 100 pilihan formasi SKB.',
                tone: 'badge-tone-cyan',
              },
              {
                num: '03',
                title: 'Cek Status: Siap CPNS atau Belum',
                desc: 'Sistem otomatis menilai kesiapan Anda (Siap CPNS, Hampir Siap, atau Perlu Latihan), membedah pembahasan, dan menunjukkan 3 materi terlemah.',
                tone: 'badge-tone-ok',
              },
            ].map((step) => (
              <div key={step.num} className="card p-6">
                <span className={clsx('inline-flex h-10 w-10 items-center justify-center rounded-xl border font-mono text-sm font-extrabold', step.tone)}>
                  {step.num}
                </span>
                <h3 className="mt-4 text-base font-extrabold text-fg">{step.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted sm:text-sm">{step.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ==================== 6. FAQ SPLIT SIDEBAR + SINGLE STACK ==================== */}
        <section id="faq" aria-labelledby="faq-heading" className="section-deferred faq-accordion grid gap-8 border-t border-line pt-12 lg:grid-cols-12 lg:items-start sm:pt-16">
          <div className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:col-span-4">
            <div>
              <span className="label inline-flex items-center gap-1.5 text-accent">
                <HelpCircle className="h-3.5 w-3.5" />
                Pertanyaan Umum
              </span>
              <h2 id="faq-heading" className="font-editorial mt-1.5 text-3xl font-semibold tracking-tight text-fg">
                Sering Ditanyakan Peserta
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted sm:text-sm">
                Pilih topik di bawah untuk melihat jawaban seputar Cek Formasi, Peluang Pelamar, Simulasi CAT, dan Akun Premium.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 lg:flex-col">
              {FAQ_CATS.map((c) => {
                const active = faqCat === c.id
                const count = c.id === 'all' ? FAQ_ITEMS.length : FAQ_ITEMS.filter((x) => x.cat === c.id).length
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFaqCat(c.id)}
                    className={clsx(
                      'flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition sm:text-sm',
                      active
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-line bg-surface text-muted hover:border-line-strong hover:text-fg'
                    )}
                  >
                    <span>{c.label}</span>
                    <span
                      className={clsx(
                        'rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums',
                        active ? 'bg-surface text-accent' : 'bg-elevated text-faint'
                      )}
                    >
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="card space-y-3 p-4">
              <div>
                <div className="text-xs font-bold text-fg">Masih punya pertanyaan lain?</div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  Tanyakan kendala akun, pembayaran, atau request formasi langsung ke tim kami.
                </p>
              </div>
              <Link to="/dukungan" className="btn-ghost min-h-[38px] w-full text-xs">
                Hubungi Dukungan
                <ArrowRight className="h-3.5 w-3.5 text-accent" />
              </Link>
            </div>
          </div>

          <div className="min-w-0 space-y-2.5 lg:col-span-8">
            {FAQ_ITEMS.filter((it) => faqCat === 'all' || it.cat === faqCat).map((item, idx) => (
              <details
                key={item.q}
                open={idx === 0}
                className="group rounded-2xl border border-line bg-surface transition hover:border-line-strong"
              >
                <summary className="flex items-center gap-3 px-5 py-4 text-sm font-bold text-fg select-none">
                  <ChevronDown className="faq-chevron h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <span className="leading-snug">{item.q}</span>
                </summary>
                <div className="border-t border-line px-5 pt-3 pb-4 pl-12 text-xs leading-relaxed text-muted sm:text-sm">
                  {item.a}
                </div>
              </details>
            ))}
          </div>
        </section>

        {/* ==================== 7. FINAL EDITORIAL CONVERSION BANNER ==================== */}
        <section className="section-deferred relative overflow-hidden rounded-3xl border border-[#255c46] bg-[#10251c] p-7 text-center text-white sm:p-12">
          <div className="mx-auto max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3.5 py-1 text-xs font-semibold text-amber-200">
              <Award className="h-3.5 w-3.5" />
              Persiapan Lebih Awal = Peluang Lolos Lebih Besar
            </span>
            <h2 className="font-editorial text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Sudah Siap Tes CPNS atau Masih Perlu Latihan? Cek Sekarang.
            </h2>
            <p className="text-xs leading-relaxed text-emerald-100/85 sm:text-sm">
              Ukur kesiapan Anda dari 5 paket Latihan Cepat SKD gratis sekarang. Daftar cepat tanpa kartu kredit — lihat langsung skor, status kesiapan, dan materi prioritas Anda.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {publicAuthEnabled ? (
                <>
                  <button
                    type="button"
                    onClick={() => focusAuth('register')}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#142d22] transition hover:bg-amber-50"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>Daftar Gratis Sekarang</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => focusAuth('login')}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/15"
                  >
                    Sudah Punya Akun? Masuk
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => focusAuth('login')}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#142d22] transition hover:bg-amber-50"
                  >
                    <Wrench className="h-4 w-4" />
                    <span>Sistem Sedang On Going · Segera Publish</span>
                  </button>
                  <Link
                    to="/dukungan"
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/15"
                  >
                    <Headphones className="h-4 w-4" />
                    <span>Hubungi Kami</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>

        <SimulationNotice compact />
      </div>
    </AppShell>
  )
}
