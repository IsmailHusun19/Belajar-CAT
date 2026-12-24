import { useEffect, useMemo, useRef, useState } from 'react'
import jsQR from 'jsqr'
import QRCode from 'qrcode'
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Upload,
} from 'lucide-react'
import Badge from '../ui/Badge.jsx'
import { api } from '../../lib/api.js'
import { buildDynamicQris, parseQrisInfo } from '../../lib/qris.js'
import { formatDateShort } from '../../lib/shuffle.js'

function decodeQrisFromImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca file gambar QRIS.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'))
      img.onload = () => {
        // Coba beberapa skala agar gambar tangkapan layar resolusi tinggi maupun kecil tetap terbaca
        const sizes = [Math.min(1200, Math.max(img.width, img.height)), 800, 500]
        for (const maxSide of sizes) {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
          const w = Math.max(1, Math.round(img.width * scale))
          const h = Math.max(1, Math.round(img.height * scale))
          const canvas = document.createElement('canvas')
          canvas.width = w
          canvas.height = h
          const ctx = canvas.getContext('2d', { willReadFrequently: true })
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, w, h)
          ctx.drawImage(img, 0, 0, w, h)
          const imageData = ctx.getImageData(0, 0, w, h)
          const decoded = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' })
          if (decoded?.data) {
            resolve(String(decoded.data).trim())
            return
          }
        }
        reject(new Error('Kode QR tidak terbaca dari gambar ini. Crop lebih dekat ke kotak QRIS atau tempel teks QRIS secara manual.'))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

export default function AdminQrisConfigCard({
  paymentCfg,
  setPaymentCfg,
  onRegenerateToken,
  savingPayment,
  onToast,
}) {
  const fileRef = useRef(null)
  const [scanningImg, setScanningImg] = useState(false)
  const [previewQrUrl, setPreviewQrUrl] = useState('')
  const [copiedKey, setCopiedKey] = useState('')
  const [testText, setTestText] = useState('Pembayaran QRIS sebesar Rp 5.137 berhasil diterima')
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  const qrisInfo = useMemo(
    () => (paymentCfg.qrisStaticPayload ? parseQrisInfo(paymentCfg.qrisStaticPayload) : null),
    [paymentCfg.qrisStaticPayload]
  )

  useEffect(() => {
    let active = true
    if (!qrisInfo?.valid) {
      setPreviewQrUrl('')
      return
    }
    try {
      const sampleDyn = buildDynamicQris(qrisInfo.payload, 5137)
      QRCode.toDataURL(sampleDyn, { width: 180, margin: 1, errorCorrectionLevel: 'M' })
        .then((url) => {
          if (active) setPreviewQrUrl(url)
        })
        .catch(() => {
          if (active) setPreviewQrUrl('')
        })
    } catch {
      setPreviewQrUrl('')
    }
    return () => {
      active = false
    }
  }, [qrisInfo])

  const webhookUrl = `${window.location.origin}/api/payments/qris-notify`
  const webhookToken = paymentCfg.qrisWebhookToken || ''
  const macroPlainBody = '[not_title] - [notification]'

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((cur) => (cur === key ? '' : cur)), 1800)
    } catch {
      // ignore
    }
  }

  const handleUploadQrisImage = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setScanningImg(true)
    try {
      const raw = await decodeQrisFromImageFile(file)
      const check = parseQrisInfo(raw)
      if (!check.valid) {
        onToast?.(`QR terbaca tetapi bukan QRIS valid: ${check.error}`)
        return
      }
      setPaymentCfg((p) => ({
        ...p,
        qrisStaticPayload: check.payload,
        qrisMerchantName: check.merchantName,
        qrisMerchantCity: check.merchantCity,
      }))
      onToast?.(`QRIS terbaca (${check.merchantName}) — klik "Simpan Konfigurasi" untuk mengaktifkan!`)
    } catch (err) {
      onToast?.(err.message || 'Gagal membaca gambar QRIS.')
    } finally {
      setScanningImg(false)
      e.target.value = ''
    }
  }

  const handleTestParser = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await api.post('/api/admin/payment/test-qris-notify', { text: testText })
      setTestResult(res)
    } catch (err) {
      setTestResult({ error: err.message || 'Gagal menguji parser notifikasi.' })
    } finally {
      setTesting(false)
    }
  }

  const lastNotify = paymentCfg.qrisLastNotify
  const notifyLogs = Array.isArray(paymentCfg.qrisNotifyLogs) && paymentCfg.qrisNotifyLogs.length
    ? paymentCfg.qrisNotifyLogs
    : lastNotify
      ? [lastNotify]
      : []

  return (
    <div className="space-y-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/8 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-emerald-200">
          <QrCode className="h-4 w-4 text-emerald-400" />
          <span>QRIS Mandiri Dinamis + Auto-Webhook MacroDroid</span>
        </div>
        <Badge tone={qrisInfo?.valid ? 'ok' : 'warn'}>
          {qrisInfo?.valid ? `QRIS Valid · ${qrisInfo.merchantName}` : 'QRIS Belum Diisi'}
        </Badge>
      </div>

      {/* Upload gambar QRIS atau tempel string */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="label block">String QRIS Statis Anda (EMVCo 000201...)</label>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleUploadQrisImage}
              className="hidden"
            />
            <button
              type="button"
              disabled={scanningImg}
              onClick={() => fileRef.current?.click()}
              className="btn-emerald min-h-[32px] px-3 py-1 text-xs"
            >
              {scanningImg ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              {scanningImg ? 'Membaca QRIS...' : 'Scan dari Gambar QRIS'}
            </button>
          </div>
        </div>

        <textarea
          rows={3}
          value={paymentCfg.qrisStaticPayload || ''}
          onChange={(e) => setPaymentCfg((p) => ({ ...p, qrisStaticPayload: e.target.value }))}
          placeholder="Upload gambar QRIS Anda lewat tombol di atas, atau tempel string QRIS diawali 000201..."
          className="input py-2 font-mono text-[11px] leading-relaxed"
        />

        {qrisInfo && !qrisInfo.valid && (
          <p className="rounded-lg border badge-tone-bad px-3 py-2 text-[11px]">{qrisInfo.error}</p>
        )}

        {qrisInfo?.valid && previewQrUrl && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-canvas/80 p-3 sm:flex-row sm:text-left">
            <img
              src={previewQrUrl}
              alt="Preview QRIS Dinamis Rp 5.137"
              className="h-24 w-24 shrink-0 rounded-lg bg-white p-1.5"
            />
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{qrisInfo.merchantName}{qrisInfo.merchantCity ? ` · ${qrisInfo.merchantCity}` : ''}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-muted">
                Contoh QRIS Dinamis di kiri sudah dikunci ke nominal <strong className="text-fg">Rp 5.137</strong> (tag 54 + CRC16). Anda bisa langsung tes scan pakai kamera DANA/GoPay/M-Banking untuk memastikan nominal otomatis terisi.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Webhook URL & Token MacroDroid */}
      <div className="space-y-3 border-t border-emerald-400/20 pt-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-fg">
            <Smartphone className="h-3.5 w-3.5 text-sky-400" />
            <span>Koneksi Webhook HP Android (MacroDroid)</span>
          </div>
          {lastNotify ? (
            <Badge
              tone={
                lastNotify.status === 'settled' || lastNotify.status === 'recovered_settled'
                  ? 'ok'
                  : lastNotify.status === 'duplicate_paid_qris'
                    ? 'bad'
                    : 'cyan'
              }
            >
              Ping terakhir: {formatDateShort(lastNotify.at)} ({lastNotify.status})
            </Badge>
          ) : (
            <Badge tone="neutral">Belum ada ping dari MacroDroid</Badge>
          )}
        </div>

        <div>
          <label className="label block">Webhook URL (Method: POST)</label>
          <div className="mt-1 flex gap-2">
            <input
              type="text"
              readOnly
              value={webhookUrl}
              className="input min-h-[36px] flex-1 py-1.5 font-mono text-xs text-emerald-300"
            />
            <button
              type="button"
              onClick={() => copyText('url', webhookUrl)}
              className="btn-ghost min-h-[36px] px-3 py-1 text-xs"
            >
              {copiedKey === 'url' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'url' ? 'Tersalin' : 'Salin'}
            </button>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label className="label block">Webhook Secret Token</label>
            <button
              type="button"
              disabled={savingPayment}
              onClick={onRegenerateToken}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-amber-300 hover:underline disabled:opacity-50"
            >
              <RefreshCw className="h-3 w-3" />
              Acak Token Baru
            </button>
          </div>
          <div className="mt-1 flex gap-2">
            <input
              type="text"
              readOnly
              value={webhookToken}
              className="input min-h-[36px] flex-1 py-1.5 font-mono text-xs text-amber-200"
            />
            <button
              type="button"
              onClick={() => copyText('token', webhookToken)}
              className="btn-ghost min-h-[36px] px-3 py-1 text-xs"
            >
              {copiedKey === 'token' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'token' ? 'Tersalin' : 'Salin'}
            </button>
          </div>
        </div>

        {/* Panduan Setting MacroDroid */}
        <details className="rounded-xl border border-line bg-canvas/75 p-3 text-xs">
          <summary className="cursor-pointer font-bold text-fg select-none">
            Panduan Setting MacroDroid di HP Android (1× Saja, 2 Menit)
          </summary>
          <ol className="mt-2.5 list-decimal space-y-2 pl-4 text-[11px] leading-relaxed text-muted">
            <li>
              Buka <strong className="text-fg">MacroDroid</strong> → klik <strong className="text-fg">Add Macro</strong>. Izinkan <strong className="text-fg">Notification Access</strong> &amp; setel baterai ke <strong className="text-fg">Unrestricted</strong>.
            </li>
            <li>
              <strong className="text-fg">Trigger (Merah):</strong> pilih <code className="text-sky-300">Device Events → Notification → Notification Received</code> → <code className="text-sky-300">Select Application(s)</code> → centang aplikasi QRIS Anda (GoPay Merchant / DANA Bisnis / ShopeePay / Bank).
            </li>
            <li>
              <strong className="text-fg">Action (Biru):</strong> pilih <code className="text-sky-300">Web Interactions → HTTP Request</code> → Request Method: <strong className="text-fg">POST</strong> → URL: tempel <strong className="text-emerald-300">Webhook URL</strong> di atas.
            </li>
            <li>
              Pada tab <strong className="text-fg">Header Params</strong>, tambah 1 header baru:
              <div className="mt-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-faint">Param Name:</span>
                  <code className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-sky-300">X-Webhook-Token</code>
                  <button
                    type="button"
                    onClick={() => copyText('hdrName', 'X-Webhook-Token')}
                    className="btn-ghost min-h-[24px] px-2 py-0.5 text-[10px]"
                  >
                    {copiedKey === 'hdrName' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
                <div className="text-[10px] text-muted">
                  Param Value: tempel <strong className="text-amber-200">Webhook Secret Token</strong> di atas.
                </div>
              </div>
            </li>
            <li>
              Pada tab <strong className="text-fg">Content Body</strong> pilih <code className="text-sky-300">text/plain</code> (anti error saat notif HP 2 baris atau bertanda kutip). Lalu tekan tombol <strong className="text-fg">... (Magic Text)</strong> di kanan kolom dan pilih <em>Notification Title</em> + <em>Notification Text</em>, atau tempel sintaks resmi kurung siku ini:
              <div className="mt-1.5 flex items-start gap-2">
                <code className="block flex-1 overflow-x-auto rounded-lg border border-line bg-surface p-2 font-mono text-[10px] text-emerald-300 break-all">
                  {macroPlainBody}
                </code>
                <button
                  type="button"
                  onClick={() => copyText('body', macroPlainBody)}
                  className="btn-ghost min-h-[30px] shrink-0 px-2.5 py-1 text-[11px]"
                >
                  {copiedKey === 'body' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                </button>
              </div>
            </li>
            <li>
              Beri nama macro (misal <em>Auto QRIS SiapCAT</em>) lalu tekan ikon <strong className="text-fg">Simpan</strong>. Selesai!
            </li>
          </ol>
        </details>

        {notifyLogs.length > 0 && (
          <div className="space-y-2 rounded-xl border border-line bg-canvas/60 p-3 text-[11px] text-muted">
            <div className="flex items-center justify-between gap-2 font-semibold text-fg">
              <span>Riwayat Notifikasi Masuk dari HP ({notifyLogs.length} terakhir)</span>
            </div>
            <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
              {notifyLogs.map((item, idx) => {
                const isDupPaid = item.status === 'duplicate_paid_qris'
                const isSettled = item.status === 'settled' || item.status === 'recovered_settled'
                return (
                <div
                  key={`${item.at}-${idx}`}
                  className={
                    isDupPaid
                      ? 'rounded-lg border border-rose-400/45 bg-rose-500/10 p-2'
                      : 'rounded-lg border border-line/70 bg-surface/60 p-2'
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                    <span className="font-semibold text-fg">{formatDateShort(item.at)}</span>
                    <span className={isDupPaid ? 'font-mono font-bold text-rose-300' : isSettled ? 'font-mono text-emerald-300' : 'font-mono text-amber-300'}>
                      {isDupPaid ? 'TRANSFER ULANG QRIS LAMA' : item.status}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-sky-300 break-all">
                    &ldquo;{item.rawSnippet || '(kosong)'}&rdquo;
                  </div>
                  <div className="mt-1 flex flex-wrap gap-3 text-[10px]">
                    <span>
                      Nominal:{' '}
                      <strong className={isDupPaid ? 'text-rose-200' : 'text-emerald-300'}>
                        {(item.extractedAmounts || []).map((n) => `Rp ${Number(n).toLocaleString('id-ID')}`).join(', ') || '-'}
                      </strong>
                    </span>
                    {item.matchedOrderId && (
                      <span>
                        {isDupPaid ? 'QRIS Lama Milik: ' : 'Order: '}
                        <strong className={isDupPaid ? 'text-rose-200' : 'text-emerald-300'}>
                          {item.matchedProfileName ? `${item.matchedProfileName} (${item.matchedOrderId})` : item.matchedOrderId}
                        </strong>
                      </span>
                    )}
                  </div>
                  {isDupPaid && (
                    <div className="mt-1 text-[10px] text-rose-200">
                      Pembeli men-scan ulang QRIS yang sudah lunas. Tambah tiket manual atau kembalikan dana ke pengirim di atas.
                    </div>
                  )}
                </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Tes Parser Notifikasi */}
        <div className="rounded-xl border border-line bg-canvas/55 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-fg">
            <KeyRound className="h-3.5 w-3.5 text-sky-400" />
            <span>Simulasi Cek Parser Notifikasi (Tanpa Mengubah Order)</span>
          </div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              placeholder="Contoh: Pembayaran QRIS Rp 5.137 berhasil diterima"
              className="input min-h-[36px] flex-1 py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={testing}
              onClick={handleTestParser}
              className="btn-ghost min-h-[36px] px-3 py-1.5 text-xs"
            >
              {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5 text-sky-400" />}
              Tes Baca
            </button>
          </div>
          {testResult && (
            <div className="mt-2 text-[11px]">
              {testResult.error ? (
                <span className="text-rose-300">{testResult.error}</span>
              ) : testResult.rejectedReason === 'promo' ? (
                <span className="text-amber-300">Diabaikan (terdeteksi sebagai notifikasi promo / iklan / cashback).</span>
              ) : testResult.rejectedReason === 'outgoing' || testResult.rejectedOutgoing ? (
                <span className="text-amber-300">Diabaikan (terdeteksi sebagai transaksi keluar / debit).</span>
              ) : testResult.rejectedReason === 'not_incoming' ? (
                <span className="text-amber-300">Diabaikan (bukan notifikasi pembayaran masuk — tidak ada kata kunci uang diterima/masuk).</span>
              ) : (
                <span className="text-emerald-300">
                  Nominal terbaca:{' '}
                  <strong>
                    {(testResult.extractedAmounts || []).map((n) => `Rp ${Number(n).toLocaleString('id-ID')}`).join(', ') || 'Tidak ada'}
                  </strong>
                  {testResult.matchingOrder
                    ? ` → Cocok dengan order pending ${testResult.matchingOrder.id} (${testResult.matchingOrder.profileName})`
                    : ' (belum ada order pending dengan nominal ini)'}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
