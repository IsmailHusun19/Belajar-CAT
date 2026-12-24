import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  X,
  GitCompareArrows,
  Trophy,
  Lock,
  Trash2,
  Users,
  Wallet,
  Swords,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Sparkles,
} from 'lucide-react'
import clsx from 'clsx'
import Badge from '../ui/Badge.jsx'
import { fmtGaji, fmtGajiShort, fmtNum, fmtUsia, getPersainganInfo } from '../../lib/cekFormasi/text.js'

const DETAIL_ROWS = [
  { label: 'Instansi', get: (r) => r.instansi },
  { label: 'Provinsi', get: (r) => r.provinsi },
  { label: 'Lokasi Penempatan', get: (r) => r.lokasi_formasi },
  { label: 'Jenis Formasi', get: (r) => r.jenis_formasi },
  { label: 'Estimasi Gaji', get: (r) => fmtGaji(r.gaji_min, r.gaji_max), best: (r) => r.gaji_max ?? 0 },
  { label: 'Rentang Usia', get: (r) => fmtUsia(r.usia_min, r.usia_max), best: (r) => r.usia_max ?? 0 },
  { label: 'Wajib STR', get: (r) => (r.is_butuh_str ? 'Ya (Wajib)' : 'Tidak') },
  { label: 'Syarat Dokumen', get: (r) => `${fmtNum(r.persyaratan_count ?? 0)} dokumen` },
  { label: 'Kualifikasi Pendidikan', get: (r) => r.nama_pendidikan, long: true },
  { label: 'Deskripsi Pekerjaan', get: (r) => r.jobdesc, long: true },
]

function chancePctFromRasio(rasio) {
  if (rasio === null || rasio === undefined || !Number.isFinite(Number(rasio))) return null
  const x = Number(rasio)
  if (x <= 0) return 100
  return Math.min(100, (1 / x) * 100)
}

export default function FormasiCompareTab({
  rows,
  isPremium,
  isLoggedIn = true,
  hasPelamar,
  remove,
  clear,
  onOpen,
}) {
  const [focusMetric, setFocusMetric] = useState('ALL') // ALL | PELUANG | KUOTA | GAJI
  const [onlyDiff, setOnlyDiff] = useState(false)
  const [expandLong, setExpandLong] = useState(false)

  const summary = useMemo(() => {
    if (!rows.length) return {}
    const maxKuota = Math.max(0, ...rows.map((r) => Number(r.jumlah || 0)))
    const maxGaji = Math.max(0, ...rows.map((r) => Number(r.gaji_max || 0)))
    const kuotaVals = new Set(rows.map((r) => Number(r.jumlah || 0)))
    const gajiVals = new Set(rows.map((r) => Number(r.gaji_max || 0)))

    const validRasioRows =
      isPremium && hasPelamar
        ? rows.filter((r) => r.rasio_instansi !== null && r.rasio_instansi !== undefined)
        : []
    const rasioVals = new Set(validRasioRows.map((r) => Number(r.rasio_instansi)))
    const bestRasio =
      validRasioRows.length > 0 && (rows.length === 1 || rasioVals.size > 1)
        ? Math.min(...validRasioRows.map((r) => Number(r.rasio_instansi)))
        : null

    const bestKuotaRow = maxKuota > 0 && kuotaVals.size > 1 ? rows.find((r) => Number(r.jumlah || 0) === maxKuota) : null
    const bestGajiRow = maxGaji > 0 && gajiVals.size > 1 ? rows.find((r) => Number(r.gaji_max || 0) === maxGaji) : null
    const bestPeluangRow =
      bestRasio !== null && validRasioRows.length > 1
        ? validRasioRows.find((r) => Number(r.rasio_instansi) === bestRasio)
        : null

    return {
      maxKuota,
      maxGaji,
      bestKuota: maxKuota > 0 && kuotaVals.size > 1 ? maxKuota : null,
      bestGaji: maxGaji > 0 && gajiVals.size > 1 ? maxGaji : null,
      bestRasio: validRasioRows.length > 1 && rasioVals.size > 1 ? bestRasio : null,
      bestKuotaRow,
      bestGajiRow,
      bestPeluangRow,
    }
  }, [rows, isPremium, hasPelamar])

  if (!rows.length) {
    return (
      <div className="card flex min-h-[260px] flex-col items-center justify-center gap-2 p-8 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-elevated text-accent">
          <GitCompareArrows className="h-6 w-6" />
        </span>
        <p className="mt-1 text-sm font-bold text-fg">Belum ada formasi untuk dibandingkan</p>
        <p className="max-w-sm text-xs text-muted">
          Klik tombol ikon bandingkan pada kartu formasi (maksimal 4 formasi) untuk melihat perbandingan visual secara berdampingan.
        </p>
      </div>
    )
  }

  const pelamarDetailRows = hasPelamar
    ? [
        {
          label: 'Pelamar / Submit Instansi',
          premiumOnly: true,
          get: (r) =>
            r.pelamar_instansi == null
              ? 'Belum ada data'
              : `${fmtNum(r.pelamar_instansi)} / ${r.submit_instansi == null ? '–' : fmtNum(r.submit_instansi)}`,
        },
        {
          label: 'Tingkat Persaingan',
          premiumOnly: true,
          get: (r) => {
            const info = getPersainganInfo(r.rasio_instansi)
            return info ? info.desc : 'Belum ada data'
          },
          bestLow: (r) => r.rasio_instansi ?? null,
        },
      ]
    : []

  const allDetailRows = [...pelamarDetailRows, ...DETAIL_ROWS]
  const visibleDetailRows =
    onlyDiff && rows.length > 1
      ? allDetailRows.filter((row) => {
          if (row.premiumOnly && !isPremium) return true
          const vals = new Set(rows.map((r) => String(row.get(r) || '-')))
          return vals.size > 1
        })
      : allDetailRows

  const cardColsClass =
    rows.length === 1
      ? 'grid-cols-1 max-w-md'
      : rows.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : rows.length === 3
          ? 'grid-cols-1 md:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'

  return (
    <div className="space-y-4">
      {/* 1. Toolbar Interaktif & Fokus Sorotan */}
      <section className="card p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-fg">
              <GitCompareArrows className="h-4 w-4 text-accent" />
              Perbandingan {rows.length} Formasi
            </span>
            <Badge tone="neutral">Maks. 4 formasi</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {rows.length > 1 && (
              <div className="flex items-center gap-1 rounded-xl border border-line bg-elevated p-1 text-[11px]">
                {[
                  { id: 'ALL', label: 'Semua' },
                  ...(hasPelamar ? [{ id: 'PELUANG', label: 'Peluang' }] : []),
                  { id: 'KUOTA', label: 'Kuota' },
                  { id: 'GAJI', label: 'Gaji' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFocusMetric(f.id)}
                    className={clsx(
                      'cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition',
                      focusMetric === f.id
                        ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                        : 'text-muted hover:text-fg'
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={clear}
              className="btn-quiet min-h-[34px] px-3 py-1 text-xs text-bad hover:bg-bad/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Kosongkan
            </button>
          </div>
        </div>

        {/* Ringkasan Cepat Pemenang (Sekilas Langsung Paham!) */}
        {rows.length > 1 && (summary.bestPeluangRow || summary.bestKuotaRow || summary.bestGajiRow) && (
          <div className="mt-4 grid gap-2.5 border-t border-line pt-4 sm:grid-cols-3">
            {hasPelamar && (
              <div className="flex items-center gap-2.5 rounded-xl border border-ok/25 bg-ok/8 px-3 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-ok/30 bg-surface text-ok">
                  <Swords className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold tracking-wide text-ok uppercase">Peluang Terbesar</div>
                  {isPremium ? (
                    summary.bestPeluangRow ? (
                      <div className="truncate text-xs font-bold text-fg">
                        {summary.bestPeluangRow.nama_jabatan}{' '}
                        <span className="font-mono text-ok">
                          ({getPersainganInfo(summary.bestPeluangRow.rasio_instansi)?.pctLabel})
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs text-muted">Sama / belum ada data</div>
                    )
                  ) : (
                    <Link to={isLoggedIn ? '/tiket' : '/?auth=login#auth-panel'} className="text-xs font-semibold text-warn hover:underline">
                      Aktifkan Premium →
                    </Link>
                  )}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2.5 rounded-xl border border-cyan/25 bg-cyan/8 px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan/30 bg-surface text-cyan">
                <Users className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold tracking-wide text-cyan uppercase">Kuota Terbanyak</div>
                {summary.bestKuotaRow ? (
                  <div className="truncate text-xs font-bold text-fg">
                    {summary.bestKuotaRow.nama_jabatan}{' '}
                    <span className="font-mono text-cyan">({fmtNum(summary.bestKuotaRow.jumlah)})</span>
                  </div>
                ) : (
                  <div className="text-xs text-muted">Kuota sama rata</div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-xl border border-accent/25 bg-accent-soft/50 px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent/30 bg-surface text-accent">
                <Wallet className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold tracking-wide text-accent uppercase">Gaji Tertinggi</div>
                {summary.bestGajiRow ? (
                  <div className="truncate text-xs font-bold text-fg">
                    {summary.bestGajiRow.nama_jabatan}{' '}
                    <span className="font-mono text-accent">({fmtGajiShort(summary.bestGajiRow.gaji_max)})</span>
                  </div>
                ) : (
                  <div className="text-xs text-muted">Gaji sama / tidak dicantumkan</div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. Kartu Perbandingan Visual Berdampingan (Progress Bars) */}
      <section className={clsx('grid gap-3.5', cardColsClass)}>
        {rows.map((r) => {
          const info = getPersainganInfo(r.rasio_instansi)
          const chancePct = chancePctFromRasio(r.rasio_instansi)
          const kuotaNum = Number(r.jumlah || 0)
          const gajiNum = Number(r.gaji_max || 0)
          const kuotaBar = summary.maxKuota > 0 ? Math.max(8, Math.round((kuotaNum / summary.maxKuota) * 100)) : 0
          const gajiBar = summary.maxGaji > 0 ? Math.max(8, Math.round((gajiNum / summary.maxGaji) * 100)) : 0

          const winsPeluang = summary.bestRasio !== null && Number(r.rasio_instansi) === summary.bestRasio
          const winsKuota = summary.bestKuota !== null && kuotaNum === summary.bestKuota
          const winsGaji = summary.bestGaji !== null && gajiNum === summary.bestGaji

          const isHighlighted =
            (focusMetric === 'PELUANG' && winsPeluang) ||
            (focusMetric === 'KUOTA' && winsKuota) ||
            (focusMetric === 'GAJI' && winsGaji)

          const peluangBarColor =
            info?.tone === 'ok'
              ? 'bg-ok'
              : info?.tone === 'cyan'
                ? 'bg-cyan'
                : info?.tone === 'warn'
                  ? 'bg-warn'
                  : 'bg-bad'

          return (
            <article
              key={r.uid}
              className={clsx(
                'card flex min-w-0 flex-col justify-between p-4 transition',
                isHighlighted && 'border-accent bg-accent-soft/20 ring-1 ring-accent/35'
              )}
            >
              <div>
                {/* Header Kartu */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onOpen(r.uid)}
                      className="cursor-pointer text-left text-sm leading-snug font-bold text-fg transition hover:text-accent hover:underline"
                    >
                      {r.nama_jabatan}
                    </button>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-cyan" title={r.instansi}>
                      {r.instansi}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(r.uid)}
                    aria-label="Keluarkan dari perbandingan"
                    className="shrink-0 cursor-pointer rounded-lg p-1 text-faint transition hover:bg-hover hover:text-fg"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Winner Tags */}
                {(winsPeluang || winsKuota || winsGaji) && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {winsPeluang && (
                      <Badge tone="ok" className="text-[10px]">
                        <Trophy className="h-3 w-3" />
                        Peluang Terbesar
                      </Badge>
                    )}
                    {winsKuota && (
                      <Badge tone="cyan" className="text-[10px]">
                        <Trophy className="h-3 w-3" />
                        Kuota Terbanyak
                      </Badge>
                    )}
                    {winsGaji && (
                      <Badge tone="accent" className="text-[10px]">
                        <Trophy className="h-3 w-3" />
                        Gaji Tertinggi
                      </Badge>
                    )}
                  </div>
                )}

                {/* 3 Bar Visual Perbandingan */}
                <div className="mt-4 space-y-3 border-t border-line pt-3.5 text-xs">
                  {/* Metric 1: Peluang Persaingan */}
                  {hasPelamar && (
                    <div
                      className={clsx(
                        'rounded-xl border p-2.5 transition',
                        focusMetric === 'PELUANG' ? 'border-accent/40 bg-canvas' : 'border-line bg-canvas/70'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-muted">
                          <Swords className="h-3 w-3 text-faint" />
                          Persaingan
                        </span>
                        {isPremium ? (
                          info ? (
                            <Badge tone={info.tone} className="text-[10px]">
                              {info.compact}
                            </Badge>
                          ) : (
                            <span className="text-[11px] text-faint">Belum ada data</span>
                          )
                        ) : (
                          <Link
                            to={isLoggedIn ? '/tiket' : '/?auth=login#auth-panel'}
                            className="inline-flex items-center gap-1 rounded-md border border-warn/35 bg-warn/10 px-2 py-0.5 text-[10px] font-semibold text-warn hover:bg-warn/15"
                          >
                            <Lock className="h-2.5 w-2.5" />
                            Premium
                          </Link>
                        )}
                      </div>
                      {isPremium && chancePct !== null && (
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-elevated">
                          <div
                            className={clsx('h-full rounded-full transition-all duration-500', peluangBarColor)}
                            style={{ width: `${Math.max(4, Math.round(chancePct))}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Metric 2: Kuota */}
                  <div
                    className={clsx(
                      'rounded-xl border p-2.5 transition',
                      focusMetric === 'KUOTA' ? 'border-cyan/40 bg-canvas' : 'border-line bg-canvas/70'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-muted">
                        <Users className="h-3 w-3 text-faint" />
                        Kuota Kursi
                      </span>
                      <span className="font-mono font-bold text-fg tabular-nums">
                        {fmtNum(kuotaNum)} <span className="font-sans text-[10px] font-normal text-faint">org</span>
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-elevated">
                      <div
                        className="h-full rounded-full bg-cyan transition-all duration-500"
                        style={{ width: `${kuotaBar}%` }}
                      />
                    </div>
                  </div>

                  {/* Metric 3: Estimasi Gaji */}
                  <div
                    className={clsx(
                      'rounded-xl border p-2.5 transition',
                      focusMetric === 'GAJI' ? 'border-accent/40 bg-canvas' : 'border-line bg-canvas/70'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-muted">
                        <Wallet className="h-3 w-3 text-faint" />
                        Gaji Maks
                      </span>
                      <span className="font-mono font-bold text-fg tabular-nums">
                        {gajiNum > 0 ? fmtGajiShort(gajiNum) : '—'}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-elevated">
                      <div
                        className="h-full rounded-full bg-accent transition-all duration-500"
                        style={{ width: `${gajiBar}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpen(r.uid)}
                className="btn-ghost mt-4 min-h-[36px] w-full py-1.5 text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5 text-accent" />
                Lihat Detail Formasi
              </button>
            </article>
          )
        })}
      </section>

      {/* 3. Tabel Detail Perbandingan Interaktif */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2 text-xs font-bold text-fg">
            <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
            <span>Rincian Administrasi &amp; Syarat</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {rows.length > 1 && (
              <button
                type="button"
                onClick={() => setOnlyDiff((v) => !v)}
                className={clsx(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition',
                  onlyDiff
                    ? 'border-accent/40 bg-accent-soft text-accent'
                    : 'border-line-strong bg-surface text-muted hover:text-fg'
                )}
              >
                <Sparkles className="h-3 w-3" />
                {onlyDiff ? 'Menampilkan Perbedaan Saja' : 'Hanya yang Berbeda'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setExpandLong((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:text-fg"
            >
              {expandLong ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              {expandLong ? 'Ringkas Teks' : 'Perluas Teks'}
            </button>
          </div>
        </div>

        {visibleDetailRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">
            Semua rincian administrasi pada formasi yang dibandingkan bernilai sama.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-elevated">
                  <th className="sticky left-0 z-10 w-44 bg-elevated px-4 py-3 font-semibold text-faint">
                    Aspek
                  </th>
                  {rows.map((r) => (
                    <th key={r.uid} className="min-w-[200px] px-4 py-3 font-bold text-fg">
                      <span className="line-clamp-1">{r.nama_jabatan}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/80">
                {visibleDetailRows.map((row) => {
                  const bests = row.best && rows.length > 1 ? rows.map(row.best) : []
                  const best = bests.length > 1 && new Set(bests).size > 1 ? Math.max(...bests) : null
                  const lows =
                    row.bestLow && isPremium
                      ? rows.map(row.bestLow).filter((v) => v !== null && v !== undefined)
                      : []
                  const low = lows.length > 1 && new Set(lows).size > 1 ? Math.min(...lows) : null

                  return (
                    <tr key={row.label} className="align-top transition hover:bg-canvas/50">
                      <th className="sticky left-0 z-10 bg-surface px-4 py-3 font-semibold text-muted">
                        {row.label}
                      </th>
                      {rows.map((r) => {
                        if (row.premiumOnly && !isPremium) {
                          return (
                            <td key={r.uid} className="px-4 py-3">
                              <Link
                                to={isLoggedIn ? '/tiket' : '/?auth=login#auth-panel'}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-warn/35 bg-warn/10 px-2.5 py-1 text-[11px] font-semibold text-warn hover:bg-warn/15"
                              >
                                <Lock className="h-3 w-3" />
                                Khusus Premium
                              </Link>
                            </td>
                          )
                        }
                        const isBest =
                          (best !== null && best > 0 && row.best(r) === best) ||
                          (low !== null && row.bestLow(r) === low)
                        return (
                          <td
                            key={r.uid}
                            className={clsx(
                              'px-4 py-3 leading-relaxed text-fg',
                              row.long && 'max-w-[280px] whitespace-pre-line text-muted',
                              isBest && 'bg-ok/8'
                            )}
                          >
                            <div className={clsx(row.long && !expandLong && 'line-clamp-3')}>
                              {row.get(r) || '-'}
                            </div>
                            {isBest && (
                              <div className="mt-1">
                                <Badge tone="ok" className="text-[10px]">
                                  <Trophy className="h-3 w-3" />
                                  {row.bestLow ? 'Peluang terbesar' : 'Tertinggi'}
                                </Badge>
                              </div>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
