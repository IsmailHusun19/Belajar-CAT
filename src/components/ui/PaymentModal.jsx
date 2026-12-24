import { useEffect, useRef, useState } from 'react'
import {
  Ticket,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  CreditCard,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react'
import clsx from 'clsx'
import ModalDialog from './ModalDialog.jsx'
import Badge from './Badge.jsx'
import QrisPaymentCard from './QrisPaymentCard.jsx'
import PaymentSuccessView from './PaymentSuccessView.jsx'
import { api } from '../../lib/api.js'
import { useStore } from '../../hooks/useStore.jsx'

function formatRupiah(n) {
  return `Rp ${Number(n || 0).toLocaleString('id-ID')}`
}

function anchorOrderExpiry(o) {
  if (!o) return o
  if (o.remainingSec !== null && o.remainingSec !== undefined && Number.isFinite(Number(o.remainingSec))) {
    return { ...o, localExpiresAt: Date.now() + Math.max(0, Math.floor(Number(o.remainingSec))) * 1000 }
  }
  return o
}

export default function PaymentModal({ open, onClose, sessionId = null, onPaid }) {
  const { meta, refreshProfile } = useStore()
  const payment = meta?.payment || {}
  const packages = payment.packages?.length
    ? payment.packages
    : [
        { id: 'pack1', name: '1 Tiket Latihan', price: 2000, tickets: 1, badge: 'Satuan' },
        { id: 'pack3', name: '3 Tiket (1× Full SKD/SKB)', price: 5000, tickets: 3, badge: 'Hemat' },
        { id: 'pack9', name: '9 Tiket (3× Full SKD/SKB)', price: 10000, tickets: 9, badge: 'Paling Hemat' },
      ]

  const [selectedPkgId, setSelectedPkgId] = useState(packages[1]?.id || packages[0]?.id || 'pack3')
  const [order, setOrder] = useState(null)
  const [whatsapp, setWhatsapp] = useState('')
  const [creating, setCreating] = useState(false)
  const [checking, setChecking] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState('')
  const onPaidRef = useRef(onPaid)
  onPaidRef.current = onPaid
  const paidHandledRef = useRef(null)

  useEffect(() => {
    if (!open) {
      setOrder(null)
      setError('')
      paidHandledRef.current = null
      return
    }
    if (packages.length && !packages.some((p) => p.id === selectedPkgId)) {
      setSelectedPkgId(packages[1]?.id || packages[0].id)
    }
    // Muat pesanan pending yang sudah ada agar tutup-buka modal di dalam ujian tidak memicu batas 3 pending (429)
    let alive = true
    api
      .get('/api/tickets/history')
      .then((res) => {
        if (!alive) return
        const existingPending = (res?.orders || []).find((o) => o.status === 'pending')
        if (existingPending) {
          setOrder((prev) => prev || anchorOrderExpiry(existingPending))
          if (payment.whatsappConfirm) setWhatsapp(payment.whatsappConfirm)
        }
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [open, packages, selectedPkgId, payment.whatsappConfirm])

  // Auto-poll status pembayaran tiap 3 detik + cek instan saat kembali dari aplikasi e-wallet di HP
  useEffect(() => {
    if (!open || !order?.id || order.status !== 'pending') return
    const orderId = order.id
    let alive = true
    let inFlight = false
    const checkOnce = async () => {
      if (!alive || inFlight) return
      inFlight = true
      try {
        const res = await api.get(`/api/payments/orders/${encodeURIComponent(orderId)}`)
        if (!alive) return
        if (res.order?.status === 'paid') {
          setOrder((prev) => (prev && prev.id === orderId ? { ...prev, ...res.order, status: 'paid' } : prev))
          if (paidHandledRef.current !== orderId) {
            paidHandledRef.current = orderId
            await refreshProfile()
            onPaidRef.current?.()
          }
        } else if (res.order?.status === 'cancelled') {
          setOrder((prev) => (prev && prev.id === orderId ? { ...prev, status: 'cancelled' } : prev))
          setError('Transaksi dibatalkan atau kedaluwarsa. Silakan buat transaksi baru.')
        }
      } catch {
        // ignore transient errors
      } finally {
        inFlight = false
      }
    }
    const id = setInterval(checkOnce, 3000)
    const onFocus = () => checkOnce()
    const onVis = () => {
      if (document.visibilityState === 'visible') checkOnce()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      alive = false
      clearInterval(id)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [open, order?.id, order?.status, refreshProfile])

  const handleCreateOrder = async () => {
    setError('')
    setCreating(true)
    try {
      const res = await api.post('/api/payments/orders', {
        packageId: selectedPkgId,
        sessionId,
      })
      paidHandledRef.current = null
      setOrder(anchorOrderExpiry(res.order))
      setWhatsapp(res.whatsappConfirm || payment.whatsappConfirm || '')
    } catch (err) {
      setError(err.message || 'Gagal membuat transaksi pembayaran.')
    } finally {
      setCreating(false)
    }
  }

  const handleCheckStatus = async () => {
    if (!order || order.status !== 'pending') return
    const orderId = order.id
    setChecking(true)
    setError('')
    try {
      const res = await api.get(`/api/payments/orders/${encodeURIComponent(orderId)}?force=1`)
      if (res.order?.status === 'paid') {
        setOrder((prev) => (prev && prev.id === orderId ? { ...prev, ...res.order, status: 'paid' } : prev))
        if (paidHandledRef.current !== orderId) {
          paidHandledRef.current = orderId
          await refreshProfile()
          onPaidRef.current?.()
        }
      } else if (res.order?.status === 'cancelled') {
        setOrder((prev) => (prev && prev.id === orderId ? { ...prev, status: 'cancelled' } : prev))
        setError('Transaksi ini telah dibatalkan atau kedaluwarsa. Silakan buat transaksi baru.')
      } else {
        setError('Pembayaran belum terkonfirmasi lunas. Selesaikan pembayaran lalu cek kembali.')
      }
    } catch (err) {
      setError(err.message || 'Gagal mengecek status pembayaran.')
    } finally {
      setChecking(false)
    }
  }

  const handleCancelOrder = async () => {
    if (!order || order.status !== 'pending') {
      setOrder(null)
      setError('')
      return
    }
    const orderId = order.id
    setCancelling(true)
    setError('')
    try {
      await api.post(`/api/payments/orders/${encodeURIComponent(orderId)}/cancel`, {})
      setOrder(null)
    } catch (err) {
      if (err?.status === 409 || err?.data?.status === 'paid') {
        setOrder((prev) => (prev && prev.id === orderId ? { ...prev, status: 'paid' } : prev))
        if (paidHandledRef.current !== orderId) {
          paidHandledRef.current = orderId
          await refreshProfile()
          onPaidRef.current?.()
        }
        return
      }
      setError(err.message || 'Gagal membatalkan pesanan.')
      await refreshProfile()
    } finally {
      setCancelling(false)
    }
  }

  const waDigits = String(whatsapp || '').replace(/[^0-9]/g, '')
  const waHref =
    waDigits && order
      ? `https://wa.me/${waDigits.startsWith('0') ? '62' + waDigits.slice(1) : waDigits}?text=${encodeURIComponent(
          `Halo Admin, saya membuat pesanan tiket ${order.id} (${order.packageName}) sebesar ${formatRupiah(order.totalPay)}.`
        )}`
      : null

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={order?.status === 'paid' ? 'Pembayaran Berhasil 😊' : 'Beli Tiket Ujian'}
      maxWidth="max-w-lg"
    >
      {order?.status === 'paid' ? (
        <PaymentSuccessView
          order={order}
          onContinue={onClose}
          buttonLabel="Lanjutkan Sekarang"
        />
      ) : order ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-line-strong bg-elevated/80 px-4 py-3 text-xs">
            <div>
              <div className="font-mono text-[11px] text-faint">{order.id}</div>
              <div className="font-bold text-fg">
                {order.packageName} (+{order.ticketsGrant} Tiket)
              </div>
            </div>
            <Badge tone={order.status === 'cancelled' ? 'bad' : 'warn'}>
              {order.status === 'cancelled' ? 'Dibatalkan' : 'Menunggu Bayar'}
            </Badge>
          </div>

          {order.status === 'pending' && order.method === 'qris_dynamic' && order.qrisPayload ? (
            <QrisPaymentCard
              orderId={order.id}
              qrisPayload={order.qrisPayload}
              totalPay={order.totalPay}
              amount={order.amount}
              uniqueCode={order.uniqueCode}
              merchantName={order.qrisMerchantName || payment.qrisMerchantName}
              expiresAt={order.expiresAt}
              localExpiresAt={order.localExpiresAt}
              remainingSec={order.remainingSec}
              compact
            />
          ) : order.status === 'pending' ? (
            <>
              <div className="rounded-2xl border border-line-strong bg-elevated p-4 text-center">
                <div className="text-xs font-semibold text-muted">Total Pembayaran</div>
                <div className="mt-1 text-3xl font-extrabold text-fg tabular-nums">
                  {formatRupiah(order.totalPay)}
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  Tiket ditambahkan otomatis ke akun Anda begitu pembayaran terverifikasi.
                </p>
              </div>

              {order.paymentUrl ? (
                <a
                  href={order.paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary w-full py-3"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>Bayar via Midtrans (QRIS / E-Wallet / VA)</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <div className="rounded-xl border badge-tone-warn p-4 text-xs leading-relaxed">
                  <p className="font-bold">Konfigurasi pembayaran belum aktif</p>
                  <p className="mt-1 text-muted">
                    Pesanan <strong className="font-mono text-fg">{order.id}</strong> sudah tercatat di database. Admin dapat
                    mengaktifkan QRIS / Midtrans di Panel Admin atau menyetujui pesanan ini secara manual.
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl border badge-tone-bad p-4 text-center text-xs">
              <p className="font-bold text-fg">Pesanan ini sudah dibatalkan atau kedaluwarsa</p>
              <p className="mt-1 text-muted">
                Jangan mentransfer atau men-scan kode QRIS dari pesanan ini. Buat pesanan baru untuk melanjutkan.
              </p>
            </div>
          )}

          {error && (
            <p className="rounded-xl border badge-tone-warn px-3 py-2 text-xs">
              {error}
            </p>
          )}

          {order.status === 'pending' ? (
            <>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={checking || cancelling}
                  onClick={handleCheckStatus}
                  className="btn-emerald flex-1 text-xs"
                >
                  {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  Cek Status Pembayaran
                </button>
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-ghost flex-1 text-xs"
                  >
                    <MessageCircle className="h-4 w-4 text-ok" />
                    Hubungi Admin
                  </a>
                )}
              </div>

              <button
                type="button"
                disabled={cancelling || checking}
                onClick={handleCancelOrder}
                className="btn-quiet w-full text-xs text-bad hover:text-bad"
              >
                {cancelling ? 'Membatalkan pesanan...' : 'Batalkan Pesanan & Pilih Paket Lain'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setOrder(null)
                setError('')
              }}
              className="btn-primary w-full text-xs"
            >
              Buat Pesanan Baru
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-elevated px-3.5 py-2.5 text-xs text-muted">
            <strong className="text-fg">Tarif Pemakaian Tiket:</strong> Latihan satuan TWK/TIU/TKP ={' '}
            <strong className="text-cyan">1 Tiket</strong> · SKD Penuh (110 soal) ={' '}
            <strong className="text-accent">3 Tiket</strong> · SKB Formasi (100 soal) ={' '}
            <strong className="text-accent">3 Tiket</strong>.
          </div>

          <div className="space-y-2.5">
            {packages.map((pkg) => {
              const selected = selectedPkgId === pkg.id
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setSelectedPkgId(pkg.id)}
                  className={clsx(
                    'flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border p-4 text-left transition',
                    selected
                      ? 'border-accent bg-accent-soft/75 ring-1 ring-accent/20'
                      : 'border-line bg-surface hover:border-line-strong hover:bg-elevated/60'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={clsx(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
                        selected ? 'border-accent/30 bg-accent text-on-accent' : 'badge-tone-neutral'
                      )}
                    >
                      <Ticket className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-fg">{pkg.name}</span>
                        {pkg.badge && <Badge tone="ok">{pkg.badge}</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        +{pkg.tickets} tiket permanen (tidak kedaluwarsa)
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-base font-extrabold text-fg tabular-nums">
                      {formatRupiah(pkg.price)}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-faint">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-ok" />
            {payment.mode === 'qris_dynamic'
              ? 'Pembayaran instan via QRIS (semua E-Wallet & M-Banking). Saldo tiket otomatis masuk setelah bayar.'
              : 'Pembayaran diproses aman melalui Midtrans. Saldo tiket terverifikasi di database server.'}
          </p>

          {error && (
            <p className="rounded-xl border badge-tone-bad px-3 py-2 text-xs">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="btn-ghost">
              Batal
            </button>
            <button
              type="button"
              disabled={creating || payment.enabled === false}
              onClick={handleCreateOrder}
              className="btn-primary px-6 disabled:opacity-50"
            >
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {payment.mode === 'qris_dynamic' ? 'Membuat QRIS...' : 'Menghubungkan Midtrans...'}
                </>
              ) : payment.mode === 'qris_dynamic' ? (
                'Lanjut Bayar via QRIS'
              ) : (
                'Bayar via Midtrans'
              )}
            </button>
          </div>
        </div>
      )}
    </ModalDialog>
  )
}
