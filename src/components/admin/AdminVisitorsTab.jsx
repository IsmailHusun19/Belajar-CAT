import { useCallback, useEffect, useState } from 'react'
import {
  Eye,
  Users,
  Calendar,
  CalendarRange,
  TrendingUp,
  Globe,
  RefreshCw,
  Filter,
  RotateCcw,
  Loader2,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import clsx from 'clsx'
import { api } from '../../lib/api.js'

const fmtNum = (n) => Number(n || 0).toLocaleString('id-ID')

function formatYmdIndo(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return '-'
  const [y, m, d] = ymd.split('-').map(Number)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
  return `${d} ${months[m - 1]} ${y}`
}

function shiftYmdClient(ymd, deltaDays) {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10)
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const row = payload[0]?.payload || {}
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-xl">
      <p className="font-bold text-fg">
        {row.dayLabel ? `${row.dayLabel}, ${label}` : label}
      </p>
      {row.startDate && row.endDate && (
        <p className="text-[11px] text-muted">
          {formatYmdIndo(row.startDate)} – {formatYmdIndo(row.endDate)}
        </p>
      )}
      <div className="mt-1.5 space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-bold tabular-nums text-fg">{fmtNum(entry.value)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function AdminVisitorsTab({ onNotify, refreshSignal = 0 }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [fromInput, setFromInput] = useState('')
  const [toInput, setToInput] = useState('')
  const [activeFilter, setActiveFilter] = useState({ from: '', to: '' })

  const loadVisitors = useCallback(
    async (filter = activeFilter) => {
      setLoading(true)
      setError('')
      try {
        const params = new URLSearchParams()
        if (filter.from) params.set('from', filter.from)
        if (filter.to) params.set('to', filter.to)
        const qs = params.toString()
        const res = await api.get(`/api/admin/visitors${qs ? `?${qs}` : ''}`)
        setData(res)
      } catch (err) {
        setError(err.message || 'Gagal memuat statistik pengunjung.')
        onNotify?.(err.message || 'Gagal memuat statistik pengunjung.')
      } finally {
        setLoading(false)
      }
    },
    [activeFilter, onNotify]
  )

  useEffect(() => {
    loadVisitors(activeFilter)
  }, [activeFilter, refreshSignal, loadVisitors])

  const handleApplyFilter = (e) => {
    e.preventDefault()
    setActiveFilter({ from: fromInput.trim(), to: toInput.trim() })
  }

  const applyPreset = (preset) => {
    const today = data?.todayDate || new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10)
    if (preset === 'all') {
      setFromInput('')
      setToInput('')
      setActiveFilter({ from: '', to: '' })
      return
    }
    let from = today
    if (preset === '7d') from = shiftYmdClient(today, -6)
    else if (preset === '30d') from = shiftYmdClient(today, -29)
    else if (preset === 'month') from = `${today.slice(0, 7)}-01`
    setFromInput(from)
    setToInput(today)
    setActiveFilter({ from, to: today })
  }

  if (loading && !data) {
    return (
      <div className="card flex min-h-[260px] flex-col items-center justify-center gap-3 p-8 text-sm text-muted">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
        Memuat statistik pengunjung website...
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="card flex flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-sm font-medium text-rose-400">{error}</p>
        <button type="button" onClick={() => loadVisitors()} className="btn-ghost px-4 py-2 text-xs">
          <RefreshCw className="h-3.5 w-3.5" /> Coba Lagi
        </button>
      </div>
    )
  }

  const daily7 = data?.daily7 || { totalVisits: 0, totalUnique: 0, items: [] }
  const weekly5 = data?.weekly5 || { totalVisits: 0, totalUnique: 0, items: [] }
  const monthly12 = data?.monthly12 || { totalVisits: 0, totalUnique: 0, items: [] }
  const allTime = data?.allTime || {
    totalVisits: 0,
    totalUnique: 0,
    trackedDays: 0,
    firstDate: null,
    todayVisits: 0,
    todayUnique: 0,
  }
  const filtered = data?.filtered || {
    isFiltered: false,
    from: null,
    to: null,
    totalVisits: 0,
    totalUnique: 0,
    daysCount: 0,
    days: [],
  }

  return (
    <div className="space-y-6">
      {/* Header singkat */}
      <div className="card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
        <div>
          <h2 className="flex items-center gap-2 text-base font-extrabold text-fg sm:text-lg">
            <Eye className="h-5 w-5 text-emerald-400" />
            Dashboard Pengunjung Website
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Zona waktu WIB (UTC+7) · Hari ini {formatYmdIndo(data?.todayDate)} · Anti-bot &amp; jeda sesi 30 menit
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadVisitors(activeFilter)}
          disabled={loading}
          className="btn-ghost min-h-[38px] self-start px-3.5 py-2 text-xs sm:self-auto"
        >
          <RefreshCw className={clsx('h-3.5 w-3.5 text-emerald-400', loading && 'animate-spin')} />
          Muat Ulang Data
        </button>
      </div>

      {/* 4 Kartu Statistik Utama */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card space-y-2 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">1. Harian (1 Minggu)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Calendar className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-fg sm:text-3xl">
            {fmtNum(daily7.totalVisits)}
          </p>
          <p className="text-xs text-muted">
            <span className="font-semibold text-emerald-400">{fmtNum(daily7.totalUnique)}</span> unik · Hari ini{' '}
            <span className="font-semibold text-fg">{fmtNum(allTime.todayVisits)}</span>
          </p>
        </div>

        <div className="card space-y-2 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">2. Mingguan (5 Minggu)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
              <CalendarRange className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-fg sm:text-3xl">
            {fmtNum(weekly5.totalVisits)}
          </p>
          <p className="text-xs text-muted">
            <span className="font-semibold text-indigo-400">{fmtNum(weekly5.totalUnique)}</span> unik · Rata-rata{' '}
            <span className="font-semibold text-fg">{fmtNum(Math.round(weekly5.totalVisits / 5))}</span>/minggu
          </p>
        </div>

        <div className="card space-y-2 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">3. Bulanan (12 Bulan)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-fg sm:text-3xl">
            {fmtNum(monthly12.totalVisits)}
          </p>
          <p className="text-xs text-muted">
            <span className="font-semibold text-sky-400">{fmtNum(monthly12.totalUnique)}</span> unik · 12 bulan terakhir
          </p>
        </div>

        <div className="card space-y-2 border-amber-500/30 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">4. Total Keseluruhan</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <Globe className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-fg sm:text-3xl">
            {fmtNum(allTime.totalVisits)}
          </p>
          <p className="text-xs text-muted">
            <span className="font-semibold text-amber-400">{fmtNum(allTime.totalUnique)}</span> unik ·{' '}
            {allTime.firstDate ? `Sejak ${formatYmdIndo(allTime.firstDate)}` : 'Belum ada data'}
          </p>
        </div>
      </section>

      {/* Grafik 1 & 2: Harian (7 Hari) + Mingguan (5 Minggu) */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="card space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-fg">Statistik Harian (7 Hari Terakhir)</h3>
              <p className="text-xs text-muted">Perbandingan kunjungan sesi &amp; pengunjung unik per hari</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Kunjungan
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" /> Unik
              </span>
            </div>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={daily7.items} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
                <Bar dataKey="visits" name="Kunjungan" fill="#34d399" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="uniqueVisitors" name="Pengunjung Unik" fill="#38bdf8" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-fg">Statistik Mingguan (5 Minggu Terakhir)</h3>
              <p className="text-xs text-muted">Akumulasi pengunjung per rentang 7 hari (WIB)</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-indigo-400" /> Kunjungan
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Unik
              </span>
            </div>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly5.items} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
                <Bar dataKey="visits" name="Kunjungan" fill="#818cf8" radius={[6, 6, 0, 0]} maxBarSize={34} />
                <Bar dataKey="uniqueVisitors" name="Pengunjung Unik" fill="#34d399" radius={[6, 6, 0, 0]} maxBarSize={34} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Grafik 3: Bulanan (12 Bulan Terakhir) */}
      <section className="card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-fg">Statistik Bulanan (12 Bulan Terakhir)</h3>
            <p className="text-xs text-muted">Tren pertumbuhan kunjungan website dalam 1 tahun terakhir</p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" /> Kunjungan
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Unik
            </span>
          </div>
        </div>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthly12.items} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="visitAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="uniqueAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#34d399" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#34d399" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<ChartTooltip />} />
              <Area
                type="monotone"
                dataKey="visits"
                name="Kunjungan"
                stroke="#38bdf8"
                strokeWidth={2}
                fill="url(#visitAreaGrad)"
              />
              <Area
                type="monotone"
                dataKey="uniqueVisitors"
                name="Pengunjung Unik"
                stroke="#34d399"
                strokeWidth={2}
                fill="url(#uniqueAreaGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Statistik 4: Total Keseluruhan + Filter Harian */}
      <section className="card space-y-5 p-4 sm:p-6">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-fg sm:text-base">
              <Filter className="h-4 w-4 text-amber-400" />
              Total Keseluruhan &amp; Filter Harian
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              Pilih rentang tanggal harian tertentu atau lihat akumulasi seluruh hari tercatat.
            </p>
          </div>

          {/* Preset cepat */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'today', label: 'Hari Ini' },
              { id: '7d', label: '7 Hari' },
              { id: '30d', label: '30 Hari' },
              { id: 'month', label: 'Bulan Ini' },
              { id: 'all', label: 'Semua' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:border-emerald-500/40 hover:text-fg"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Form Filter Tanggal */}
        <form onSubmit={handleApplyFilter} className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-4">
            <label className="mb-1 block text-xs font-semibold text-muted">Dari Tanggal</label>
            <input
              type="date"
              value={fromInput}
              onChange={(e) => setFromInput(e.target.value)}
              className="input w-full text-sm"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="mb-1 block text-xs font-semibold text-muted">Sampai Tanggal</label>
            <input
              type="date"
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              className="input w-full text-sm"
            />
          </div>
          <div className="flex items-center gap-2 sm:col-span-4">
            <button type="submit" disabled={loading} className="btn-primary flex-1 justify-center py-2.5 text-xs">
              <Filter className="h-3.5 w-3.5" /> Terapkan Filter
            </button>
            {filtered.isFiltered && (
              <button
                type="button"
                onClick={() => applyPreset('all')}
                className="btn-ghost px-3 py-2.5 text-xs"
                title="Reset ke semua tanggal"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </form>

        {/* Ringkasan Hasil Filter */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-line bg-surface-2/60 p-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted">
              {filtered.isFiltered
                ? `Total Kunjungan (${filtered.from ? formatYmdIndo(filtered.from) : 'Awal'} – ${filtered.to ? formatYmdIndo(filtered.to) : 'Sekarang'})`
                : 'Total Kunjungan Keseluruhan'}
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-fg">
              {fmtNum(filtered.totalVisits)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">Total Pengunjung Unik</p>
            <p className="mt-1 flex items-center gap-2 text-2xl font-extrabold tabular-nums text-emerald-400">
              <Users className="h-5 w-5" />
              {fmtNum(filtered.totalUnique)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">Hari Tercatat pada Rentang</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-sky-400">
              {fmtNum(filtered.daysCount)} <span className="text-xs font-medium text-muted">hari</span>
            </p>
          </div>
        </div>

        {/* Tabel Rincian Harian */}
        <div className="overflow-x-auto rounded-xl border border-line">
          <div className="max-h-[320px] overflow-y-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="sticky top-0 bg-surface-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">Tanggal (WIB)</th>
                  <th className="px-4 py-3 text-right">Kunjungan Sesi</th>
                  <th className="px-4 py-3 text-right">Pengunjung Unik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.days.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-xs text-muted">
                      Belum ada data kunjungan pada rentang tanggal ini.
                    </td>
                  </tr>
                ) : (
                  filtered.days.map((row) => (
                    <tr key={row.date} className="hover:bg-surface-2/40">
                      <td className="px-4 py-2.5 font-medium text-fg">
                        {formatYmdIndo(row.date)}
                        <span className="ml-2 text-[11px] text-muted">{row.date}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-fg">
                        {fmtNum(row.visits)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-emerald-400">
                        {fmtNum(row.uniqueVisitors)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  )
}
