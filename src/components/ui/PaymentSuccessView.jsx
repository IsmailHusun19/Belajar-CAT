import { CheckCircle2, Ticket } from 'lucide-react'
import Badge from './Badge.jsx'

function formatRupiah(n) {
  return `Rp ${Number(n || 0).toLocaleString('id-ID')}`
}

export default function PaymentSuccessView({ order, onContinue, buttonLabel = 'Selesai & Lanjutkan' }) {
  if (!order) return null

  return (
    <div className="space-y-4 py-1 text-center sm:py-2">
      <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-ok/40 bg-ok/12 shadow-sm sm:h-18 sm:w-18">
        <span className="text-3xl leading-none select-none sm:text-4xl" role="img" aria-label="Senyum">
          😊
        </span>
        <span className="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-ok text-on-accent sm:h-7 sm:w-7">
          <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </span>
      </div>

      <div className="space-y-1.5">
        <h3 className="font-editorial text-lg font-semibold leading-snug text-fg sm:text-2xl">
          Pembayaran Berhasil, Terima Kasih! 😊
        </h3>
        <p className="mx-auto max-w-sm text-xs leading-relaxed text-muted sm:text-sm">
          Terima kasih sudah bertransaksi di <strong className="text-fg">SiapCAT</strong>. Saldo{' '}
          <strong className="text-ok">+{Number(order.ticketsGrant || 0)} tiket</strong> dari{' '}
          <strong className="text-fg">{order.packageName}</strong> sudah otomatis masuk ke akun Anda.
        </p>
      </div>

      <div className="rounded-xl border border-ok/25 bg-ok/8 p-3 text-left text-xs sm:p-3.5">
        <div className="flex items-start justify-between gap-3">
          <span className="shrink-0 text-muted">No. Pesanan</span>
          <span className="break-all text-right font-mono text-[11px] font-semibold text-fg sm:text-xs">{order.id}</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="shrink-0 text-muted">Paket Tiket</span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-fg">
            <Ticket className="h-3.5 w-3.5 shrink-0 text-accent" />
            +{Number(order.ticketsGrant || 0)} Tiket
          </span>
        </div>
        {Number(order.totalPay || order.amount || 0) > 0 && (
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="shrink-0 text-muted">Total Dibayar</span>
            <span className="whitespace-nowrap font-mono font-bold text-fg tabular-nums">
              {formatRupiah(order.totalPay || order.amount)}
            </span>
          </div>
        )}
        <div className="mt-2 flex items-center justify-between gap-3 border-t border-ok/20 pt-2">
          <span className="shrink-0 text-muted">Status</span>
          <Badge tone="ok" className="whitespace-nowrap">Lunas</Badge>
        </div>
      </div>

      <button type="button" onClick={onContinue} className="btn-emerald min-h-[44px] w-full py-2.5 text-sm">
        {buttonLabel}
      </button>
    </div>
  )
}
