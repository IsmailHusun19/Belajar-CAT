import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Play,
  Briefcase,
  CheckCircle2,
  Award,
  BarChart3,
  Target,
  Eye,
  Clock,
  Ticket,
  Loader2,
  Lock,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  Layers,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import StatCard from '../components/ui/StatCard.jsx'
import Badge from '../components/ui/Badge.jsx'
import Select2 from '../components/ui/Select2.jsx'
import { SkbProgressChart } from '../components/charts/ProgressChart.jsx'
import AbilityRadar from '../components/charts/AbilityRadar.jsx'
import { DEFAULT_SKB_FORMASI_ID } from '../config/exam.js'
import { RUMPUN_LIST } from '../data/formasi-catalog.js'
import { useStore } from '../hooks/useStore.jsx'
import { analyzeUser } from '../lib/analysis.js'
import { formatDateShort, formatDurationHuman } from '../lib/shuffle.js'

const PAGE_SIZE = 12

export default function FormasiPage() {
  const navigate = useNavigate()
  const { meta, activeProfile, loadingProfile } = useStore()
  const formasiList = meta.formasi || []
  const storageKey = activeProfile?.key ? `cpns_skb_selected_${activeProfile.key}` : ''
  const [selectedFormasi, setSelectedFormasi] = useState(DEFAULT_SKB_FORMASI_ID)
  const [searchQuery, setSearchQuery] = useState('')
  const [rumpunFilter, setRumpunFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [page, setPage] = useState(1)

  useEffect(() => {
    if (!loadingProfile && !activeProfile) navigate('/', { replace: true })
  }, [loadingProfile, activeProfile, navigate])

  // Muat pilihan formasi terakhir dari localStorage (atau riwayat SKB terakhir user)
  useEffect(() => {
    if (!storageKey || !formasiList.length) return
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved && formasiList.some((f) => f.id === saved)) {
        setSelectedFormasi(saved)
        return
      }
    } catch {
      // ignore
    }
    const lastSkb = [...(activeProfile?.attempts || [])]
      .reverse()
      .find((a) => a.type === 'SKB' && a.formasiId && formasiList.some((f) => f.id === a.formasiId))
    if (lastSkb?.formasiId) {
      setSelectedFormasi(lastSkb.formasiId)
    }
  }, [storageKey, formasiList, activeProfile?.attempts])

  useEffect(() => {
    if (formasiList.length && !formasiList.some((f) => f.id === selectedFormasi)) {
      const firstActive = formasiList.find((f) => f.status === 'active') || formasiList[0]
      setSelectedFormasi(firstActive.id)
    }
  }, [formasiList, selectedFormasi])

  const handleSelectFormasi = (id) => {
    setSelectedFormasi(id)
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, id)
      } catch {
        // ignore
      }
    }
  }

  const select2Options = useMemo(
    () =>
      formasiList.map((f) => ({
        value: f.id,
        label: f.nama,
        sublabel: f.status !== 'active' ? `${f.jenjang} · Segera Hadir` : f.jenjang,
        group: f.rumpun || 'Lainnya',
      })),
    [formasiList]
  )

  const { activeCount, comingSoonCount } = useMemo(() => {
    let active = 0
    for (const f of formasiList) {
      if (f.status === 'active') active += 1
    }
    return { activeCount: active, comingSoonCount: Math.max(0, formasiList.length - active) }
  }, [formasiList])

  const rumpunCounts = useMemo(() => {
    const map = {}
    for (const f of formasiList) {
      const rid = f.rumpunId || 'rumpun-it'
      map[rid] = (map[rid] || 0) + 1
    }
    return map
  }, [formasiList])

  const filteredFormasi = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return formasiList.filter((f) => {
      if (statusFilter === 'active' && f.status !== 'active') return false
      if (statusFilter === 'coming_soon' && f.status === 'active') return false
      if (rumpunFilter !== 'ALL' && (f.rumpunId || 'rumpun-it') !== rumpunFilter) return false
      if (!q) return true
      return (
        String(f.nama || '').toLowerCase().includes(q) ||
        String(f.jenjang || '').toLowerCase().includes(q) ||
        String(f.rumpun || '').toLowerCase().includes(q) ||
        String(f.deskripsi || '').toLowerCase().includes(q)
      )
    })
  }, [formasiList, searchQuery, rumpunFilter, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredFormasi.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedFormasi = useMemo(
    () => filteredFormasi.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredFormasi, safePage]
  )

  const analysis = useMemo(
    () => analyzeUser(activeProfile?.attempts || [], selectedFormasi),
    [activeProfile, selectedFormasi]
  )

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

  const activeFormasiObj = formasiList.find((f) => f.id === selectedFormasi) || formasiList[0]
  const isSelectedComingSoon = Boolean(activeFormasiObj && activeFormasiObj.status !== 'active')
  const paywallEnabled = meta?.payment?.enabled !== false
  const userTickets = Number(activeProfile.tickets || 0)
  const isUnlimited = Boolean(activeProfile.isUnlimited)
  const skbLocked = paywallEnabled && !isUnlimited && userTickets < 3
  const formasiAttempts = [...(activeProfile.attempts || [])]
    .filter((a) => a.type === 'SKB' && (a.formasiId || DEFAULT_SKB_FORMASI_ID) === selectedFormasi)
    .reverse()

  const rumpunTabs = (meta.rumpunList && meta.rumpunList.length > 0 ? meta.rumpunList : RUMPUN_LIST).filter(
    (r) => (rumpunCounts[r.id] || 0) > 0
  )

  const scrollToStats = (formasiId) => {
    if (formasiId) handleSelectFormasi(formasiId)
    setTimeout(() => {
      document.getElementById('statistik-skb')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 50)
  }

  return (
    <AppShell>
      <div className="animate-fade-in space-y-5 sm:space-y-6">
        <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="label text-accent">Seleksi Kompetensi Bidang (SKB) · CPNS 2026</span>
              <Badge tone="ok">{activeCount} Formasi Siap</Badge>
              {comingSoonCount > 0 && <Badge tone="warn">{comingSoonCount} Segera Hadir</Badge>}
            </div>
            <h1 className="font-editorial mt-1.5 text-2xl font-semibold tracking-tight text-fg sm:text-4xl">
              Tryout SKB &amp; Statistik Formasi
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
              Katalog {formasiList.length} formasi terfavorit CPNS 2026 dalam 10 rumpun. Formasi berstatus <strong className="text-warn">Segera Hadir</strong> sedang disusun bank soalnya dan terkunci sementara.
            </p>
          </div>
          {activeFormasiObj &&
            (isSelectedComingSoon ? (
              <Link
                to={`/ujian/SKB/${activeFormasiObj.id}`}
                className="btn-ghost w-full max-w-full border-warn/35 bg-warn/10 px-4 py-2.5 text-center text-xs text-warn hover:bg-warn/15 sm:w-auto sm:shrink-0 sm:px-5 sm:text-sm"
              >
                <Lock className="h-4 w-4 shrink-0" />
                <span className="truncate">Terkunci · Segera Hadir (Coming Soon)</span>
              </Link>
            ) : skbLocked ? (
              <Link
                to="/tiket"
                className="btn-ghost w-full max-w-full border-warn/35 bg-warn/10 px-4 py-2.5 text-center text-xs text-warn hover:bg-warn/15 sm:w-auto sm:shrink-0 sm:px-5 sm:text-sm"
              >
                <Lock className="h-4 w-4 shrink-0" />
                <span className="truncate">Terkunci · Butuh 3 Tiket (Saldo: {userTickets})</span>
              </Link>
            ) : (
              <Link
                to={`/ujian/SKB/${activeFormasiObj.id}`}
                className="btn-emerald w-full max-w-full px-4 py-2.5 text-center text-xs sm:w-auto sm:shrink-0 sm:px-5 sm:text-sm"
              >
                <Play className="h-4 w-4 shrink-0" />
                <span className="truncate">Mulai SKB {activeFormasiObj.nama} (3 Tiket)</span>
              </Link>
            ))}
        </section>

        {/* Direktori Formasi: Pencarian + Filter Rumpun + Pagination */}
        <section className="card min-w-0 p-4 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-fg sm:text-base">
                Daftar Formasi Tersedia ({filteredFormasi.length})
              </h2>
              <p className="text-xs text-muted">
                Klik formasi untuk melihat statistik, radar materi, dan mulai simulasi SKB.
              </p>
            </div>
            <Badge tone="ok" className="self-start sm:self-auto">
              <Ticket className="h-3 w-3" />
              3 Tiket / Sesi SKB (100 Soal)
            </Badge>
          </div>

          {/* Search Bar & Quick Formasi Select */}
          <div className="mt-4 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                placeholder="Cari formasi 2026 (mis. Polisi Kehutanan, Penelaah Teknis, Statistisi, Dosen, Auditor)..."
                className="input min-h-[42px] py-2 pr-9 pl-10 text-xs sm:text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setPage(1)
                  }}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1 text-faint hover:text-fg"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {activeFormasiObj && (
              <div className="w-full min-w-0 sm:w-[270px] sm:shrink-0">
                <Select2
                  value={activeFormasiObj.id}
                  options={select2Options}
                  onChange={handleSelectFormasi}
                  placeholder="Pilih formasi SKB..."
                  searchPlaceholder="Cari formasi atau rumpun..."
                  emptyText="Formasi tidak ditemukan"
                  ariaLabel="Ganti Formasi SKB"
                />
              </div>
            )}
          </div>

          {/* Filter Status Kesiapan Soal */}
          {comingSoonCount > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {[
                { id: 'ALL', label: `Semua (${formasiList.length})` },
                { id: 'active', label: `Siap Dikerjakan (${activeCount})` },
                { id: 'coming_soon', label: `Segera Hadir (${comingSoonCount})` },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.id)
                    setPage(1)
                  }}
                  className={clsx(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition',
                    statusFilter === opt.id
                      ? opt.id === 'coming_soon'
                        ? 'border-warn/50 bg-warn/15 text-warn'
                        : 'border-accent/50 bg-accent-soft text-accent'
                      : 'border-line bg-canvas text-muted hover:border-line-strong hover:text-fg'
                  )}
                >
                  {opt.id === 'coming_soon' && <Lock className="h-3 w-3" />}
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Filter Rumpun Chips */}
          {rumpunTabs.length > 0 && (
            <div className="mt-3.5 flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
              <button
                type="button"
                onClick={() => {
                  setRumpunFilter('ALL')
                  setPage(1)
                }}
                className={clsx(
                  'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition',
                  rumpunFilter === 'ALL'
                    ? 'border-fg bg-fg text-canvas shadow-xs'
                    : 'border-line bg-surface text-muted hover:border-line-strong hover:text-fg'
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                Semua ({formasiList.length})
              </button>
              {rumpunTabs.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setRumpunFilter(r.id)
                    setPage(1)
                  }}
                  className={clsx(
                    'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition',
                    rumpunFilter === r.id
                      ? 'border-fg bg-fg text-canvas shadow-xs'
                      : 'border-line bg-surface text-muted hover:border-line-strong hover:text-fg'
                  )}
                >
                  <span>{r.singkat || r.nama}</span>
                  <span
                    className={clsx(
                      'rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                      rumpunFilter === r.id ? 'bg-canvas/20 text-canvas' : 'bg-elevated text-faint'
                    )}
                  >
                    {rumpunCounts[r.id] || 0}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Banner Aksi Formasi Terpilih */}
          {activeFormasiObj && (
            <div
              className={clsx(
                'mt-4 flex flex-col justify-between gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:p-4',
                isSelectedComingSoon
                  ? 'border-warn/35 bg-warn/10'
                  : 'border-accent/30 bg-accent-soft/50'
              )}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {isSelectedComingSoon ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide text-warn uppercase">
                      <Lock className="h-3.5 w-3.5" />
                      Terkunci · Segera Hadir (Coming Soon)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide text-accent uppercase">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Formasi Dipilih
                    </span>
                  )}
                  <span className="rounded-md border border-line bg-surface px-2 py-0.5 text-[10px] font-semibold text-cyan">
                    {activeFormasiObj.rumpun}
                  </span>
                </div>
                <div className="mt-1 text-sm font-bold text-fg sm:text-base">
                  {activeFormasiObj.nama}{' '}
                  <span className="text-xs font-medium text-muted">· {activeFormasiObj.jenjang}</span>
                </div>
                {isSelectedComingSoon && (
                  <p className="mt-1 text-xs text-muted">
                    Bank soal SKB khusus formasi ini sedang disusun tim kami. Anda bisa meminta prioritas penyusunan lewat halaman Dukungan.
                  </p>
                )}
              </div>
              <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
                {isSelectedComingSoon ? (
                  <>
                    <Link
                      to={`/ujian/SKB/${activeFormasiObj.id}`}
                      className="btn-ghost min-h-[38px] flex-1 border-warn/35 bg-surface px-3.5 py-2 text-xs text-warn hover:bg-warn/15 sm:flex-none"
                    >
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>Lihat Info Kunci</span>
                    </Link>
                    <Link
                      to="/dukungan"
                      className="btn-primary min-h-[38px] flex-1 px-4 py-2 text-xs sm:flex-none"
                    >
                      <span>Request Prioritas</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => scrollToStats(activeFormasiObj.id)}
                      className="btn-ghost min-h-[38px] flex-1 bg-surface px-3 py-2 text-xs sm:flex-none"
                    >
                      <BarChart3 className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>Lihat Statistik</span>
                    </button>
                    {skbLocked ? (
                      <Link
                        to="/tiket"
                        className="btn-ghost min-h-[38px] flex-1 border-warn/35 bg-warn/10 px-3.5 py-2 text-xs text-warn hover:bg-warn/15 sm:flex-none"
                      >
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>Beli 3 Tiket ({userTickets})</span>
                      </Link>
                    ) : (
                      <Link
                        to={`/ujian/SKB/${activeFormasiObj.id}`}
                        className="btn-emerald min-h-[38px] flex-1 px-4 py-2 text-xs sm:flex-none"
                      >
                        <Play className="h-3.5 w-3.5 shrink-0" />
                        <span>Mulai SKB (3 Tiket)</span>
                      </Link>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Grid Kartu Formasi */}
          {paginatedFormasi.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-line-strong bg-canvas py-10 text-center">
              <p className="text-sm font-semibold text-fg">Formasi tidak ditemukan</p>
              <p className="mt-1 text-xs text-muted">
                Coba kata kunci lain atau ubah filter rumpun ke Semua.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setRumpunFilter('ALL')
                  setStatusFilter('ALL')
                  setPage(1)
                }}
                className="btn-ghost mt-3 min-h-[36px] px-4 py-1.5 text-xs"
              >
                Reset Pencarian
              </button>
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {paginatedFormasi.map((f) => {
                const isSelected = activeFormasiObj?.id === f.id
                const isComingSoon = f.status !== 'active'
                const fCount = (activeProfile.attempts || []).filter(
                  (a) => a.type === 'SKB' && (a.formasiId || DEFAULT_SKB_FORMASI_ID) === f.id
                ).length

                return (
                  <div
                    key={f.id}
                    onClick={() => handleSelectFormasi(f.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handleSelectFormasi(f.id)
                      }
                    }}
                    className={clsx(
                      'flex min-w-0 cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition',
                      isSelected
                        ? isComingSoon
                          ? 'border-warn/60 bg-warn/10 shadow-sm ring-1 ring-warn/25'
                          : 'border-accent bg-accent-soft/45 shadow-sm ring-1 ring-accent/20'
                        : isComingSoon
                          ? 'border-line bg-surface/75 hover:border-warn/40 hover:bg-canvas/70'
                          : 'border-line bg-surface hover:border-line-strong hover:bg-canvas/70'
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={clsx(
                              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                              isComingSoon
                                ? 'border-warn/25 bg-warn/10 text-warn'
                                : 'border-accent/20 bg-accent-soft text-accent'
                            )}
                          >
                            {isComingSoon ? <Lock className="h-4 w-4" /> : <Briefcase className="h-4 w-4" />}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-fg">{f.nama}</div>
                            <div
                              className={clsx(
                                'truncate text-[11px] font-medium',
                                isComingSoon ? 'text-muted' : 'text-accent'
                              )}
                            >
                              {f.jenjang}
                            </div>
                          </div>
                        </div>
                        {isComingSoon ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border badge-tone-warn px-1.5 py-0.5 text-[10px] font-bold">
                            <Lock className="h-2.5 w-2.5" />
                            Segera Hadir
                          </span>
                        ) : isSelected ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border badge-tone-accent px-1.5 py-0.5 text-[10px] font-bold">
                            <CheckCircle2 className="h-3 w-3" />
                            Dipilih
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-md border border-line bg-canvas px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                            Pilih
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                        <span className="inline-block max-w-full truncate rounded-md border border-line bg-canvas px-2 py-0.5 text-[10px] font-medium text-cyan">
                          {f.rumpun || 'Teknologi Informasi & Digital'}
                        </span>
                        <span className="text-[11px] text-muted tabular-nums">
                          {isComingSoon ? 'Coming Soon' : `${fCount}× dicoba`}
                        </span>
                      </div>

                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">
                        {f.deskripsi}
                      </p>
                    </div>

                    <div className="mt-3 space-y-2.5 border-t border-line pt-2.5">
                      <div
                        className={clsx(
                          'text-[11px] font-semibold tabular-nums',
                          isComingSoon ? 'text-warn' : 'text-ok'
                        )}
                      >
                        {isComingSoon
                          ? 'Bank soal sedang disusun · Terkunci'
                          : `${f.totalSoal || 100} soal · ${f.durasiMenit} menit${f.questionCount > 0 ? ` · Bank ${f.questionCount} soal` : ''}`}
                      </div>

                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        {isComingSoon ? (
                          <Link
                            to={`/ujian/SKB/${f.id}`}
                            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-warn/30 bg-warn/10 px-3 py-1.5 text-xs font-semibold text-warn transition hover:bg-warn/15"
                          >
                            <Lock className="h-3.5 w-3.5 shrink-0" />
                            <span>Terkunci · Segera Hadir</span>
                          </Link>
                        ) : skbLocked ? (
                          <Link
                            to="/tiket"
                            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-warn/35 bg-warn/10 px-3 py-1.5 text-xs font-semibold text-warn transition hover:bg-warn/15"
                          >
                            <Lock className="h-3.5 w-3.5 shrink-0" />
                            <span>Buka (3 Tiket)</span>
                          </Link>
                        ) : (
                          <Link
                            to={`/ujian/SKB/${f.id}`}
                            className="btn-emerald min-h-[34px] flex-1 px-3 py-1.5 text-xs"
                          >
                            <Play className="h-3.5 w-3.5 shrink-0" />
                            <span>Mulai SKB</span>
                          </Link>
                        )}
                        {!isComingSoon && (
                          <button
                            type="button"
                            onClick={() => scrollToStats(f.id)}
                            className="btn-ghost min-h-[34px] shrink-0 px-2.5 py-1.5 text-xs"
                            title={`Lihat statistik ${f.nama}`}
                          >
                            <BarChart3 className="h-3.5 w-3.5 text-accent" />
                            <span>Statistik</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs">
              <span className="text-muted tabular-nums">
                Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredFormasi.length)} dari {filteredFormasi.length} formasi
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-ghost min-h-[34px] px-2.5 py-1 text-xs"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden sm:inline">Sebelumnya</span>
                </button>
                <span className="rounded-lg border border-line bg-canvas px-3 py-1.5 font-semibold text-fg tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="btn-ghost min-h-[34px] px-2.5 py-1 text-xs"
                >
                  <span className="hidden sm:inline">Berikutnya</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Statistik Khusus Formasi yang Dipilih */}
        {activeFormasiObj && (
          <div id="statistik-skb" className="scroll-mt-20 space-y-5 sm:space-y-6">
            <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <StatCard
                label={`Percobaan ${activeFormasiObj.nama}`}
                value={analysis.skbCount}
                sub={`${activeFormasiObj.totalSoal} soal · ${activeFormasiObj.durasiMenit} menit`}
                icon={BarChart3}
                tone="neutral"
              />
              <StatCard
                label="Skor Terbaik (Skala 100)"
                value={analysis.bestSkb100 != null ? analysis.bestSkb100.toFixed(1) : '—'}
                sub={analysis.bestSkb != null ? `Total ${analysis.bestSkb}/${activeFormasiObj.maxSkor}` : 'Belum ada data'}
                icon={Award}
                tone="ok"
                progress={analysis.bestSkb100 != null ? Math.round(analysis.bestSkb100) : 0}
              />
              <StatCard
                label="Rata-rata 3 Tes Terakhir"
                value={analysis.avgSkb100 != null ? `${analysis.avgSkb100}` : '—'}
                sub={analysis.skbStatus ? analysis.skbStatus.label : 'Belum ada data'}
                icon={Target}
                tone={analysis.skbStatus?.tone || 'neutral'}
                progress={analysis.avgSkb100 != null ? Math.round(analysis.avgSkb100) : 0}
              />
              <StatCard
                label="Estimasi Integrasi 40/60"
                value={analysis.integration ? analysis.integration.integrasi : '—'}
                sub={
                  analysis.integration
                    ? `SKD ${analysis.integration.skd100} + SKB ${analysis.integration.skb100}`
                    : 'Butuh min. 1 SKD & 1 SKB'
                }
                icon={CheckCircle2}
                tone="accent"
              />
            </section>

            <section className="grid gap-5 lg:grid-cols-12">
              <div className="card min-w-0 p-4 sm:p-6 lg:col-span-7">
                <div className="mb-4">
                  <h2 className="text-sm font-bold text-fg sm:text-base">
                    Grafik Progres SKB — {activeFormasiObj.nama}
                  </h2>
                  <p className="text-xs text-muted">
                    Perkembangan nilai skala 100 pada formasi yang dipilih
                  </p>
                </div>
                <SkbProgressChart data={analysis.skbProgress} />
              </div>

              <div className="card min-w-0 p-4 sm:p-6 lg:col-span-5">
                <div className="mb-4">
                  <h2 className="text-sm font-bold text-fg sm:text-base">
                    Radar Materi — {activeFormasiObj.nama}
                  </h2>
                  <p className="text-xs text-muted">
                    Persentase penguasaan per sub-materi formasi
                  </p>
                </div>
                <AbilityRadar
                  data={analysis.skbRadar}
                  emptyText={`Belum ada riwayat SKB ${activeFormasiObj.nama} untuk ditampilkan.`}
                  color="var(--color-accent)"
                />
              </div>
            </section>

            {/* Riwayat SKB Formasi Terpilih */}
            <section className="card min-w-0 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-fg sm:text-base">
                    Riwayat SKB {activeFormasiObj.nama}
                  </h2>
                  <p className="text-xs text-muted">
                    Detail hasil dan pembahasan soal khusus formasi ini.
                  </p>
                </div>
                <Badge tone="ok">{formasiAttempts.length} riwayat</Badge>
              </div>

              {formasiAttempts.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-canvas px-4 py-10 text-center text-xs text-muted">
                  {isSelectedComingSoon ? (
                    <>
                      Bank soal SKB <strong className="text-fg">{activeFormasiObj.nama}</strong> sedang disusun (<strong className="text-warn">Segera Hadir / Coming Soon</strong>).
                      <div className="mt-3">
                        <Link to="/dukungan" className="btn-ghost inline-flex border-warn/35 bg-warn/10 px-4 py-2 text-xs text-warn hover:bg-warn/15">
                          <Lock className="h-3.5 w-3.5" />
                          Request Prioritas Soal Formasi Ini
                        </Link>
                      </div>
                    </>
                  ) : (
                    <>
                      Belum ada riwayat untuk formasi <strong className="text-fg">{activeFormasiObj.nama}</strong>.
                      <div className="mt-3">
                        {skbLocked ? (
                          <Link to="/tiket" className="btn-ghost inline-flex border-warn/35 bg-warn/10 px-4 py-2 text-xs text-warn hover:bg-warn/15">
                            <Lock className="h-3.5 w-3.5" />
                            Beli Tiket untuk Mulai SKB
                          </Link>
                        ) : (
                          <Link to={`/ujian/SKB/${activeFormasiObj.id}`} className="btn-emerald inline-flex px-4 py-2 text-xs">
                            <Play className="h-3.5 w-3.5" />
                            Mulai Simulasi Pertama
                          </Link>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-xl border border-line">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-line bg-elevated text-faint">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Tanggal</th>
                        <th className="px-4 py-3 font-semibold">Skor</th>
                        <th className="px-4 py-3 font-semibold">Skala 100</th>
                        <th className="px-4 py-3 font-semibold">Benar</th>
                        <th className="hidden px-4 py-3 font-semibold sm:table-cell">Durasi</th>
                        <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {formasiAttempts.map((a) => (
                        <tr key={a.id} className="hover:bg-canvas">
                          <td className="px-4 py-3 whitespace-nowrap text-muted">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-3 w-3 text-faint" />
                              {formatDateShort(a.finishedAt)}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-bold text-fg tabular-nums">
                            {a.total} <span className="font-normal text-faint">/ {a.maxSkor}</span>
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={a.skala100 >= 75 ? 'ok' : a.skala100 >= 60 ? 'warn' : 'bad'}>
                              {a.skala100}/100
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-muted tabular-nums">
                            {a.correctCount}/{a.totalSoal}
                          </td>
                          <td className="hidden px-4 py-3 text-muted sm:table-cell">
                            {formatDurationHuman(a.durationSec)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link to={`/hasil/${a.id}`} className="btn-ghost min-h-[34px] px-3 py-1 text-xs">
                              <Eye className="h-3.5 w-3.5 text-accent" />
                              Lihat
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </AppShell>
  )
}
