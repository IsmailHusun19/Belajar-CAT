import { Link } from 'react-router-dom'
import { Users, FileCheck2, Hourglass, ArrowRight, CalendarDays } from 'lucide-react'
import Badge from './Badge.jsx'
import { useStore } from '../../hooks/useStore.jsx'

const nf = new Intl.NumberFormat('id-ID')
const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

function formatYmdLongId(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null
  const [y, m, d] = ymd.split('-').map(Number)
  return `${d} ${MONTHS_ID[m - 1] || ''} ${y}`.trim()
}

export default function NationalApplicantStats() {
  const { meta, loadingMeta } = useStore()
  const stats = meta?.nationalApplicants

  if (!stats) {
    if (!loadingMeta) return null
    return (
      <section aria-busy="true" className="card overflow-hidden p-4 sm:p-5">
        <div className="h-5 w-32 animate-pulse rounded bg-surface-2" />
        <div className="mt-2 h-8 w-64 animate-pulse rounded bg-surface-2" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="h-28 animate-pulse rounded-2xl border border-line bg-canvas" />
          <div className="h-28 animate-pulse rounded-2xl border border-line bg-canvas" />
        </div>
      </section>
    )
  }

  const totalPelamar = Number(stats.totalPelamar || 0)
  const totalSubmit = Number(stats.totalSubmit || 0)
  const asOfLabel = formatYmdLongId(stats.latestDate) || 'Terbaru'
  const belumSubmit = Math.max(0, totalPelamar - totalSubmit)
  const submitPct = totalPelamar > 0 ? (totalSubmit / totalPelamar) * 100 : 0
  const submitPctLabel = `${submitPct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`

  return (
    <section aria-labelledby="pelamar-nasional-heading" className="card overflow-hidden p-4 sm:p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <span className="label text-accent">Update Resmi BKN</span>
          <h2
            id="pelamar-nasional-heading"
            className="font-editorial mt-1 text-2xl font-semibold tracking-tight text-fg sm:text-3xl"
          >
            Jumlah Pelamar CPNS{' '}
            <span className="italic text-accent">2026–2027</span>
          </h2>
        </div>
        <Badge tone="cyan" className="self-start whitespace-nowrap sm:self-auto">
          <CalendarDays className="h-3 w-3" />
          Data hingga {asOfLabel}
        </Badge>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line border-l-4 border-l-cyan bg-canvas p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted">
            <Users className="h-4 w-4 shrink-0 text-cyan" />
            Total Pelamar
          </div>
          <div className="mt-1.5 font-mono text-3xl font-extrabold tracking-tight text-fg tabular-nums sm:text-4xl">
            {nf.format(totalPelamar)}
          </div>
          <p className="mt-1 text-[11px] text-faint">Jumlah pelamar yang sudah memilih formasi</p>
        </div>

        <div className="rounded-2xl border border-line border-l-4 border-l-ok bg-canvas p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted">
            <FileCheck2 className="h-4 w-4 shrink-0 text-ok" />
            Total Submit
          </div>
          <div className="mt-1.5 font-mono text-3xl font-extrabold tracking-tight text-fg tabular-nums sm:text-4xl">
            {nf.format(totalSubmit)}
          </div>
          <p className="mt-1 text-[11px] text-faint">Jumlah pelamar yang sudah submit (finalisasi) pendaftaran</p>
        </div>
      </div>

      {/* Progres submit */}
      <div className="mt-3 rounded-2xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-fg">
            <span className="text-ok">{submitPctLabel}</span> pelamar sudah submit
          </span>
          <span className="inline-flex items-center gap-1.5 text-muted">
            <Hourglass className="h-3.5 w-3.5 shrink-0 text-warn" />
            <strong className="font-mono text-fg tabular-nums">{nf.format(belumSubmit)}</strong> belum submit
          </span>
        </div>
        <div
          className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-elevated"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(submitPct)}
          aria-label="Persentase pelamar yang sudah submit"
        >
          <div className="h-full rounded-full bg-ok" style={{ width: `${Math.min(100, submitPct)}%` }} />
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] leading-relaxed text-faint">
          Sumber: rilis statistik resmi BKN. Lihat persaingan per instansi &amp; formasi di Cek Formasi.
        </p>
        <Link to="/cek-formasi" className="btn-ghost shrink-0 px-4 py-2 text-xs">
          Cek Persaingan Formasi
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </section>
  )
}
