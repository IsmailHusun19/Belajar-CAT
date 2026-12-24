import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { AlertTriangle, Check, Clock, Copy, Download, Loader2, QrCode } from 'lucide-react'
import clsx from 'clsx'

function formatRupiah(n) {
  return `Rp ${Number(n || 0).toLocaleString('id-ID')}`
}

function formatCountdown(msLeft) {
  const totalSec = Math.max(0, Math.floor(msLeft / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':')
}

export default function QrisPaymentCard({
  orderId,
  qrisPayload,
  totalPay,
  amount,
  uniqueCode = 0,
  merchantName = '',
  expiresAt = null,
  localExpiresAt = null,
  remainingSec = null,
  compact = false,
}) {
  const [dataUrl, setDataUrl] = useState('')
  const [cardBlobUrl, setCardBlobUrl] = useState('')
  const [cardBlob, setCardBlob] = useState(null)
  const [copiedAmt, setCopiedAmt] = useState(false)
  const [msLeft, setMsLeft] = useState(() => {
    if (localExpiresAt !== null && localExpiresAt !== undefined && Number.isFinite(Number(localExpiresAt))) {
      return Math.max(0, Number(localExpiresAt) - Date.now())
    }
    if (remainingSec !== null && remainingSec !== undefined && Number.isFinite(Number(remainingSec))) {
      return Math.max(0, Math.floor(Number(remainingSec)) * 1000)
    }
    if (!expiresAt) return null
    const diff = new Date(expiresAt).getTime() - Date.now()
    return Number.isFinite(diff) ? Math.max(0, diff) : null
  })

  useEffect(() => {
    let target = null
    if (localExpiresAt !== null && localExpiresAt !== undefined && Number.isFinite(Number(localExpiresAt))) {
      // Pakai jangkar tetap saat respons server diterima agar buka-tutup riwayat tidak mereset timer mundur
      target = Number(localExpiresAt)
    } else if (remainingSec !== null && remainingSec !== undefined && Number.isFinite(Number(remainingSec))) {
      // Jangkar waktu mundur ke sisa detik dari server agar kebal jam HP pembeli yang melenceng
      target = Date.now() + Math.max(0, Math.floor(Number(remainingSec))) * 1000
    } else if (expiresAt) {
      const t = new Date(expiresAt).getTime()
      if (Number.isFinite(t)) target = t
    }
    if (target === null) {
      setMsLeft(null)
      return
    }
    const tick = () => setMsLeft(Math.max(0, target - Date.now()))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [orderId, localExpiresAt, remainingSec, expiresAt])

  useEffect(() => {
    let active = true
    if (!qrisPayload) {
      setDataUrl('')
      return
    }
    QRCode.toDataURL(qrisPayload, {
      width: compact ? 240 : 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0d1114', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url)
      })
      .catch(() => {
        if (active) setDataUrl('')
      })
    return () => {
      active = false
    }
  }, [qrisPayload, compact])

  // Pre-render kartu PNG berlabel menjadi Blob agar tombol Unduh jalan sinkron (ramah iOS Safari, Firefox & WebView)
  useEffect(() => {
    let alive = true
    let createdUrl = ''
    if (!dataUrl) {
      setCardBlob(null)
      setCardBlobUrl('')
      return
    }
    const img = new Image()
    img.onload = () => {
      if (!alive) return
      try {
        const w = 360
        const h = 452
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = '#0f172a'
        ctx.font = '700 15px system-ui, -apple-system, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('SIAPCAT · QRIS 1× BAYAR', w / 2, 30)
        if (merchantName) {
          ctx.fillStyle = '#475569'
          ctx.font = '600 12px system-ui, -apple-system, sans-serif'
          ctx.fillText(merchantName.slice(0, 36), w / 2, 50)
        }
        ctx.drawImage(img, 40, 62, 280, 280)
        ctx.fillStyle = '#0f172a'
        ctx.font = '800 22px system-ui, -apple-system, sans-serif'
        ctx.fillText(formatRupiah(totalPay), w / 2, 372)
        if (orderId) {
          ctx.fillStyle = '#475569'
          ctx.font = '600 12px monospace'
          ctx.fillText(`Order: ${orderId}`, w / 2, 396)
        }
        ctx.fillStyle = '#b91c1c'
        ctx.font = '700 12px system-ui, -apple-system, sans-serif'
        ctx.fillText('Hanya untuk 1× bayar · Jangan scan ulang!', w / 2, 426)

        canvas.toBlob((blob) => {
          if (!alive || !blob) return
          createdUrl = URL.createObjectURL(blob)
          setCardBlob(blob)
          setCardBlobUrl(createdUrl)
        }, 'image/png')
      } catch {
        // fallback ke dataUrl saat unduh
      }
    }
    img.src = dataUrl
    return () => {
      alive = false
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [dataUrl, merchantName, totalPay, orderId])

  const handleCopyAmount = async () => {
    const val = String(Math.round(Number(totalPay || 0)))
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(val)
      } else {
        throw new Error('clipboard_unavailable')
      }
      setCopiedAmt(true)
      setTimeout(() => setCopiedAmt(false), 1800)
    } catch {
      // Fallback untuk iOS/Android WebView (WA/IG) yang memblokir navigator.clipboard
      try {
        const ta = document.createElement('textarea')
        ta.value = val
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        ta.setSelectionRange(0, val.length)
        const ok = document.execCommand('copy')
        document.body.removeChild(ta)
        if (ok) {
          setCopiedAmt(true)
          setTimeout(() => setCopiedAmt(false), 1800)
        }
      } catch {
        // ignore
      }
    }
  }

  const handleDownloadQr = async () => {
    if (!dataUrl || isExpired) return
    const filename = `QRIS-${orderId || 'SiapCAT'}-${Math.round(Number(totalPay || 0))}.png`
    // Di iOS Safari/WebView, Web Share API dengan file jauh lebih andal untuk simpan ke Galeri
    try {
      if (cardBlob && typeof File !== 'undefined' && navigator.canShare) {
        const file = new File([cardBlob], filename, { type: 'image/png' })
        if (navigator.canShare({ files: [file] }) && /iPad|iPhone|iPod/i.test(navigator.userAgent)) {
          await navigator.share({ files: [file], title: 'QRIS SiapCAT' })
          return
        }
      }
    } catch {
      // user cancelled share atau tidak didukung -> lanjut fallback download link
    }
    const href = cardBlobUrl || dataUrl
    const a = document.createElement('a')
    a.href = href
    a.download = filename
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const isExpired = msLeft !== null && msLeft <= 0
  const isUrgent = msLeft !== null && msLeft > 0 && msLeft <= 10 * 60 * 1000

  return (
    <div className="rounded-2xl border border-line-strong bg-elevated p-3.5 text-center sm:p-4">
      <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs font-bold text-fg">
        <QrCode className="h-4 w-4 text-accent" />
        <span>Scan QRIS — Nominal Otomatis Terkunci</span>
      </div>
      {merchantName && (
        <div className="mt-0.5 text-[11px] font-semibold text-muted">{merchantName}</div>
      )}

      {msLeft !== null && (
        <div className="mt-2 flex justify-center">
          <span
            className={clsx(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums',
              isExpired
                ? 'badge-tone-bad'
                : isUrgent
                  ? 'badge-tone-warn'
                  : 'border-line-strong bg-surface text-muted'
            )}
          >
            <Clock className="h-3 w-3" />
            {isExpired ? 'QRIS Kedaluwarsa — Buat Pesanan Baru' : `Berlaku ${formatCountdown(msLeft)}`}
          </span>
        </div>
      )}

      <div className="mt-3 flex justify-center">
        {isExpired ? (
          <div className="flex h-48 w-48 max-w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-rose-500/60 bg-rose-500/10 p-4 text-center sm:h-56 sm:w-56">
            <AlertTriangle className="h-8 w-8 text-rose-400 sm:h-9 sm:w-9" />
            <div className="text-xs font-extrabold tracking-wide text-rose-300 uppercase">
              QRIS Kedaluwarsa
            </div>
            <p className="text-[11px] leading-relaxed text-rose-200/90">
              Jangan di-scan atau transfer ulang. Tutup popup lalu buat pesanan baru untuk mendapatkan kode QRIS baru.
            </p>
          </div>
        ) : (
          <div className="inline-flex max-w-full flex-col items-center rounded-2xl bg-white p-2.5 shadow-sm sm:p-3">
            {dataUrl ? (
              <img
                src={dataUrl}
                alt={`QRIS ${formatRupiah(totalPay)}`}
                className={compact ? 'h-44 w-44 max-w-full object-contain sm:h-52 sm:w-52' : 'h-48 w-48 max-w-full object-contain sm:h-56 sm:w-56'}
              />
            ) : (
              <div className="flex h-44 w-44 items-center justify-center text-slate-500 sm:h-52 sm:w-52">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            )}
            <div className="mt-1.5 text-[10px] font-bold tracking-wider text-slate-700 uppercase">
              QRIS · Semua E-Wallet &amp; M-Banking
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 space-y-1 sm:mt-3.5">
        <div className="text-[11px] font-semibold text-muted">Total Bayar Persis</div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="font-mono text-xl font-extrabold text-fg tabular-nums sm:text-3xl">
            {formatRupiah(totalPay)}
          </span>
          <button
            type="button"
            onClick={handleCopyAmount}
            title="Salin nominal"
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-line-strong bg-surface px-2.5 text-[11px] font-semibold text-muted transition hover:text-fg"
          >
            {copiedAmt ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedAmt ? 'Tersalin' : 'Salin'}</span>
          </button>
        </div>
        {Number(uniqueCode) > 0 && Number(amount) > 0 && (
          <p className="text-[11px] text-faint tabular-nums">
            Harga paket {formatRupiah(amount)} + kode unik <strong className="text-accent">+{uniqueCode}</strong> untuk verifikasi otomatis
          </p>
        )}
      </div>

      {!isExpired && dataUrl && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleDownloadQr}
            className="btn-ghost min-h-[34px] px-3 py-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5 text-accent" />
            Simpan Gambar QRIS (Scan dari Galeri)
          </button>
        </div>
      )}

      <p className={clsx('mt-3 flex items-center justify-center gap-1.5 text-[11px]', isExpired ? 'text-bad' : 'text-ok')}>
        <span className={clsx('h-2 w-2 rounded-full', isExpired ? 'bg-bad' : 'bg-ok animate-pulse')} />
        {isExpired
          ? 'Batas waktu habis. Jangan transfer ke QRIS ini — silakan buat pesanan baru.'
          : 'Menunggu pembayaran — tiket otomatis masuk beberapa detik setelah bayar'}
      </p>

      {!isExpired && (
        <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1.5 text-[10px] font-medium text-amber-200">
          1 kode QRIS hanya berlaku untuk <strong>1× bayar</strong>. Jangan scan ulang gambar QRIS dari transaksi sebelumnya.
        </p>
      )}
    </div>
  )
}
