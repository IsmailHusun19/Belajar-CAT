import { useEffect, useMemo, useState } from 'react'
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Megaphone,
  ClipboardList,
  MonitorCheck,
  FileWarning,
  ShieldCheck,
  BookOpenCheck,
  Award,
  FolderCheck,
  Sparkles,
} from 'lucide-react'
import clsx from 'clsx'
import Badge from './Badge.jsx'

/**
 * Jadwal Resmi Seleksi CPNS 2026–2027 (WIB / UTC+7).
 * start: mulai pukul 00:00:00 WIB, end: berakhir pukul 23:59:59 WIB.
 */
const CPNS_STAGES = [
  {
    id: 'pengumuman',
    no: 1,
    title: 'Pengumuman Lowongan',
    dateLabel: '25 Nov – 9 Des 2026',
    start: '2026-11-25T00:00:00+07:00',
    end: '2026-12-09T23:59:59+07:00',
    icon: Megaphone,
  },
  {
    id: 'pendaftaran',
    no: 2,
    title: 'Pendaftaran',
    dateLabel: '27 Nov – 27 Des 2026',
    start: '2026-11-27T00:00:00+07:00',
    end: '2026-12-27T23:59:59+07:00',
    icon: ClipboardList,
    keyMilestone: true,
  },
  {
    id: 'hasil-admin',
    no: 3,
    title: 'Pengumuman Hasil Seleksi Administrasi',
    dateLabel: '5 – 8 Jan 2027',
    start: '2027-01-05T00:00:00+07:00',
    end: '2027-01-08T23:59:59+07:00',
    icon: MonitorCheck,
  },
  {
    id: 'sanggah-admin',
    no: 4,
    title: 'Masa Sanggah Administrasi',
    dateLabel: '9 – 11 Jan 2027',
    start: '2027-01-09T00:00:00+07:00',
    end: '2027-01-11T23:59:59+07:00',
    icon: FileWarning,
  },
  {
    id: 'pasca-sanggah-admin',
    no: 5,
    title: 'Pengumuman Pasca Sanggah Administrasi',
    dateLabel: '14 – 16 Jan 2027',
    start: '2027-01-14T00:00:00+07:00',
    end: '2027-01-16T23:59:59+07:00',
    icon: Megaphone,
  },
  {
    id: 'jadwal-skd',
    no: 6,
    title: 'Pengumuman Jadwal SKD/Selkom',
    dateLabel: '27 Jan – 1 Feb 2027',
    start: '2027-01-27T00:00:00+07:00',
    end: '2027-02-01T23:59:59+07:00',
    icon: CalendarClock,
  },
  {
    id: 'skd',
    no: 7,
    title: 'Pelaksanaan SKD/Selkom',
    dateLabel: '2 – 21 Feb 2027',
    start: '2027-02-02T00:00:00+07:00',
    end: '2027-02-21T23:59:59+07:00',
    icon: BookOpenCheck,
    keyMilestone: true,
    shortLabel: 'Ujian SKD',
  },
  {
    id: 'hasil-skd',
    no: 8,
    title: 'Pengumuman Hasil SKD/Selkom',
    dateLabel: '1 – 7 Mar 2027',
    start: '2027-03-01T00:00:00+07:00',
    end: '2027-03-07T23:59:59+07:00',
    icon: MonitorCheck,
  },
  {
    id: 'jadwal-skb',
    no: 9,
    title: 'Pengumuman Jadwal SKB/SKT/SKTT',
    dateLabel: '24 – 29 Mar 2027',
    start: '2027-03-24T00:00:00+07:00',
    end: '2027-03-29T23:59:59+07:00',
    icon: CalendarClock,
  },
  {
    id: 'skb-cat',
    no: 10,
    title: 'Pelaksanaan SKB CAT/SKT CAT/SKTT CAT Metode CAT',
    dateLabel: '30 Mar – 6 Apr 2027',
    start: '2027-03-30T00:00:00+07:00',
    end: '2027-04-06T23:59:59+07:00',
    icon: ShieldCheck,
    keyMilestone: true,
    shortLabel: 'SKB CAT',
  },
  {
    id: 'skb-non-cat',
    no: 11,
    title: 'Pelaksanaan SKB Tambahan/SKT non CAT/SKTT non CAT',
    dateLabel: '3 – 12 Apr 2027',
    start: '2027-04-03T00:00:00+07:00',
    end: '2027-04-12T23:59:59+07:00',
    icon: MonitorCheck,
  },
  {
    id: 'pra-sanggah-akhir',
    no: 12,
    title: 'Pengumuman Pra Sanggah Hasil Integrasi Akhir',
    dateLabel: '15 – 20 Apr 2027',
    start: '2027-04-15T00:00:00+07:00',
    end: '2027-04-20T23:59:59+07:00',
    icon: Megaphone,
  },
  {
    id: 'sanggah-akhir',
    no: 13,
    title: 'Masa Sanggah Hasil Integrasi Akhir',
    dateLabel: '21 – 23 Apr 2027',
    start: '2027-04-21T00:00:00+07:00',
    end: '2027-04-23T23:59:59+07:00',
    icon: FileWarning,
  },
  {
    id: 'pasca-sanggah-akhir',
    no: 14,
    title: 'Pengumuman Pasca Sanggah Hasil Integrasi Akhir',
    dateLabel: '29 Apr – 2 Mei 2027',
    start: '2027-04-29T00:00:00+07:00',
    end: '2027-05-02T23:59:59+07:00',
    icon: Award,
  },
  {
    id: 'drh',
    no: 15,
    title: 'Pengisian DRH',
    dateLabel: '3 – 17 Mei 2027',
    start: '2027-05-03T00:00:00+07:00',
    end: '2027-05-17T23:59:59+07:00',
    icon: FolderCheck,
  },
]

function splitCountdown(ms) {
  const safe = Math.max(0, ms)
  const totalSec = Math.floor(safe / 1000)
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  return { days, hours, mins, secs }
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

export default function CpnsTimelineCountdown() {
  const [now, setNow] = useState(() => Date.now())
  const [expanded, setExpanded] = useState(false)
  const [pinnedId, setPinnedId] = useState(null)

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const enriched = useMemo(() => {
    return CPNS_STAGES.map((s) => {
      const startMs = Date.parse(s.start)
      const endMs = Date.parse(s.end)
      let status = 'upcoming'
      if (now > endMs) status = 'done'
      else if (now >= startMs && now <= endMs) status = 'active'
      const daysUntilStart = Math.ceil((startMs - now) / 86400000)
      const daysLeft = Math.max(0, Math.ceil((endMs - now) / 86400000))
      return { ...s, startMs, endMs, status, daysUntilStart, daysLeft }
    })
  }, [now])

  const defaultFocus = useMemo(() => {
    const active = enriched.find((s) => s.status === 'active')
    if (active) return active
    const next = enriched.find((s) => s.status === 'upcoming')
    if (next) return next
    return enriched[enriched.length - 1]
  }, [enriched])

  const focusStage = useMemo(() => {
    if (!pinnedId) return defaultFocus
    return enriched.find((s) => s.id === pinnedId) || defaultFocus
  }, [pinnedId, enriched, defaultFocus])

  const doneCount = enriched.filter((s) => s.status === 'done').length
  const progressPct = Math.round(((doneCount + (enriched.some((s) => s.status === 'active') ? 0.5 : 0)) / enriched.length) * 100)

  const targetMs =
    focusStage.status === 'active'
      ? focusStage.endMs
      : focusStage.status === 'upcoming'
        ? focusStage.startMs
        : focusStage.endMs
  const cd = splitCountdown(targetMs - now)

  const skdStage = enriched.find((s) => s.id === 'skd')
  const skbStage = enriched.find((s) => s.id === 'skb-cat')

  return (
    <section className="card relative overflow-hidden p-4 sm:p-5">
      <div className="absolute inset-x-0 top-0 h-[3px] bg-accent" />

      {/* Header + Live Countdown */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="label text-accent">Timeline Seleksi CPNS 2026–2027</span>
            {focusStage.status === 'active' ? (
              <Badge tone="warn">
                <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-warn" />
                Sedang Berlangsung
              </Badge>
            ) : focusStage.status === 'upcoming' ? (
              <Badge tone="cyan">
                <Clock className="h-3 w-3" />
                Tahap Berikutnya
              </Badge>
            ) : (
              <Badge tone="ok">
                <CheckCircle2 className="h-3 w-3" />
                Selesai
              </Badge>
            )}
            {pinnedId && pinnedId !== defaultFocus.id && (
              <button
                type="button"
                onClick={() => setPinnedId(null)}
                className="cursor-pointer text-[11px] font-semibold text-accent hover:underline"
              >
                Kembali ke tahap aktif
              </button>
            )}
          </div>

          <h2 className="text-base font-extrabold text-fg sm:text-lg">
            {focusStage.no}. {focusStage.title}
          </h2>

          <p className="text-xs text-muted">
            Jadwal: <strong className="text-fg">{focusStage.dateLabel}</strong>
            {' · '}
            {focusStage.status === 'active'
              ? 'Hitung mundur penutupan tahap ini (WIB)'
              : focusStage.status === 'upcoming'
                ? 'Hitung mundur menuju dimulainya tahap ini (WIB)'
                : 'Tahap ini telah berakhir'}
          </p>
        </div>

        {/* 4 Kotak Countdown Live (Hari : Jam : Menit : Detik) */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-2.5">
          {focusStage.status !== 'done' ? (
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
              {[
                { val: String(cd.days), unit: 'Hari' },
                { val: pad2(cd.hours), unit: 'Jam' },
                { val: pad2(cd.mins), unit: 'Menit' },
                { val: pad2(cd.secs), unit: 'Detik' },
              ].map((b) => (
                <div
                  key={b.unit}
                  className="flex min-w-[58px] flex-col items-center justify-center rounded-xl border border-line-strong bg-canvas px-2.5 py-2 sm:min-w-[66px]"
                >
                  <span className="font-mono text-lg leading-none font-extrabold text-fg tabular-nums sm:text-xl">
                    {b.val}
                  </span>
                  <span className="mt-1 text-[10px] font-semibold tracking-wide text-faint uppercase">
                    {b.unit}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-ok/30 bg-ok/10 px-4 py-2.5 text-xs font-bold text-ok">
              Tahap telah selesai dilaksanakan
            </div>
          )}
        </div>
      </div>

      {/* Bar Progress & Milestone Cepat (Menuju SKD & SKB) + Tombol Lihat Semua */}
      <div className="mt-4 flex flex-col justify-between gap-3 border-t border-line pt-3.5 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {skdStage && skdStage.status === 'upcoming' && (
            <button
              type="button"
              onClick={() => setPinnedId(skdStage.id)}
              className={clsx(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition',
                focusStage.id === skdStage.id
                  ? 'border-cyan/50 bg-cyan/15 text-cyan'
                  : 'border-line bg-canvas text-muted hover:border-cyan/40 hover:text-fg'
              )}
            >
              <Sparkles className="h-3 w-3 text-cyan" />
              <span>Ujian SKD:</span>
              <strong className="font-mono text-cyan tabular-nums">H-{skdStage.daysUntilStart}</strong>
            </button>
          )}
          {skbStage && skbStage.status === 'upcoming' && (
            <button
              type="button"
              onClick={() => setPinnedId(skbStage.id)}
              className={clsx(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition',
                focusStage.id === skbStage.id
                  ? 'border-accent/50 bg-accent-soft text-accent'
                  : 'border-line bg-canvas text-muted hover:border-accent/40 hover:text-fg'
              )}
            >
              <ShieldCheck className="h-3 w-3 text-accent" />
              <span>SKB CAT:</span>
              <strong className="font-mono text-accent tabular-nums">H-{skbStage.daysUntilStart}</strong>
            </button>
          )}
          <span className="text-[11px] text-faint tabular-nums">
            Progres tahapan: <strong className="text-muted">{doneCount}/{enriched.length} selesai</strong> ({progressPct}%)
          </span>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="btn-ghost min-h-[34px] shrink-0 self-start px-3 py-1.5 text-xs sm:self-auto"
        >
          <CalendarClock className="h-3.5 w-3.5 text-accent" />
          <span>{expanded ? 'Tutup Jadwal Lengkap' : 'Lihat 15 Tahap Jadwal CPNS'}</span>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Grid 15 Tahapan Lengkap (5x3 di Desktop seperti Jadwal Resmi BKN) */}
      {expanded && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="mb-3 text-[11px] text-faint">
            Klik salah satu tahapan untuk melihat hitung mundurnya di atas.
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {enriched.map((s) => {
              const Icon = s.icon
              const isSelected = focusStage.id === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPinnedId(s.id)}
                  className={clsx(
                    'flex cursor-pointer flex-col justify-between rounded-xl border p-3 text-left transition',
                    s.status === 'active'
                      ? 'border-warn/50 bg-warn/10 ring-1 ring-warn/25'
                      : isSelected
                        ? 'border-accent bg-accent-soft/40 ring-1 ring-accent/25'
                        : s.status === 'done'
                          ? 'border-ok/25 bg-ok/6 hover:border-ok/40'
                          : 'border-line bg-canvas hover:border-line-strong hover:bg-elevated/60'
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={clsx(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border',
                          s.status === 'done'
                            ? 'border-ok/30 bg-surface text-ok'
                            : s.status === 'active'
                              ? 'border-warn/40 bg-surface text-warn'
                              : 'border-line bg-surface text-muted'
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span
                        className={clsx(
                          'rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums',
                          s.status === 'done'
                            ? 'bg-ok/15 text-ok'
                            : s.status === 'active'
                              ? 'bg-warn/20 text-warn'
                              : 'bg-elevated text-muted'
                        )}
                      >
                        {s.status === 'done'
                          ? 'Selesai'
                          : s.status === 'active'
                            ? `Sisa ${s.daysLeft}h`
                            : `H-${s.daysUntilStart}`}
                      </span>
                    </div>

                    <div className="mt-2.5 text-xs leading-snug font-bold text-fg">
                      <span className="mr-1 font-mono text-[10px] text-faint">{s.no}.</span>
                      {s.title}
                    </div>
                  </div>

                  <div className="mt-2 border-t border-line/70 pt-2 text-[11px] font-medium text-accent">
                    {s.dateLabel}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
