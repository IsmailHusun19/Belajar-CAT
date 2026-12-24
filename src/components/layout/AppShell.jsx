import { Suspense, lazy, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  LogOut,
  LayoutDashboard,
  Zap,
  BookOpen,
  Layers,
  Briefcase,
  Ticket,
  Share2,
  User,
  Info,
  Heart,
  Menu,
  X,
  ChevronRight,
  Headphones,
  SearchCheck,
  Sparkles,
  HelpCircle,
  Home,
} from 'lucide-react'
import clsx from 'clsx'
import { useStore } from '../../hooks/useStore.jsx'
import BrandLogo from '../ui/BrandLogo.jsx'
import ThemeToggle from '../ui/ThemeToggle.jsx'

const DonationModal = lazy(() => import('../ui/DonationModal.jsx'))
const PaymentModal = lazy(() => import('../ui/PaymentModal.jsx'))

const AUTH_NAV_SECTIONS = [
  {
    title: 'Ringkasan',
    items: [
      {
        to: '/dashboard',
        label: 'Dashboard',
        sub: 'Ringkasan & kesiapan',
        icon: LayoutDashboard,
      },
      {
        to: '/cek-formasi',
        label: 'Cek Formasi',
        sub: 'Lowongan & pelamar SSCASN',
        icon: SearchCheck,
      },
    ],
  },
  {
    title: 'Latihan & Tryout',
    items: [
      {
        to: '/latihan-cepat',
        label: 'Latihan Cepat',
        sub: '20 paket × 5 soal campuran',
        icon: Zap,
        badge: '20',
      },
      {
        to: '/latihan-subtes',
        label: 'Latihan Subtes',
        sub: 'TWK, TIU & TKP terpisah',
        icon: BookOpen,
      },
      {
        to: '/tryout-skd',
        label: 'Tryout SKD',
        sub: 'Simulasi penuh 110 soal',
        icon: Layers,
      },
      {
        to: '/formasi',
        label: 'Tryout SKB',
        sub: '100 formasi kejurusan',
        icon: Briefcase,
      },
    ],
  },
  {
    title: 'Akun & Layanan',
    items: [
      {
        to: '/tiket',
        label: 'Beli Tiket',
        sub: 'Mulai Rp 2.000',
        icon: Ticket,
      },
      {
        to: '/referral',
        label: 'Referral',
        sub: 'Kemitraan & bagi hasil',
        icon: Share2,
      },
      {
        to: '/profil',
        label: 'Profil & Password',
        sub: 'Pengaturan akun',
        icon: User,
      },
      {
        to: '/dukungan',
        label: 'Dukungan & Kontak',
        sub: 'Lapor bug & request formasi',
        icon: Headphones,
      },
    ],
  },
]

function getInitials(name) {
  const parts = String(name || 'U')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return (parts[0] || 'U').slice(0, 2).toUpperCase()
}

export default function AppShell({ children, showNav = true, onPublicAuth = null }) {
  const {
    activeProfile,
    profileHint,
    loadingProfile,
    logout,
    meta,
    donationOpen,
    setDonationOpen,
    paymentOpen,
    setPaymentOpen,
  } = useStore()
  const navigate = useNavigate()
  const { pathname, hash } = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    setDrawerOpen(false)
  }, [pathname, hash])

  useEffect(() => {
    if (!drawerOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [drawerOpen])

  const handleLogout = async () => {
    setDrawerOpen(false)
    await logout()
    navigate('/')
  }

  const isRouteActive = (to) => {
    const p = pathname.toLowerCase()
    if (to === '/latihan-cepat') {
      return p === '/latihan-cepat' || p.startsWith('/ujian/latihan_skd')
    }
    if (to === '/latihan-subtes') {
      return (
        p === '/latihan-subtes' ||
        p === '/latihan' ||
        p === '/paket/twk' ||
        p === '/paket/tiu' ||
        p === '/paket/tkp' ||
        p.startsWith('/ujian/twk') ||
        p.startsWith('/ujian/tiu') ||
        p.startsWith('/ujian/tkp')
      )
    }
    if (to === '/tryout-skd') {
      return p === '/tryout-skd' || p === '/paket/skd' || p.startsWith('/ujian/skd')
    }
    if (to === '/formasi') {
      return p === '/formasi' || p.startsWith('/formasi/') || p.startsWith('/ujian/skb')
    }
    return p === to || (to !== '/dashboard' && p.startsWith(`${to}/`))
  }

  const navProfile = activeProfile || (loadingProfile ? profileHint : null)
  const showAuthSkeleton = loadingProfile && !navProfile && pathname !== '/'
  const isAuthShell = Boolean(showNav && (navProfile || showAuthSkeleton))
  const donationEnabled = Boolean(meta?.donation?.enabled)
  const paymentEnabled = meta?.payment?.enabled !== false
  const publicAuthEnabled = meta?.publicAuthEnabled === true
  const ticketCount = Number(navProfile?.tickets || 0)
  const isUnlimited = Boolean(navProfile?.isUnlimited)
  const showUnlimited = isUnlimited || ticketCount >= 900000
  const isVipBuyer = Boolean(navProfile?.isVipBuyer)
  const initials = getInitials(navProfile?.name)

  const PUBLIC_NAV = [
    {
      to: '/',
      label: 'Beranda',
      shortLabel: 'Beranda',
      sub: 'Halaman utama & login',
      icon: Home,
      match: () => pathname === '/' && (!hash || hash === '#top' || hash === '#auth-panel'),
    },
    {
      to: '/#fitur',
      label: 'Fitur & Layar CAT',
      shortLabel: 'Fitur',
      sub: 'Simulasi standar BKN',
      icon: Sparkles,
      match: () => pathname === '/' && hash === '#fitur',
    },
    {
      to: '/#formasi-showcase',
      label: 'Formasi SKB',
      shortLabel: 'SKB',
      sub: 'Katalog bank soal SKB',
      icon: Briefcase,
      match: () => pathname === '/' && hash === '#formasi-showcase',
    },
    {
      to: '/cek-formasi',
      label: 'Cek Formasi',
      shortLabel: 'Formasi',
      sub: 'Cari lowongan SSCASN',
      icon: SearchCheck,
      match: () => isRouteActive('/cek-formasi'),
    },
    ...(paymentEnabled
      ? [
          {
            to: '/#harga',
            label: 'Harga Tiket',
            shortLabel: 'Harga',
            sub: 'Mulai Rp 2.000',
            icon: Ticket,
            match: () => pathname === '/' && hash === '#harga',
          },
        ]
      : []),
    {
      to: '/#faq',
      label: 'FAQ',
      shortLabel: 'FAQ',
      sub: 'Pertanyaan umum',
      icon: HelpCircle,
      match: () => pathname === '/' && hash === '#faq',
    },
  ]

  const triggerPublicAuth = (mode) => {
    setDrawerOpen(false)
    if (onPublicAuth && pathname === '/') {
      onPublicAuth(mode)
      return
    }
    navigate(`/?auth=${mode}#auth-panel`)
  }

  const renderAuthNavSections = ({ compact = false } = {}) => (
    <div className="space-y-5">
      {AUTH_NAV_SECTIONS.map((section) => (
        <div key={section.title}>
          <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-faint">
            {section.title}
          </div>
          <div className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = item.icon
              const active = isRouteActive(item.to)
              const isRefActive = item.to === '/referral' && navProfile?.referralEnabled
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setDrawerOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'group relative flex items-center gap-3 rounded-xl transition',
                    compact ? 'px-2.5 py-2' : 'px-3 py-2.5',
                    active
                      ? 'bg-accent-soft/80 text-fg'
                      : 'text-muted hover:bg-elevated hover:text-fg'
                  )}
                >
                  {active && (
                    <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-accent" />
                  )}
                  <span
                    className={clsx(
                      'flex shrink-0 items-center justify-center rounded-lg border transition',
                      compact ? 'h-8 w-8' : 'h-9 w-9 rounded-xl',
                      active
                        ? 'border-accent/25 bg-surface text-accent'
                        : 'border-line bg-canvas text-faint group-hover:text-fg'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[13px] font-semibold leading-tight text-fg">
                      <span className="truncate">{item.label}</span>
                      {item.badge && (
                        <span
                          className={clsx(
                            'rounded-md px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums',
                            active ? 'bg-surface text-accent' : 'bg-elevated text-muted'
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                      {isRefActive && <span className="h-2 w-2 shrink-0 rounded-full bg-ok" />}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-faint">{item.sub}</div>
                  </div>
                  {!compact && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-faint/70" />}
                </Link>
              )
            })}

            {section.title === 'Akun & Layanan' && donationEnabled && (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false)
                  setDonationOpen(true)
                }}
                className={clsx(
                  'group flex w-full cursor-pointer items-center gap-3 rounded-xl text-left text-muted transition hover:bg-bad/12 hover:text-bad',
                  compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
                )}
              >
                <span
                  className={clsx(
                    'flex shrink-0 items-center justify-center rounded-lg border border-bad/30 bg-bad/12 text-bad',
                    compact ? 'h-8 w-8' : 'h-9 w-9 rounded-xl'
                  )}
                >
                  <Heart className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold leading-tight text-fg">Dukung / Donasi</div>
                  <div className="mt-0.5 truncate text-[11px] text-faint">Bantu pengembangan platform</div>
                </div>
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )

  return (
    <div className={clsx('flex min-h-dvh flex-col overflow-x-clip', isAuthShell && 'lg:flex-row')}>
      {/* ================= DESKTOP PERSISTENT LEFT SIDEBAR (LOGGED IN) ================= */}
      {isAuthShell && (
        <aside
          aria-label="Navigasi sidebar"
          className="sticky top-0 hidden h-dvh w-[256px] shrink-0 flex-col border-r border-line bg-surface lg:flex xl:w-[268px]"
        >
          <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-line px-4">
            <Link
              to="/dashboard"
              className="flex min-w-0 items-center gap-2.5 text-fg transition hover:opacity-90"
            >
              <BrandLogo className="h-8 w-8 shrink-0 shadow-xs" />
              <div className="min-w-0 leading-tight">
                <span className="block text-[15px] font-extrabold tracking-tight text-fg">
                  Siap<span className="text-accent">CAT</span>
                </span>
                <span className="block text-[10px] text-faint">Simulasi SKD &amp; SKB</span>
              </div>
            </Link>
            <ThemeToggle />
          </div>

          <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto px-3 py-4">
            {showAuthSkeleton ? (
              <div className="space-y-3" aria-hidden="true">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="h-11 animate-pulse rounded-xl bg-elevated/80" />
                ))}
              </div>
            ) : (
              renderAuthNavSections({ compact: true })
            )}
          </nav>

          {navProfile && (
            <div className="shrink-0 space-y-2.5 border-t border-line p-3">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3 py-2">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <Ticket className="h-4 w-4 shrink-0 text-accent" />
                  <span className="truncate font-bold text-fg tabular-nums">
                    {showUnlimited ? '∞ Unlimited' : `${ticketCount.toLocaleString('id-ID')} Tiket`}
                  </span>
                </div>
                <Link
                  to="/tiket"
                  className="shrink-0 rounded-lg bg-accent-soft px-2 py-1 text-[11px] font-bold text-accent transition hover:brightness-110"
                >
                  + Isi
                </Link>
              </div>

              <div className="space-y-2">
                <Link
                  to="/profil"
                  title={`Buka Profil: ${navProfile.name}`}
                  className={clsx(
                    'flex w-full min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 transition',
                    pathname === '/profil'
                      ? 'border-accent/50 bg-accent-soft/60 text-accent'
                      : 'border-line bg-canvas text-fg hover:border-line-strong hover:bg-elevated'
                  )}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line-strong bg-elevated text-[11px] font-extrabold text-fg">
                    {initials}
                  </span>
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate text-xs font-bold text-fg">{navProfile.name}</div>
                    <div className="truncate text-[10px] text-faint">
                      {isVipBuyer || showUnlimited || ticketCount > 0 ? 'Akun Premium' : 'Akun Free'}
                    </div>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-faint" />
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-bad/30 bg-bad/10 px-3 py-2 text-xs font-bold text-bad transition hover:border-bad/50 hover:bg-bad/18"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                  <span>Keluar dari Akun</span>
                </button>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* ================= RIGHT CONTENT COLUMN (OR FULL-WIDTH PUBLIC SHELL) ================= */}
      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        {showNav && (
          <>
            <header
              className={clsx(
                'sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-md',
                isAuthShell && 'lg:hidden'
              )}
            >
              <div className="mx-auto flex h-15 max-w-[1440px] items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6 lg:gap-6">
                {/* Kiri: Tombol Hamburger (Mobile & Tablet) + Brand */}
                <div className="flex min-w-0 items-center gap-2 sm:gap-2.5 lg:shrink-0">
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    aria-label="Buka menu navigasi"
                    aria-expanded={drawerOpen}
                    aria-controls="mobile-nav-drawer"
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line-strong bg-surface text-fg transition hover:bg-elevated sm:h-10 sm:w-10 lg:hidden"
                  >
                    <Menu className="h-5 w-5 text-fg" />
                  </button>

                  <Link
                    to={navProfile ? '/dashboard' : '/'}
                    className="flex shrink-0 items-center gap-2.5 text-fg transition hover:opacity-90"
                  >
                    <BrandLogo className="h-8 w-8 shrink-0 shadow-xs" />
                    <div className="leading-tight whitespace-nowrap">
                      <span className="block text-sm font-extrabold tracking-tight text-fg sm:text-[15px]">
                        Siap<span className="text-accent">CAT</span>
                      </span>
                      <span className="hidden text-[10px] text-faint sm:block lg:hidden xl:block">
                        Simulasi SKD &amp; SKB
                      </span>
                    </div>
                  </Link>
                </div>

                {/* Tengah: Desktop Public Navbar (khusus tamu / belum login) */}
                {!isAuthShell && (
                  <nav
                    aria-label="Navigasi publik"
                    className="hidden shrink-0 items-center gap-0.5 rounded-xl border border-line bg-elevated/80 p-1 lg:flex"
                  >
                    {PUBLIC_NAV.map((item) => {
                      const active = item.match()
                      const Icon = item.icon
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          className={clsx(
                            'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all duration-150',
                            active
                              ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                              : 'text-muted hover:bg-surface/60 hover:text-fg'
                          )}
                        >
                          <Icon className={clsx('h-3.5 w-3.5 shrink-0', active ? 'text-accent' : 'text-faint')} />
                          <span className="xl:hidden">{item.shortLabel}</span>
                          <span className="hidden xl:inline">{item.label}</span>
                        </Link>
                      )
                    })}
                  </nav>
                )}

                {/* Kanan: Tema, Saldo Tiket, Donasi, Profil / Aksi Publik */}
                <div className="flex shrink-0 items-center gap-1.5">
                  <ThemeToggle />
                  {navProfile && (
                    <Link
                      to="/tiket"
                      className={clsx(
                        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold whitespace-nowrap transition',
                        showUnlimited || ticketCount > 0
                          ? 'badge-tone-accent hover:brightness-110'
                          : 'border-line-strong bg-surface text-fg hover:bg-elevated'
                      )}
                      title={
                        showUnlimited
                          ? 'Saldo tiket: Unlimited'
                          : `Saldo: ${ticketCount.toLocaleString('id-ID')} Tiket`
                      }
                    >
                      <Ticket className="h-3.5 w-3.5 shrink-0 text-accent" />
                      {showUnlimited ? (
                        <span className="font-mono font-bold">∞</span>
                      ) : (
                        <span className="font-mono tabular-nums">{ticketCount.toLocaleString('id-ID')}</span>
                      )}
                    </Link>
                  )}

                  {donationEnabled && (
                    <button
                      type="button"
                      onClick={() => setDonationOpen(true)}
                      className="hidden h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-bad/30 bg-bad/12 px-2.5 text-[11px] font-semibold whitespace-nowrap text-bad transition hover:border-bad/50 hover:bg-bad/18 sm:inline-flex"
                      title="Dukung / Donasi"
                    >
                      <Heart className="h-3.5 w-3.5 shrink-0 text-bad" />
                      <span className="hidden 2xl:inline">Donasi</span>
                    </button>
                  )}

                  {navProfile ? (
                    <Link
                      to="/profil"
                      title={`Profil: ${navProfile.name}`}
                      className={clsx(
                        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-1.5 text-xs font-semibold whitespace-nowrap transition sm:pr-2.5',
                        pathname === '/profil'
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-line-strong bg-surface text-fg hover:bg-elevated'
                      )}
                    >
                      <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md border border-line-strong bg-elevated text-[10px] font-extrabold text-fg">
                        {initials}
                      </span>
                      <span className="hidden max-w-[96px] truncate sm:inline">{navProfile.name}</span>
                    </Link>
                  ) : showAuthSkeleton ? (
                    <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
                      <div className="h-8 w-14 animate-pulse rounded-lg border border-line bg-elevated" />
                      <div className="h-8 w-8 animate-pulse rounded-lg border border-line bg-elevated" />
                    </div>
                  ) : publicAuthEnabled ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => triggerPublicAuth('login')}
                        className="btn-quiet min-h-[36px] px-2.5 py-1.5 text-xs whitespace-nowrap sm:px-3"
                      >
                        Masuk
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerPublicAuth('register')}
                        className="btn-primary min-h-[36px] px-3 py-1.5 text-xs whitespace-nowrap sm:px-3.5"
                      >
                        <span className="sm:hidden">Daftar</span>
                        <span className="hidden sm:inline">Daftar Gratis</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => triggerPublicAuth('login')}
                      className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border badge-tone-warn px-2.5 text-[11px] font-bold whitespace-nowrap transition hover:brightness-110 sm:px-3"
                    >
                      <span className="h-2 w-2 rounded-full bg-warn animate-pulse" />
                      <span className="sm:hidden">On Going</span>
                      <span className="hidden sm:inline">On Going · Segera Publish</span>
                    </button>
                  )}
                </div>
              </div>
            </header>

            {/* ================= MOBILE & TABLET SLIDE-OVER SIDEBAR (DRAWER) ================= */}
            <div
              id="mobile-nav-drawer"
              aria-hidden={!drawerOpen}
              className={clsx(
                'fixed inset-0 z-50 transition-all duration-300 lg:hidden',
                drawerOpen ? 'visible pointer-events-auto opacity-100' : 'invisible pointer-events-none opacity-0'
              )}
            >
              <div
                onClick={() => setDrawerOpen(false)}
                className="absolute inset-0 bg-black/65 backdrop-blur-xs"
              />

              <aside
                className={clsx(
                  'relative flex h-dvh w-[300px] max-w-[86vw] flex-col border-r border-line bg-surface shadow-2xl transition-transform duration-300 ease-out',
                  drawerOpen ? 'translate-x-0' : '-translate-x-full'
                )}
              >
                <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
                  <Link
                    to={navProfile ? '/dashboard' : '/'}
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-2.5"
                  >
                    <BrandLogo className="h-9 w-9 shrink-0" />
                    <div className="leading-tight">
                      <span className="block text-sm font-extrabold tracking-tight text-fg">
                        Siap<span className="text-accent">CAT</span>
                      </span>
                      <span className="block text-[11px] text-faint">Simulasi SKD &amp; SKB</span>
                    </div>
                  </Link>
                  <div className="flex items-center gap-1.5">
                    <ThemeToggle className="h-9 w-9 rounded-xl" />
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      aria-label="Tutup menu navigasi"
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-line-strong bg-surface text-muted transition hover:bg-elevated hover:text-fg"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {navProfile ? (
                  <>
                    <div className="border-b border-line p-4">
                      <div className="rounded-2xl border border-line bg-canvas p-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-elevated text-xs font-extrabold text-fg">
                            {initials}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-bold text-fg">{navProfile.name}</div>
                            <div className="truncate text-[11px] text-faint">
                              {activeProfile?.email || (isVipBuyer ? 'Akun Premium' : 'Akun Free')}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2">
                          <div className="flex items-center gap-2 text-xs">
                            <Ticket className="h-4 w-4 text-accent" />
                            <span className="font-bold text-fg tabular-nums">
                              {showUnlimited ? '∞ Unlimited Tiket' : `${ticketCount.toLocaleString('id-ID')} Tiket`}
                            </span>
                          </div>
                          <Link
                            to="/tiket"
                            onClick={() => setDrawerOpen(false)}
                            className="rounded-lg bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent transition hover:brightness-95"
                          >
                            + Isi Tiket
                          </Link>
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto px-3 py-4">
                      {renderAuthNavSections({ compact: false })}
                    </div>

                    <div className="border-t border-line p-3.5">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-bad/30 bg-bad/12 py-2.5 text-xs font-bold text-bad transition hover:bg-bad/20"
                      >
                        <LogOut className="h-4 w-4" />
                        Keluar dari Akun
                      </button>
                      <p className="mt-2.5 text-center text-[10px] text-faint">
                        &copy; {new Date().getFullYear()} SiapCAT
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
                      <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-faint">
                        Navigasi
                      </div>
                      {PUBLIC_NAV.map((item) => {
                        const Icon = item.icon
                        const active = item.match()
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={() => setDrawerOpen(false)}
                            className={clsx(
                              'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition',
                              active
                                ? 'bg-accent-soft/80 text-accent'
                                : 'text-muted hover:bg-elevated hover:text-fg'
                            )}
                          >
                            {active && (
                              <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-accent" />
                            )}
                            <span
                              className={clsx(
                                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition',
                                active
                                  ? 'border-accent/25 bg-surface text-accent'
                                  : 'border-line bg-canvas text-faint group-hover:text-fg'
                              )}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-bold text-fg">{item.label}</div>
                              <div className="truncate text-[11px] text-faint">{item.sub}</div>
                            </div>
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-faint/70" />
                          </Link>
                        )
                      })}

                      {donationEnabled && (
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerOpen(false)
                            setDonationOpen(true)
                          }}
                          className="group mt-2 flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-muted transition hover:bg-bad/12 hover:text-bad"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-bad/30 bg-bad/12 text-bad">
                            <Heart className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-fg">Dukung / Donasi</div>
                            <div className="text-[11px] text-faint">Bantu pengembangan platform</div>
                          </div>
                        </button>
                      )}
                    </div>

                    <div className="space-y-2 border-t border-line p-3.5">
                      {publicAuthEnabled ? (
                        <>
                          <button
                            type="button"
                            onClick={() => triggerPublicAuth('register')}
                            className="btn-primary w-full py-2.5 text-xs"
                          >
                            Daftar Gratis
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerPublicAuth('login')}
                            className="btn-ghost w-full py-2.5 text-xs"
                          >
                            Masuk Akun
                          </button>
                        </>
                      ) : (
                        <div className="rounded-xl border badge-tone-warn px-3 py-2.5 text-center text-xs">
                          <div className="font-bold">Sistem Sedang On Going</div>
                          <p className="mt-0.5 text-[11px] opacity-90">
                            Login &amp; pendaftaran ditutup sementara. Secepatnya akan segera publish.
                          </p>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </aside>
            </div>
          </>
        )}

        <main
          className={clsx(
            'mx-auto w-full flex-1 overflow-x-clip px-3 py-5 sm:px-6 sm:py-7',
            isAuthShell ? 'max-w-[1280px] lg:px-8 lg:py-8' : 'max-w-7xl sm:py-8'
          )}
        >
          {children}
        </main>

        <footer className="border-t border-line bg-elevated/60 py-5">
          <div
            className={clsx(
              'mx-auto flex flex-col items-center justify-between gap-3 px-4 text-xs text-faint sm:flex-row sm:px-6',
              isAuthShell ? 'max-w-[1280px] lg:px-8' : 'max-w-7xl'
            )}
          >
            <div className="flex flex-col items-center gap-1 text-center sm:items-start sm:text-left">
              <p className="flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>
                  Media <strong className="font-semibold text-fg">simulasi latihan &amp; pembelajaran CPNS</strong>.
                </span>
              </p>
              <p className="text-[11px] text-faint">
                &copy; {new Date().getFullYear()} <strong className="font-semibold text-muted">SiapCAT</strong>. Hak cipta dilindungi.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Link
                to="/dukungan"
                className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-elevated"
              >
                <Headphones className="h-3.5 w-3.5 text-accent" />
                Dukungan / Kontak Kami
              </Link>
              {donationEnabled && (
                <button
                  type="button"
                  onClick={() => setDonationOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-bad/30 bg-bad/12 px-3 py-1.5 text-xs font-semibold text-bad transition hover:bg-bad/20"
                >
                  <Heart className="h-3.5 w-3.5 text-bad" />
                  Dukung / Donasi
                </button>
              )}
            </div>
          </div>
        </footer>
      </div>

      {donationOpen && (
        <Suspense fallback={null}>
          <DonationModal
            open={donationOpen}
            onClose={() => setDonationOpen(false)}
            donation={meta?.donation}
          />
        </Suspense>
      )}

      {paymentOpen && (
        <Suspense fallback={null}>
          <PaymentModal
            open={paymentOpen}
            onClose={() => setPaymentOpen(false)}
          />
        </Suspense>
      )}
    </div>
  )
}
