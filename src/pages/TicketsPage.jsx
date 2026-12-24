import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Ticket,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  RefreshCw,
  Loader2,
  ExternalLink,
  History,
  ArrowDownCircle,
  ArrowUpCircle,
  XCircle,
  QrCode,
  MessageCircle,
  Headphones,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import Badge from '../components/ui/Badge.jsx'
import ModalDialog from '../components/ui/ModalDialog.jsx'
import QrisPaymentCard from '../components/ui/QrisPaymentCard.jsx'
import PaymentSuccessView from '../components/ui/PaymentSuccessView.jsx'
import TicketAccessComparison, { TicketTariffGrid } from '../components/ui/TicketAccessComparison.jsx'
import { api } from '../lib/api.js'
import { useStore } from '../hooks/useStore.jsx'
import { formatDateShort } from '../lib/shuffle.js'

function formatRupiah(n) {
  return `Rp ${Number(n || 0).toLocaleString('id-ID')}`
}

export default function TicketsPage() {
  const navigate = useNavigate()
  const { meta, activeProfile, loadingProfile, refreshProfile } = useStore()

  const [history, setHistory] = useState({ orders: [], ledger: [] })
  const [loadingHist, setLoadingHist] = useState(true)
  const [histTab, setHistTab] = useState('orders') // orders | ledger
  const [buyingId, setBuyingId] = useState(null)
  const [activeOrder, setActiveOrder] = useState(null)
  const [checkingId, setCheckingId] = useState(null)
  const [cancellingId, setCancellingId] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const profileSnapRef = useRef({ tickets: 0, isVipBuyer: false })
  profileSnapRef.current = {
    tickets: Number(activeProfile?.tickets || 0),
    isVipBuyer: Boolean(activeProfile?.isVipBuyer),
  }
  const hasPendingRef = useRef(false)
  hasPendingRef.current =
    activeOrder?.status === 'pending' || (history.orders || []).some((o) => o.status === 'pending')
  const prevPendingIdsRef = useRef(new Set())
  const paidHandledRef = useRef(null)
  const activeOrderRef = useRef(activeOrder)
  activeOrderRef.current = activeOrder

  const anchorOrderExpiry = (o) => {
    if (!o) return o
    if (o.remainingSec !== null && o.remainingSec !== undefined && Number.isFinite(Number(o.remainingSec))) {
      return { ...o, localExpiresAt: Date.now() + Math.max(0, Math.floor(Number(o.remainingSec))) * 1000 }
    }
    return o
  }

  useEffect(() => {
    if (!loadingProfile && !activeProfile) navigate('/', { replace: true })
  }, [loadingProfile, activeProfile, navigate])

  const loadHistory = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoadingHist(true)
      try {
        const res = await api.get('/api/tickets/history')
        const nextOrders = (res.orders || []).map(anchorOrderExpiry)
        // Bila ada order yang tadinya pending baru saja lunas saat user kembali dari aplikasi e-wallet, tampilkan popup sukses otomatis
        const justPaid = nextOrders.find((o) => o.status === 'paid' && prevPendingIdsRef.current.has(o.id))
        prevPendingIdsRef.current = new Set(nextOrders.filter((o) => o.status === 'pending').map((o) => o.id))
        setHistory({ orders: nextOrders, ledger: res.ledger || [] })
        if (justPaid && activeOrderRef.current?.status !== 'paid') {
          setActiveOrder({ ...justPaid, status: 'paid' })
        }
        const srvTickets = Number(res.tickets ?? profileSnapRef.current.tickets)
        const srvVip = Boolean(res.isVipBuyer)
        if (srvTickets !== profileSnapRef.current.tickets || srvVip !== profileSnapRef.current.isVipBuyer) {
          refreshProfile()
        }
      } catch {
        // ignore
      } finally {
        if (!silent) setLoadingHist(false)
      }
    },
    [refreshProfile]
  )

  useEffect(() => {
    if (!activeProfile) return
    loadHistory()
    const onReturn = () => {
      if (document.visibilityState === 'visible' && hasPendingRef.current) {
        loadHistory({ silent: true })
      }
    }
    const onFocus = () => {
      if (hasPendingRef.current) loadHistory({ silent: true })
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [activeProfile?.key, loadHistory])

  // Auto-poll saat ada activeOrder pending (anti-overlap & anti-stale overwrite ke order baru)
  useEffect(() => {
    if (!activeOrder?.id || activeOrder.status !== 'pending') return
    const orderId = activeOrder.id
    let alive = true
    let inFlight = false
    const id = setInterval(async () => {
      if (!alive || inFlight) return
      inFlight = true
      try {
        const res = await api.get(`/api/payments/orders/${encodeURIComponent(orderId)}`)
        if (!alive) return
        if (res.order?.status === 'paid') {
          setActiveOrder((p) => (p && p.id === orderId ? { ...p, ...res.order, status: 'paid' } : p))
          if (paidHandledRef.current !== orderId) {
            paidHandledRef.current = orderId
            await refreshProfile()
            loadHistory({ silent: true })
          }
        } else if (res.order?.status === 'cancelled') {
          setActiveOrder((p) => (p && p.id === orderId ? { ...p, status: 'cancelled' } : p))
          setError('Transaksi ini telah dibatalkan atau kedaluwarsa. Silakan buat pesanan baru.')
          loadHistory({ silent: true })
        }
      } catch {
        // ignore
      } finally {
        inFlight = false
      }
    }, 3000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [activeOrder?.id, activeOrder?.status, refreshProfile, loadHistory])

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

  const payment = meta?.payment || {}
  const packages = payment.packages?.length
    ? payment.packages
    : [
        { id: 'pack1', name: '1 Tiket Latihan', price: 2000, tickets: 1, badge: 'Satuan' },
        { id: 'pack3', name: '3 Tiket (1× Full SKD/SKB)', price: 5000, tickets: 3, badge: 'Hemat' },
        { id: 'pack9', name: '9 Tiket (3× Full SKD/SKB)', price: 10000, tickets: 9, badge: 'Paling Hemat' },
      ]

  const ticketCount = Number(activeProfile.tickets || 0)
  const isUnlimited = Boolean(activeProfile.isUnlimited) || ticketCount >= 900000
  const isVipBuyer = Boolean(activeProfile.isVipBuyer)

  const handleBuyPackage = async (pkg) => {
    if (buyingId) return
    setError('')
    setNotice('')
    setBuyingId(pkg.id)
    try {
      const res = await api.post('/api/payments/orders', { packageId: pkg.id })
      setActiveOrder(anchorOrderExpiry(res.order))
      loadHistory({ silent: true })
      if (res.order?.paymentUrl) {
        window.open(res.order.paymentUrl, '_blank', 'noopener,noreferrer')
      }
    } catch (err) {
      setError(err.message || 'Gagal membuat transaksi pembayaran.')
    } finally {
      setBuyingId(null)
    }
  }

  const handleCheckOrder = async (orderId) => {
    if (!orderId) return
    setCheckingId(orderId)
    setError('')
    setNotice('')
    try {
      const res = await api.get(`/api/payments/orders/${encodeURIComponent(orderId)}?force=1`)
      if (res.order?.status === 'paid') {
        setActiveOrder((p) => (p && p.id === orderId ? { ...p, ...res.order, status: 'paid' } : { ...res.order, status: 'paid' }))
        setNotice(`Pesanan ${orderId} terkonfirmasi LUNAS! Saldo tiket sudah ditambahkan ke akun Anda.`)
        await refreshProfile()
        loadHistory({ silent: true })
      } else if (res.order?.status === 'cancelled') {
        setActiveOrder((p) => (p && p.id === orderId ? { ...p, status: 'cancelled' } : p))
        setError(`Pesanan ${orderId} sudah dibatalkan atau kedaluwarsa. Silakan buat pesanan baru.`)
        loadHistory({ silent: true })
      } else {
        setError('Pembayaran belum terkonfirmasi lunas. Selesaikan pembayaran lalu cek kembali.')
      }
    } catch (err) {
      setError(err.message || 'Gagal mengecek status pembayaran.')
    } finally {
      setCheckingId(null)
    }
  }

  const handleCancelOrder = async (orderId) => {
    if (!orderId) return
    setCancellingId(orderId)
    setError('')
    setNotice('')
    try {
      await api.post(`/api/payments/orders/${encodeURIComponent(orderId)}/cancel`, {})
      setActiveOrder((p) => (p && p.id === orderId ? null : p))
      setNotice(`Pesanan ${orderId} berhasil dibatalkan. Anda dapat memilih paket tiket lain kapan saja.`)
      loadHistory({ silent: true })
    } catch (err) {
      if (err?.status === 409 || err?.data?.status === 'paid') {
        setActiveOrder((p) => (p && p.id === orderId ? { ...p, status: 'paid' } : p))
        setNotice(err.message || `Pesanan ${orderId} ternyata sudah lunas! Saldo tiket sudah masuk ke akun Anda.`)
      } else {
        setError(err.message || 'Gagal membatalkan pesanan.')
      }
      await refreshProfile()
      loadHistory({ silent: true })
    } finally {
      setCancellingId(null)
    }
  }

  return (
    <AppShell>
      <div className="animate-fade-in space-y-6">
        {/* Header & Saldo */}
        <section className="card relative overflow-hidden p-5 sm:p-7">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="label text-accent">Sistem Tiket Ujian</span>
                <Badge tone={isVipBuyer || isUnlimited || ticketCount > 0 ? 'ok' : 'neutral'}>
                  {isVipBuyer || isUnlimited || ticketCount > 0 ? 'Akun Berbayar / VIP' : 'Akun Free'}
                </Badge>
              </div>
              <h1 className="font-editorial mt-1.5 text-2xl font-semibold tracking-tight text-fg sm:text-4xl">
                Beli Tiket Simulasi CPNS
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted sm:text-sm">
                Tidak ada paket harian yang hangus. Beli tiket sekali, simpan permanen di akun Anda, dan pakai kapan saja untuk latihan terpisah atau ujian penuh.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2.5 self-start rounded-xl border border-accent/25 bg-accent-soft/55 px-3.5 py-2.5 sm:self-auto">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-accent/25 bg-surface text-accent">
                <Ticket className="h-4 w-4" />
              </span>
              <div className="leading-tight">
                <div className="text-[10px] font-semibold tracking-wider text-muted uppercase">Saldo Anda</div>
                <div className="mt-0.5 font-mono text-base font-bold text-fg tabular-nums sm:text-lg">
                  {isUnlimited ? '∞ Unlimited' : `${ticketCount.toLocaleString('id-ID')} Tiket`}
                </div>
              </div>
            </div>
          </div>

          {/* Tarif Pemakaian Tiket — Selaras 4 Menu Sidebar */}
          <TicketTariffGrid
            freeDrillLimit={Number(payment.freeDrillLimit || 5)}
            className="mt-5 border-t border-line pt-5"
          />
        </section>

        {notice && (
          <div className="rounded-xl border border-ok/35 bg-ok/10 px-4 py-3 text-xs font-medium text-ok">
            {notice}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-bad/30 bg-bad/8 px-4 py-3 text-xs font-medium text-bad">
            {error}
          </div>
        )}

        {/* Pilihan Paket Tiket (Seragam dengan Halaman Awal) */}
        {payment.enabled === false ? (
          <section className="card border-ok/35 bg-ok/8 p-5 text-center text-xs text-fg sm:text-sm">
            <strong className="text-ok">Mode Gratis Sedang Aktif</strong> — seluruh simulasi saat ini dapat diakses gratis tanpa membeli tiket.
          </section>
        ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {packages.map((pkg, idx) => {
            const perTicket = Math.round(Number(pkg.price || 0) / Math.max(1, Number(pkg.tickets || 1)))
            const highlight = idx === packages.length - 1
            return (
              <div
                key={pkg.id}
                className={clsx(
                  'relative flex flex-col justify-between overflow-hidden rounded-2xl border p-6 transition',
                  highlight
                    ? 'border-[#255c46] bg-[#10251c] text-white shadow-lg shadow-black/40'
                    : 'card'
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className={clsx('min-w-0 text-sm leading-snug font-bold', highlight ? 'text-white' : 'text-fg')}>
                      {pkg.name}
                    </span>
                    {highlight ? (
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
                    <span className={clsx('font-mono text-2xl font-extrabold whitespace-nowrap tabular-nums sm:text-[26px]', highlight ? 'text-white' : 'text-fg')}>
                      {formatRupiah(pkg.price)}
                    </span>
                    <span className={clsx('text-xs whitespace-nowrap tabular-nums', highlight ? 'text-emerald-200/80' : 'text-faint')}>
                      ({formatRupiah(perTicket)}/tiket)
                    </span>
                  </div>

                  <p className={clsx('mt-1.5 text-xs', highlight ? 'text-emerald-100/85' : 'text-muted')}>
                    Dapat <strong className={highlight ? 'text-amber-300' : 'text-accent'}>{pkg.tickets} Tiket Permanen</strong> + Status Akun Premium.
                  </p>

                  <ul className={clsx('mt-5 space-y-2.5 text-xs', highlight ? 'text-emerald-50/90' : 'text-muted')}>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className={clsx('mt-0.5 h-4 w-4 shrink-0', highlight ? 'text-amber-300' : 'text-ok')} />
                      <span>
                        Bonus <strong className={highlight ? 'text-white' : 'text-fg'}>Latihan Cepat #1–#20 Unlimited</strong> (0 tiket)
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className={clsx('mt-0.5 h-4 w-4 shrink-0', highlight ? 'text-amber-300' : 'text-cyan')} />
                      <span>
                        Dipakai untuk <strong className={highlight ? 'text-white' : 'text-fg'}>Latihan Subtes</strong> (1 tiket), <strong className={highlight ? 'text-white' : 'text-fg'}>Tryout SKD</strong> &amp; <strong className={highlight ? 'text-white' : 'text-fg'}>Tryout SKB</strong> (3 tiket)
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className={clsx('mt-0.5 h-4 w-4 shrink-0', highlight ? 'text-amber-300' : 'text-ok')} />
                      <span>
                        <strong className={highlight ? 'text-white' : 'text-fg'}>Analisis SiapCAT</strong> otomatis &amp; <strong className={highlight ? 'text-white' : 'text-fg'}>penjelasan di setiap soalnya</strong>
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className={clsx('mt-0.5 h-4 w-4 shrink-0', highlight ? 'text-amber-300' : 'text-warn')} />
                      <span>
                        Buka <strong className={highlight ? 'text-white' : 'text-fg'}>Analisis Peluang &amp; Pelamar Instansi</strong> di Cek Formasi
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className={clsx('mt-0.5 h-4 w-4 shrink-0', highlight ? 'text-amber-300' : 'text-accent')} />
                      <span>Tiket tidak hangus + fitur Selesaikan Nanti</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={Boolean(buyingId)}
                  onClick={() => handleBuyPackage(pkg)}
                  className={clsx(
                    'mt-6 inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition disabled:opacity-50',
                    highlight
                      ? 'bg-white text-[#142d22] hover:bg-amber-50'
                      : 'btn-primary'
                  )}
                >
                  {buyingId === pkg.id ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {payment.mode === 'qris_dynamic' ? 'Membuat QRIS...' : 'Menyiapkan Midtrans...'}
                    </>
                  ) : (
                    <>
                      {payment.mode === 'qris_dynamic' ? (
                        <QrCode className="h-4 w-4" />
                      ) : (
                        <CreditCard className="h-4 w-4" />
                      )}
                      Beli {pkg.tickets} Tiket · {formatRupiah(pkg.price)}
                    </>
                  )}
                </button>
              </div>
            )
          })}
        </section>
        )}

        {/* Perbandingan Free vs Tiket */}
        <section className="card p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-ok" />
            <h2 className="text-base font-bold text-fg">Perbedaan Akun Free vs Menggunakan Tiket</h2>
          </div>
          <TicketAccessComparison
            freeDrillLimit={Number(payment.freeDrillLimit || 5)}
            minPrice={packages[0]?.price || 2000}
          />
        </section>

        {/* Riwayat Pembelian & Mutasi Tiket */}
        <section className="card p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 shrink-0 text-accent" />
              <h2 className="text-sm font-bold text-fg sm:text-base">Riwayat Transaksi &amp; Mutasi Tiket</h2>
            </div>

            <div className="flex w-full items-center gap-2 sm:w-auto">
              <div className="flex flex-1 rounded-xl border border-line bg-elevated p-1 text-xs sm:flex-none">
                <button
                  type="button"
                  onClick={() => setHistTab('orders')}
                  className={clsx(
                    'flex-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-center font-semibold whitespace-nowrap transition sm:flex-none sm:px-3',
                    histTab === 'orders' ? 'bg-surface text-fg shadow-xs ring-1 ring-line' : 'text-muted hover:text-fg'
                  )}
                >
                  Pembelian ({history.orders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistTab('ledger')}
                  className={clsx(
                    'flex-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-center font-semibold whitespace-nowrap transition sm:flex-none sm:px-3',
                    histTab === 'ledger' ? 'bg-surface text-fg shadow-xs ring-1 ring-line' : 'text-muted hover:text-fg'
                  )}
                >
                  Mutasi ({history.ledger.length})
                </button>
              </div>
              <button
                type="button"
                onClick={loadHistory}
                aria-label="Segarkan riwayat"
                className="btn-ghost min-h-[36px] shrink-0 px-2.5 py-1 text-xs"
              >
                <RefreshCw className={clsx('h-3.5 w-3.5 text-accent', loadingHist && 'animate-spin')} />
              </button>
            </div>
          </div>

          {histTab === 'orders' ? (
            history.orders.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-muted">
                Belum ada riwayat pembelian tiket.
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="mt-4 space-y-2.5 md:hidden">
                  {history.orders.map((o) => (
                    <div key={o.id} className="rounded-xl border border-line bg-canvas p-3.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-fg">
                            {o.packageName}{' '}
                            <span className="text-ok">(+{o.ticketsGrant})</span>
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[10px] text-faint">{o.id}</div>
                        </div>
                        <Badge
                          tone={o.status === 'paid' ? 'ok' : o.status === 'pending' ? 'warn' : 'bad'}
                          className="shrink-0 whitespace-nowrap"
                        >
                          {o.status === 'paid' ? 'Lunas' : o.status === 'pending' ? 'Pending' : 'Batal'}
                        </Badge>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between border-t border-line/70 pt-2.5">
                        <span className="font-mono text-sm font-bold text-fg tabular-nums">
                          {formatRupiah(o.totalPay)}
                        </span>
                        <span className="text-[11px] text-muted">{formatDateShort(o.paidAt || o.createdAt)}</span>
                      </div>

                      {o.status === 'pending' && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {o.method === 'qris_dynamic' && o.qrisPayload && (
                            <button
                              type="button"
                              onClick={() => {
                                setError('')
                                setActiveOrder(o)
                              }}
                              className="btn-primary min-h-[36px] flex-1 px-3 py-1.5 text-xs"
                            >
                              <QrCode className="h-3.5 w-3.5" /> Lihat QRIS
                            </button>
                          )}
                          {o.paymentUrl && (
                            <a
                              href={o.paymentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-primary min-h-[36px] flex-1 px-3 py-1.5 text-xs"
                            >
                              Bayar <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={checkingId === o.id || cancellingId === o.id}
                            onClick={() => handleCheckOrder(o.id)}
                            className="btn-emerald min-h-[36px] flex-1 px-3 py-1.5 text-xs"
                          >
                            {checkingId === o.id ? 'Mengecek...' : 'Cek Status'}
                          </button>
                          <button
                            type="button"
                            disabled={cancellingId === o.id || checkingId === o.id}
                            onClick={() => handleCancelOrder(o.id)}
                            className="btn-ghost min-h-[36px] w-full border-bad/30 text-xs text-bad"
                          >
                            {cancellingId === o.id ? 'Membatalkan...' : 'Batalkan Pesanan'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Tablet & Desktop Table (>= md) */}
                <div className="mt-4 hidden overflow-x-auto rounded-xl border border-line md:block">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-line bg-elevated text-faint">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3 font-semibold">Order ID</th>
                        <th className="whitespace-nowrap px-4 py-3 font-semibold">Paket</th>
                        <th className="whitespace-nowrap px-4 py-3 font-semibold">Nominal</th>
                        <th className="whitespace-nowrap px-4 py-3 font-semibold">Status</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-semibold">Waktu / Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {history.orders.map((o) => (
                        <tr key={o.id} className="hover:bg-canvas">
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">{o.id}</td>
                          <td className="whitespace-nowrap px-4 py-3 font-semibold text-fg">
                            {o.packageName}{' '}
                            <span className="text-xs font-semibold text-ok">(+{o.ticketsGrant})</span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-bold text-fg tabular-nums">{formatRupiah(o.totalPay)}</td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <Badge tone={o.status === 'paid' ? 'ok' : o.status === 'pending' ? 'warn' : 'bad'} className="whitespace-nowrap">
                              {o.status === 'paid' ? 'Lunas' : o.status === 'pending' ? 'Pending' : 'Batal'}
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-muted">
                            {o.status === 'pending' ? (
                              <div className="inline-flex flex-wrap items-center justify-end gap-2">
                                {o.method === 'qris_dynamic' && o.qrisPayload && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setError('')
                                      setActiveOrder(o)
                                    }}
                                    className="inline-flex cursor-pointer items-center gap-1 font-semibold text-accent hover:underline"
                                  >
                                    <QrCode className="h-3 w-3" /> Lihat QRIS
                                  </button>
                                )}
                                {o.paymentUrl && (
                                  <a
                                    href={o.paymentUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                                  >
                                    Bayar <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  disabled={checkingId === o.id || cancellingId === o.id}
                                  onClick={() => handleCheckOrder(o.id)}
                                  className="cursor-pointer font-semibold text-ok hover:underline disabled:opacity-50"
                                >
                                  {checkingId === o.id ? 'Mengecek...' : 'Cek Status'}
                                </button>
                                <button
                                  type="button"
                                  disabled={cancellingId === o.id || checkingId === o.id}
                                  onClick={() => handleCancelOrder(o.id)}
                                  className="cursor-pointer font-semibold text-bad hover:underline disabled:opacity-50"
                                >
                                  {cancellingId === o.id ? 'Membatalkan...' : 'Batalkan'}
                                </button>
                              </div>
                            ) : (
                              formatDateShort(o.paidAt || o.createdAt)
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )
          ) : history.ledger.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-muted">
              Belum ada mutasi tiket tercatat di database.
            </div>
          ) : (
            <>
              {/* Mobile Card List Mutasi (< md) */}
              <div className="mt-4 space-y-2.5 md:hidden">
                {history.ledger.map((l) => (
                  <div key={l.id} className="rounded-xl border border-line bg-canvas p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 font-semibold text-fg">{l.reason}</div>
                      {l.delta > 0 ? (
                        <span className="inline-flex shrink-0 items-center gap-1 font-mono font-bold text-ok whitespace-nowrap">
                          <ArrowUpCircle className="h-3.5 w-3.5" />+{l.delta}
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 font-mono font-bold text-warn whitespace-nowrap">
                          <ArrowDownCircle className="h-3.5 w-3.5" />{l.delta}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
                      <span>Saldo akhir: <strong className="text-fg tabular-nums">{l.balanceAfter} tiket</strong></span>
                      <span>{formatDateShort(l.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Tablet & Desktop Table Mutasi (>= md) */}
              <div className="mt-4 hidden overflow-x-auto rounded-xl border border-line md:block">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-line bg-elevated text-faint">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold">Keterangan</th>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold">Perubahan</th>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold">Saldo Akhir</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-semibold">Waktu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {history.ledger.map((l) => (
                      <tr key={l.id} className="hover:bg-canvas">
                        <td className="px-4 py-3 text-fg">{l.reason}</td>
                        <td className="whitespace-nowrap px-4 py-3 font-bold tabular-nums">
                          {l.delta > 0 ? (
                            <span className="inline-flex items-center gap-1 text-ok">
                              <ArrowUpCircle className="h-3.5 w-3.5" />+{l.delta}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-warn">
                              <ArrowDownCircle className="h-3.5 w-3.5" />{l.delta}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-fg tabular-nums">{l.balanceAfter} tiket</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-muted">{formatDateShort(l.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Popup Pembayaran QRIS / Midtrans (tampil langsung di tengah layar tanpa scroll) */}
      <ModalDialog
        open={Boolean(activeOrder)}
        onClose={() => {
          setActiveOrder(null)
          setError('')
        }}
        title={
          activeOrder?.status === 'paid'
            ? 'Pembayaran Berhasil 😊'
            : activeOrder?.method === 'qris_dynamic'
              ? 'Pembayaran QRIS'
              : 'Selesaikan Pembayaran'
        }
        maxWidth="max-w-lg"
      >
        {activeOrder?.status === 'paid' ? (
          <PaymentSuccessView
            order={activeOrder}
            onContinue={() => setActiveOrder(null)}
            buttonLabel="Selesai & Lanjutkan"
          />
        ) : activeOrder ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-line-strong bg-elevated/80 px-4 py-3 text-xs">
              <div className="min-w-0">
                <div className="truncate font-mono text-[11px] text-faint">{activeOrder.id}</div>
                <div className="font-bold text-fg">
                  {activeOrder.packageName} (+{activeOrder.ticketsGrant} Tiket)
                </div>
              </div>
              <Badge tone={activeOrder.status === 'cancelled' ? 'bad' : 'warn'} className="shrink-0">
                {activeOrder.status === 'cancelled' ? 'Dibatalkan' : 'Menunggu Bayar'}
              </Badge>
            </div>

            {activeOrder.status === 'pending' && activeOrder.method === 'qris_dynamic' && activeOrder.qrisPayload ? (
              <QrisPaymentCard
                orderId={activeOrder.id}
                qrisPayload={activeOrder.qrisPayload}
                totalPay={activeOrder.totalPay}
                amount={activeOrder.amount}
                uniqueCode={activeOrder.uniqueCode}
                merchantName={activeOrder.qrisMerchantName || payment.qrisMerchantName}
                expiresAt={activeOrder.expiresAt}
                localExpiresAt={activeOrder.localExpiresAt}
                remainingSec={activeOrder.remainingSec}
                compact
              />
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl border border-line-strong bg-elevated p-4 text-center">
                  <div className="text-xs font-semibold text-muted">Total Pembayaran</div>
                  <div className="mt-1 text-3xl font-extrabold text-fg tabular-nums">
                    {formatRupiah(activeOrder.totalPay)}
                  </div>
                </div>
                {activeOrder.paymentUrl && activeOrder.status === 'pending' ? (
                  <a
                    href={activeOrder.paymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary w-full py-3 text-xs"
                  >
                    <CreditCard className="h-4 w-4" />
                    <span>Buka Halaman Bayar Midtrans</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : activeOrder.status === 'pending' ? (
                  <div className="rounded-xl border badge-tone-warn p-3.5 text-xs leading-relaxed">
                    Konfigurasi pembayaran belum aktif. Pesanan <strong className="font-mono text-fg">{activeOrder.id}</strong> sudah tercatat di database.
                  </div>
                ) : null}
              </div>
            )}

            {error && (
              <p className="rounded-xl border badge-tone-warn px-3 py-2 text-xs">
                {error}
              </p>
            )}

            {activeOrder.status === 'pending' ? (
              <div className="space-y-2">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={checkingId === activeOrder.id || cancellingId === activeOrder.id}
                    onClick={() => handleCheckOrder(activeOrder.id)}
                    className="btn-emerald flex-1 text-xs"
                  >
                    {checkingId === activeOrder.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    Cek Status Pembayaran
                  </button>
                  {(() => {
                    const waDigits = String(payment.whatsappConfirm || '').replace(/[^0-9]/g, '')
                    if (waDigits) {
                      const waNum = waDigits.startsWith('0') ? '62' + waDigits.slice(1) : waDigits
                      const waUrl = `https://wa.me/${waNum}?text=${encodeURIComponent(
                        `Halo Admin SiapCAT, saya butuh bantuan untuk pesanan ${activeOrder.id} (${activeOrder.packageName}) sebesar ${formatRupiah(activeOrder.totalPay)}.`
                      )}`
                      return (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-ghost flex-1 text-xs"
                        >
                          <MessageCircle className="h-4 w-4 text-ok" />
                          Kendala? Hubungi Admin
                        </a>
                      )
                    }
                    return (
                      <Link
                        to="/dukungan"
                        onClick={() => setActiveOrder(null)}
                        className="btn-ghost flex-1 text-xs"
                      >
                        <Headphones className="h-4 w-4 text-accent" />
                        Kendala? Hubungi Admin
                      </Link>
                    )
                  })()}
                </div>
                <button
                  type="button"
                  disabled={cancellingId === activeOrder.id || checkingId === activeOrder.id}
                  onClick={() => handleCancelOrder(activeOrder.id)}
                  className="btn-quiet w-full text-xs text-bad hover:text-bad"
                >
                  {cancellingId === activeOrder.id ? 'Membatalkan pesanan...' : 'Batalkan Pesanan & Pilih Paket Lain'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                className="btn-ghost w-full text-xs"
              >
                Tutup
              </button>
            )}
          </div>
        ) : null}
      </ModalDialog>
    </AppShell>
  )
}
