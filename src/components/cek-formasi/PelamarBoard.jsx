import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Crown,
  Lock,
  Search,
  ChevronDown,
  ChevronRight,
  TrendingUp,
  Users,
  Scale,
  Calendar,
  Loader2,
  Swords,
  ArrowRight,
  Clock,
} from 'lucide-react'
import clsx from 'clsx'
import Badge from '../ui/Badge.jsx'
import { fmtDateOnly, fmtNum, getPersainganInfo } from '../../lib/cekFormasi/text.js'

const fmtOpt = (n) => (n === null || n === undefined ? '–' : `±${fmtNum(n)}`)

export default function PelamarBoard({ data, loading, isLoggedIn = true, onFilterInstansi }) {
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState('sepi') // sepi | ramai | pelamar
  const [expanded, setExpanded] = useState(() => new Set())

  const items = useMemo(() => {
    if (!data?.items?.length) return []
    const q = search.trim().toLowerCase()
    const filtered = q
      ? data.items.filter((x) => x.instansi.toLowerCase().includes(q))
      : data.items
    return [...filtered].sort((a, b) => {
      if (sortBy === 'ramai') return (b.rasio ?? -1) - (a.rasio ?? -1)
      if (sortBy === 'pelamar') return (b.pelamar ?? 0) - (a.pelamar ?? 0)
      return (a.rasio ?? 999999) - (b.rasio ?? 999999)
    })
  }, [data, search, sortBy])

  const toggle = (name) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      next.has(name) ? next.delete(name) : next.add(name)
      return next
    })

  if (loading) {
    return (
      <div className="card flex min-h-[260px] flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
        <p className="text-xs text-muted">Memuat data pelamar instansi...</p>
      </div>
    )
  }

  // Paywall untuk akun Free — dirancang rapi, lega & proporsional di layar HP maupun desktop
  if (!data || data.locked) {
    const ctaTo = isLoggedIn ? '/tiket' : '/?auth=login#auth-panel'
    return (
      <section className="card relative overflow-hidden p-4 sm:p-7">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-warn" />

        <div className="mx-auto max-w-2xl">
          {/* Header kompak & rapi di mobile */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="warn">
              <Crown className="h-3 w-3 shrink-0" />
              <span>Khusus Akun Premium</span>
            </Badge>

            {data?.instansiCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ok/25 bg-ok/10 px-2.5 py-1 text-[11px] font-semibold text-ok">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ok" />
                <span>
                  {fmtNum(data.instansiCount)} instansi
                  {data.latestDate ? ` · ${fmtDateOnly(data.latestDate)}` : ''}
                </span>
              </span>
            )}
          </div>

          <div className="mt-4 space-y-2">
            <h2 className="font-editorial text-2xl leading-snug font-semibold tracking-tight text-fg sm:text-3xl">
              Cek Jumlah Pelamar &amp; Instansi Paling Sepi
            </h2>
            <p className="text-xs leading-relaxed text-muted sm:text-sm">
              Pantau tingkat persaingan, laju pendaftar harian, serta proyeksi saat penutupan dari rilis resmi{' '}
              <strong className="font-semibold text-fg">Instagram BKN</strong> di tingkat instansi sebagai bahan strategi memilih formasi.
            </p>
          </div>

          {/* 3 poin nilai utama — tersusun rapi 1 kolom di HP, 3 kolom di desktop */}
          <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
            <div className="flex items-start gap-2.5 rounded-xl border border-line bg-canvas p-3 sm:flex-col sm:gap-1.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border badge-tone-ok">
                <Swords className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-fg">Tingkat Persaingan</div>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">
                  Status Ringan, Sedang, atau Ketat beserta persentase peluangnya.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-line bg-canvas p-3 sm:flex-col sm:gap-1.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border badge-tone-cyan">
                <TrendingUp className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-fg">Laju Harian</div>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">
                  Pantau kenaikan pelamar &amp; submit antar tanggal rilis BKN.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-line bg-canvas p-3 sm:flex-col sm:gap-1.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border badge-tone-warn">
                <Clock className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-fg">Proyeksi Penutupan</div>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">
                  Perkiraan total pelamar hingga hari terakhir pendaftaran.
                </p>
              </div>
            </div>
          </div>

          {/* Pratinjau terkunci + kotak CTA terpisah & lega (tidak bertumpuk canggung di HP) */}
          <div className="mt-5 overflow-hidden rounded-2xl border border-line-strong bg-canvas">
            <div className="relative px-3.5 pt-3.5 pb-2">
              <div className="space-y-2 blur-[4px] select-none" aria-hidden>
                {[
                  { name: 'Kementerian Contoh A', ratio: 'Ringan · 28%', tone: 'text-ok' },
                  { name: 'Badan Nasional Contoh B', ratio: 'Sedang · 11%', tone: 'text-cyan' },
                ].map((row) => (
                  <div
                    key={row.name}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 truncate font-semibold text-fg">{row.name}</span>
                    <span className={clsx('shrink-0 font-mono text-[11px] font-bold tabular-nums', row.tone)}>
                      {row.ratio}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-gradient-to-b from-canvas/30 via-canvas/55 to-canvas">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface/95 px-3 py-1 text-[11px] font-semibold text-muted shadow-xs">
                  <Lock className="h-3 w-3 text-warn" />
                  <span>Data {fmtNum(data?.instansiCount || 23)} instansi terkunci</span>
                </span>
              </div>
            </div>

            <div className="border-t border-line bg-elevated/70 p-4 text-center sm:p-5">
              <Link
                to={ctaTo}
                className="btn-primary inline-flex w-full items-center justify-center gap-2 px-5 py-3 text-xs font-bold sm:w-auto sm:text-sm"
              >
                <Crown className="h-4 w-4 shrink-0" />
                <span>{isLoggedIn ? 'Aktifkan Premium · Mulai Rp 2.000' : 'Masuk & Aktifkan Premium'}</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
              <p className="mx-auto mt-2.5 max-w-md text-[11px] leading-relaxed text-muted">
                Cukup beli paket tiket apa pun 1× — langsung membuka akses Premium selamanya + 20 Paket Latihan SKD.
              </p>
            </div>
          </div>
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header info & controls */}
      <section className="card p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold text-fg sm:text-base">
                Rekap Jumlah Pelamar per Instansi
              </h2>
              <Badge tone="ok">
                <Crown className="h-3 w-3" />
                Premium Aktif
              </Badge>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Direkap dari rilis resmi <strong className="text-fg">Instagram BKN</strong> (tingkat instansi, bukan per jabatan/formasi). Ketuk nama instansi untuk melihat formasinya, atau ketuk baris untuk riwayat per tanggal.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-1.5 text-muted">
              <Scale className="h-3.5 w-3.5 text-cyan" />
              Basis: <strong className="text-fg">{data.basisShort}</strong>
            </span>
            {data.settings?.tutup && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-1.5 text-muted">
                <Calendar className="h-3.5 w-3.5 text-ok" />
                Tutup: <strong className="text-fg">{fmtDateOnly(data.settings.tutup)}</strong>
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama instansi..."
              className="input min-h-[40px] py-2 pl-10 text-xs sm:text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-elevated p-1 text-[11px] sm:flex sm:shrink-0 sm:text-xs">
            {[
              { id: 'sepi', label: 'Paling Sepi', short: 'Sepi' },
              { id: 'ramai', label: 'Paling Ketat', short: 'Ketat' },
              { id: 'pelamar', label: 'Terbanyak', short: 'Terbanyak' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSortBy(s.id)}
                className={clsx(
                  'cursor-pointer rounded-lg px-2.5 py-1.5 text-center font-semibold whitespace-nowrap transition sm:px-3',
                  sortBy === s.id
                    ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                    : 'text-muted hover:text-fg'
                )}
              >
                <span className="sm:hidden">{s.short}</span>
                <span className="hidden sm:inline">{s.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Daftar Mobile (Card) + Tabel Desktop */}
      <section className="card overflow-hidden">
        {items.length === 0 ? (
          <div className="p-10 text-center text-xs text-muted">
            <Users className="mx-auto mb-2 h-8 w-8 text-faint" />
            {data.items?.length ? 'Tidak ada instansi yang cocok dengan pencarian.' : 'Belum ada data rekap pelamar yang diinput oleh admin.'}
          </div>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="divide-y divide-line md:hidden">
              {items.map((st) => {
                const isOpen = expanded.has(st.instansi)
                const info = getPersainganInfo(st.rasio)
                const rasioTone = info?.tone || 'neutral'
                return (
                  <div key={st.instansi} className="p-3.5">
                    <div
                      onClick={() => toggle(st.instansi)}
                      className="cursor-pointer space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-start gap-1.5">
                          {isOpen ? (
                            <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                          ) : (
                            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onFilterInstansi(st.instansi)
                            }}
                            className="cursor-pointer text-left text-xs leading-snug font-bold text-fg hover:text-accent hover:underline"
                          >
                            {st.instansi}
                          </button>
                        </div>
                        <Badge tone={rasioTone} className="shrink-0 whitespace-nowrap">
                          {info ? info.compact : '-'}
                          {st.basisFallback ? ' *' : ''}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-canvas px-3 py-2 text-[11px] tabular-nums">
                        <div>
                          <div className="text-[10px] text-faint">Pelamar</div>
                          <div className="font-bold text-fg">{fmtNum(st.pelamar)}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-faint">Submit</div>
                          <div className="font-semibold text-muted">
                            {st.submit === null ? '–' : fmtNum(st.submit)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-faint">Kebutuhan</div>
                          <div className="font-semibold text-fg">{fmtNum(st.kebutuhan)}</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted tabular-nums">
                        <span>
                          Laju/hari:{' '}
                          <strong className="text-fg">
                            {st.rate?.pelamar != null ? `+${fmtNum(Math.round(st.rate.pelamar))}` : '–'}
                          </strong>
                        </span>
                        <span>
                          {st.history?.length || 1}× rekap · {fmtDateOnly(st.latest?.tanggal)}
                        </span>
                      </div>
                    </div>

                    {isOpen && (st.history || []).length > 0 && (
                      <div className="mt-2.5 space-y-1.5 border-t border-line/70 pt-2.5">
                        {st.history
                          .slice()
                          .reverse()
                          .map((h) => (
                            <div
                              key={h.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-canvas px-2.5 py-1.5 text-[11px] text-muted tabular-nums"
                            >
                              <span className="truncate">
                                {fmtDateOnly(h.tanggal)}
                                {h.jam ? ` · ${h.jam}` : ''}
                              </span>
                              <span className="shrink-0 font-semibold text-fg">
                                {fmtNum(h.pelamar)} / {h.submit === null || h.submit === undefined ? '–' : fmtNum(h.submit)}
                              </span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-elevated text-[11px] text-faint uppercase">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Instansi</th>
                    <th className="px-3 py-3 text-right font-semibold">Pelamar / Submit</th>
                    <th className="px-3 py-3 text-right font-semibold">Kebutuhan</th>
                    <th className="px-3 py-3 text-right font-semibold">Persaingan</th>
                    <th className="px-3 py-3 text-right font-semibold">Laju/hari</th>
                    <th className="hidden px-3 py-3 text-right font-semibold lg:table-cell">Perkiraan Tutup</th>
                    <th className="px-4 py-3 text-right font-semibold">Rekap</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/80">
                  {items.map((st) => {
                    const isOpen = expanded.has(st.instansi)
                    const info = getPersainganInfo(st.rasio)
                    const rasioTone = info?.tone || 'neutral'
                    return (
                      <Fragment key={st.instansi}>
                        <tr
                          onClick={() => toggle(st.instansi)}
                          className="cursor-pointer transition hover:bg-canvas"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              {isOpen ? (
                                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-accent" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-faint" />
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onFilterInstansi(st.instansi)
                                }}
                                className="cursor-pointer text-left font-semibold text-fg transition hover:text-accent hover:underline"
                              >
                                {st.instansi}
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                            <span className="font-bold text-fg">{fmtNum(st.pelamar)}</span>
                            <span className="text-faint"> / {st.submit === null ? '–' : fmtNum(st.submit)}</span>
                          </td>
                          <td className="px-3 py-3 text-right text-muted tabular-nums">
                            {fmtNum(st.kebutuhan)}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                            <Badge tone={rasioTone} title={info?.desc || ''}>
                              {info ? info.compact : '-'}
                              {st.basisFallback ? ' *' : ''}
                            </Badge>
                          </td>
                          <td className="px-3 py-3 text-right text-muted tabular-nums">
                            {st.rate?.pelamar != null ? `+${fmtNum(Math.round(st.rate.pelamar))}` : '–'}
                          </td>
                          <td className="hidden px-3 py-3 text-right text-muted tabular-nums lg:table-cell">
                            {fmtOpt(st.tutup?.pelamar)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap text-muted tabular-nums">
                            {st.history?.length || 1}× · {fmtDateOnly(st.latest?.tanggal)}
                          </td>
                        </tr>
                        {isOpen &&
                          (st.history || [])
                            .slice()
                            .reverse()
                            .map((h) => (
                              <tr key={h.id} className="bg-canvas text-[11px] text-muted">
                                <td className="py-2 pr-4 pl-10">
                                  {fmtDateOnly(h.tanggal)}
                                  {h.jam ? ` · ${h.jam}` : ''}
                                  {h.sumber ? <span className="text-faint"> · {h.sumber}</span> : null}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums">
                                  {fmtNum(h.pelamar)} / {h.submit === null || h.submit === undefined ? '–' : fmtNum(h.submit)}
                                </td>
                                <td colSpan={5} className="px-3 py-2" />
                              </tr>
                            ))}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="border-t border-line bg-canvas px-4 py-3 text-[11px] leading-relaxed text-faint">
          <TrendingUp className="mr-1 inline h-3.5 w-3.5 text-ok" />
          Sumber data: rekap rilis resmi <strong className="text-muted">Instagram BKN</strong> (tingkat instansi, bukan per jabatan/formasi). Persentase peluang dihitung dari (total kuota instansi ÷ jumlah pelamar instansi) × 100%: <strong>Ringan</strong> (peluang ≥ 20%), <strong>Sedang</strong> (5%–19%), dan <strong>Ketat</strong> (&lt; 5%). Laju &amp; perkiraan saat tutup otomatis muncul bila tersedia minimal 2 rekap berselang ≥ 6 jam.
          {data.missing?.length > 0 && (
            <span className="mt-1 block">
              Belum ada rekap: {data.missing.join(', ')}.
            </span>
          )}
        </div>
      </section>
    </div>
  )
}
