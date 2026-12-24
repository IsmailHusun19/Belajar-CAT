import { useEffect, useState } from 'react'
import { Heart, Copy, Check, ExternalLink, Download, Loader2 } from 'lucide-react'
import ModalDialog from './ModalDialog.jsx'
import { api } from '../../lib/api.js'

let _cachedDonationQris = ''

export default function DonationModal({ open, onClose, donation }) {
  const [copiedIdx, setCopiedIdx] = useState(null)
  const [lazyQris, setLazyQris] = useState(_cachedDonationQris)
  const [loadingQris, setLoadingQris] = useState(false)

  const qrisSrc = donation?.qrisImage || lazyQris
  const shouldFetchQris = Boolean(open && donation?.enabled && donation?.hasQrisImage && !qrisSrc)

  useEffect(() => {
    if (!shouldFetchQris) return
    let active = true
    setLoadingQris(true)
    api
      .get('/api/donation/qris')
      .then((res) => {
        if (res?.qrisImage) {
          _cachedDonationQris = res.qrisImage
          if (active) setLazyQris(res.qrisImage)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingQris(false)
      })
    return () => {
      active = false
    }
  }, [shouldFetchQris])

  if (!donation?.enabled) return null

  const handleCopy = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedIdx(idx)
      setTimeout(() => setCopiedIdx(null), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  const safeCtaUrl = (() => {
    const raw = String(donation.ctaUrl || '').trim()
    if (!raw) return ''
    try {
      const u = new URL(raw)
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''
    } catch {
      return ''
    }
  })()

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={donation.title || 'Dukung Pengembangan'}
      maxWidth="max-w-md"
      actions={
        <button type="button" autoFocus onClick={onClose} className="btn-ghost w-full sm:w-auto">
          Tutup
        </button>
      }
    >
      <div className="space-y-4">
        {donation.description && (
          <p className="text-xs leading-relaxed text-muted sm:text-sm">{donation.description}</p>
        )}

        {(qrisSrc || loadingQris) && (
          <div className="flex flex-col items-center rounded-2xl border border-line-strong bg-white p-4 shadow-inner">
            {qrisSrc ? (
              <>
                <img
                  src={qrisSrc}
                  alt="QRIS Donasi"
                  className="h-auto max-h-80 w-auto max-w-[280px] rounded-lg object-contain"
                />
                <span className="mt-2.5 text-center text-[11px] font-semibold text-slate-600">
                  Scan QRIS menggunakan e-Wallet atau Mobile Banking
                </span>
                <a
                  href={qrisSrc}
                  download="qris-donasi-simulasi-cpns.jpg"
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh QRIS
                </a>
              </>
            ) : (
              <div className="flex h-48 w-48 items-center justify-center text-slate-500">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            )}
          </div>
        )}

        {Array.isArray(donation.accounts) && donation.accounts.length > 0 && (
          <div className="space-y-2">
            <span className="label block">Rekening / E-Wallet</span>
            {donation.accounts.map((acc, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-xl border border-line-strong/80 bg-elevated/80 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-fg">{acc.provider}</div>
                  <div className="font-mono text-sm font-semibold text-accent">{acc.number}</div>
                  {acc.holder && <div className="text-[11px] text-faint">a.n. {acc.holder}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(acc.number, idx)}
                  className="btn-ghost min-h-[36px] shrink-0 px-2.5 py-1.5 text-xs"
                >
                  {copiedIdx === idx ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-ok" />
                      Disalin
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Salin
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        )}

        {safeCtaUrl && (
          <a
            href={safeCtaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary w-full"
          >
            <Heart className="h-4 w-4" />
            <span>{donation.ctaLabel || 'Buka Halaman Donasi'}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </ModalDialog>
  )
}
