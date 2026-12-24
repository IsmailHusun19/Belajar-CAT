import { useState } from 'react'
import { Users, Briefcase, Building2, Award, Wallet, ShieldCheck, Loader2 } from 'lucide-react'
import clsx from 'clsx'
import StatCard from '../ui/StatCard.jsx'
import { fmtGajiShort, fmtNum } from '../../lib/cekFormasi/text.js'

function BarCard({ title, subtitle, items = [], metric, onPick, limit = 10, keepOrder = false }) {
  const [showAll, setShowAll] = useState(false)
  const sorted = keepOrder ? items : [...items].sort((a, b) => b[metric] - a[metric])
  const shown = showAll ? sorted : sorted.slice(0, limit)
  const max = Math.max(1, ...sorted.map((x) => x[metric] || 0))
  const total = sorted.reduce((s, x) => s + (x[metric] || 0), 0) || 1

  return (
    <section className="card flex flex-col p-4 sm:p-5">
      <div className="mb-3">
        <h3 className="text-sm font-bold text-fg">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[11px] text-faint">{subtitle}</p>}
      </div>
      {sorted.length === 0 ? (
        <p className="text-xs text-muted">Tidak ada data.</p>
      ) : (
        <ol className="space-y-2.5">
          {shown.map((it) => {
            const val = it[metric] || 0
            const pct = (val / total) * 100
            const widthPct = Math.max((val / max) * 100, val > 0 ? 2 : 0)
            const Tag = onPick ? 'button' : 'div'
            return (
              <li key={it.key}>
                <Tag
                  type={onPick ? 'button' : undefined}
                  onClick={onPick ? () => onPick(it.key) : undefined}
                  className={clsx(
                    'group block w-full text-left',
                    onPick && 'cursor-pointer rounded-lg p-1 -m-1 transition hover:bg-canvas'
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate font-medium text-muted group-hover:text-fg">
                      {it.label}
                    </span>
                    <span className="shrink-0 font-bold text-fg tabular-nums">
                      {fmtNum(val)}{' '}
                      <span className="font-normal text-[10px] text-faint">({pct.toFixed(1)}%)</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-elevated">
                    <div
                      className="h-full rounded-full bg-accent transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </Tag>
              </li>
            )
          })}
        </ol>
      )}
      {sorted.length > limit && (
        <button
          type="button"
          onClick={() => setShowAll((s) => !s)}
          className="mt-3 self-start cursor-pointer text-xs font-semibold text-accent transition hover:underline"
        >
          {showAll ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${fmtNum(sorted.length)})`}
        </button>
      )}
    </section>
  )
}

export default function FormasiStatsTab({ stats, loading, totalAll, onPickFilter }) {
  const [metric, setMetric] = useState('kebutuhan')

  if (loading || !stats) {
    return (
      <div className="card flex min-h-[280px] flex-col items-center justify-center gap-3 p-8">
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
        <p className="text-xs text-muted">Menghitung statistik formasi...</p>
      </div>
    )
  }

  const s = stats.summary || {}
  const sub = `Diurutkan menurut jumlah ${metric === 'kebutuhan' ? 'kebutuhan' : 'baris formasi'}`

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-xs text-muted">
          Statistik dihitung dari <strong className="text-fg">{fmtNum(s.totalFormasi)}</strong> formasi
          {totalAll && s.totalFormasi !== totalAll ? ` (dari ${fmtNum(totalAll)} total)` : ''}. Klik batang grafik untuk langsung memfilter.
        </p>
        <div className="flex shrink-0 items-center gap-1 self-start rounded-xl border border-line bg-elevated p-1 text-xs sm:self-auto">
          <button
            type="button"
            onClick={() => setMetric('kebutuhan')}
            className={clsx(
              'cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition',
              metric === 'kebutuhan' ? 'bg-surface text-fg shadow-xs ring-1 ring-line' : 'text-muted hover:text-fg'
            )}
          >
            Kebutuhan
          </button>
          <button
            type="button"
            onClick={() => setMetric('formasi')}
            className={clsx(
              'cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition',
              metric === 'formasi' ? 'bg-surface text-fg shadow-xs ring-1 ring-line' : 'text-muted hover:text-fg'
            )}
          >
            Jumlah Formasi
          </button>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Total Kebutuhan" value={fmtNum(s.totalKebutuhan)} sub="kuota penerimaan" icon={Users} tone="ok" />
        <StatCard label="Formasi" value={fmtNum(s.totalFormasi)} sub="jabatan × lokasi" icon={Briefcase} tone="accent" />
        <StatCard label="Instansi" value={fmtNum(s.totalInstansi)} icon={Building2} tone="neutral" />
        <StatCard label="Jabatan Unik" value={fmtNum(s.totalJabatan)} icon={Award} tone="neutral" />
        <StatCard label="Gaji Tertinggi" value={fmtGajiShort(s.gajiMax)} icon={Wallet} tone="ok" />
        <StatCard label="Wajib STR" value={fmtNum(s.totalStr)} icon={ShieldCheck} tone="warn" />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <BarCard
          title="Instansi Teratas"
          subtitle={sub}
          items={stats.instansi}
          metric={metric}
          onPick={(v) => onPickFilter('instansi', v)}
        />
        <BarCard
          title="Provinsi Penempatan"
          subtitle={sub}
          items={stats.provinsi}
          metric={metric}
          onPick={(v) => onPickFilter('provinsi', v)}
        />
        <BarCard
          title="Jabatan Teratas"
          subtitle={sub}
          items={stats.jabatan}
          metric={metric}
          onPick={(v) => onPickFilter('jabatan', v)}
        />
        <BarCard
          title="Jenjang Pendidikan"
          subtitle={sub}
          items={stats.jenjang}
          metric={metric}
          onPick={(v) => onPickFilter('jenjang', v)}
        />
        <BarCard
          title="Jenis Formasi"
          subtitle={sub}
          items={stats.jenis}
          metric={metric}
          onPick={(v) => onPickFilter('jenis', v)}
        />
        <BarCard
          title="Sebaran Gaji Maksimal"
          subtitle={s.tanpaGaji ? `${fmtNum(s.tanpaGaji)} formasi tanpa info gaji tidak dihitung` : 'Berdasarkan penghasilan maksimal'}
          items={stats.gaji}
          metric={metric}
          keepOrder
        />
      </div>
    </div>
  )
}
