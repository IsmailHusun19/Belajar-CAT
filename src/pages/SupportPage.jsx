import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Headphones,
  Bug,
  UserCog,
  Briefcase,
  CreditCard,
  Wallet,
  MessageSquare,
  Upload,
  X,
  Send,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Loader2,
  ArrowLeft,
  Image as ImageIcon,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import Badge from '../components/ui/Badge.jsx'
import { api } from '../lib/api.js'
import { useStore } from '../hooks/useStore.jsx'

const MAX_BYTES = 2 * 1024 * 1024 // 2 MB

const CATEGORIES = [
  {
    id: 'Bug Sistem',
    label: 'Bug Sistem',
    desc: 'Error, tombol bermasalah, atau tampilan rusak',
    placeholder: 'Contoh: Grafik dashboard tidak muncul di HP Android',
    icon: Bug,
    tone: 'text-bad border-bad/25 bg-bad/8',
  },
  {
    id: 'Masalah Akun & Login',
    label: 'Akun & Login',
    desc: 'Gagal masuk, lupa password, atau profil',
    placeholder: 'Contoh: Tidak bisa login / lupa password akun saya',
    icon: UserCog,
    tone: 'text-cyan border-cyan/25 bg-cyan/8',
  },
  {
    id: 'Request Formasi SKB',
    label: 'Request Formasi',
    desc: 'Usul penambahan formasi CPNS & soal SKB baru',
    placeholder: 'Contoh: Request Formasi SKB Pranata Keuangan APBN',
    icon: Briefcase,
    tone: 'text-ok border-ok/25 bg-ok/8',
  },
  {
    id: 'Pembayaran & Tiket',
    label: 'Pembayaran & Tiket',
    desc: 'Kendala order Midtrans atau saldo tiket',
    placeholder: 'Contoh: Pembayaran paket 3 tiket belum masuk ke saldo',
    icon: CreditCard,
    tone: 'text-warn border-warn/25 bg-warn/8',
  },
  {
    id: 'Referral & Withdraw DANA',
    label: 'Referral & DANA',
    desc: 'Aktivasi mitra, komisi, atau penarikan DANA',
    placeholder: 'Contoh: Mohon aktivasi link referral untuk akun saya',
    icon: Wallet,
    tone: 'text-violet border-violet/25 bg-violet/8',
  },
  {
    id: 'Saran & Lainnya',
    label: 'Saran & Lainnya',
    desc: 'Masukan fitur baru atau pertanyaan umum',
    placeholder: 'Contoh: Saran penambahan fitur pembahasan PDF',
    icon: MessageSquare,
    tone: 'text-accent border-accent/20 bg-accent-soft',
  },
]

/**
 * Validasi ketat file JPG/PNG di sisi klien (ekstensi + MIME + Magic Bytes biner) sebelum dikirim ke server.
 */
async function readAndValidateJpgPng(file) {
  if (!file) throw new Error('File tidak ditemukan.')

  const lowerName = String(file.name || '').toLowerCase()
  const extOk = lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg') || lowerName.endsWith('.png')
  const mime = String(file.type || '').toLowerCase()
  const mimeOk = mime === 'image/jpeg' || mime === 'image/png'

  if (!extOk || !mimeOk) {
    throw new Error('Format file ditolak. Hanya gambar berformat JPG atau PNG yang diperbolehkan demi keamanan.')
  }
  if (file.size > MAX_BYTES) {
    throw new Error(`Ukuran gambar terlalu besar (${(file.size / 1024 / 1024).toFixed(2)} MB). Maksimal 2 MB.`)
  }
  if (file.size < 12) {
    throw new Error('File gambar kosong atau rusak.')
  }

  const buf = await file.arrayBuffer()
  const bytes = new Uint8Array(buf, 0, Math.min(8, buf.byteLength))
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a

  if (!isJpeg && !isPng) {
    throw new Error('File ditolak demi keamanan: isi file bukan gambar JPG atau PNG asli.')
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'))
    reader.readAsDataURL(file)
  })

  const commaIdx = dataUrl.indexOf(',')
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl

  return {
    filename: file.name,
    mimeType: isPng ? 'image/png' : 'image/jpeg',
    sizeBytes: file.size,
    previewUrl: dataUrl,
    base64,
  }
}

export default function SupportPage() {
  const { activeProfile } = useStore()
  const fileInputRef = useRef(null)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [category, setCategory] = useState('Bug Sistem')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [attachment, setAttachment] = useState(null)
  const [fileError, setFileError] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sentResult, setSentResult] = useState(null)

  useEffect(() => {
    if (activeProfile) {
      setName((prev) => prev || activeProfile.name || '')
      setEmail((prev) => prev || activeProfile.email || '')
    }
  }, [activeProfile])

  const activeCategoryObj = CATEGORIES.find((c) => c.id === category) || CATEGORIES[0]

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    setFileError('')
    if (!file) return
    try {
      const validated = await readAndValidateJpgPng(file)
      setAttachment(validated)
    } catch (err) {
      setAttachment(null)
      setFileError(err.message || 'File gambar tidak valid.')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setFileError('')

    if (name.trim().length < 2) {
      setError('Masukkan nama lengkap Anda (minimal 2 karakter).')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError('Masukkan alamat email aktif yang valid agar kami bisa membalas pesan Anda.')
      return
    }
    if (subject.trim().length < 4) {
      setError('Masukkan subjek pesan minimal 4 karakter.')
      return
    }
    if (message.trim().length < 10) {
      setError('Tuliskan detail laporan/permintaan minimal 10 karakter.')
      return
    }

    setSubmitting(true)
    try {
      const res = await api.post('/api/support', {
        name: name.trim(),
        email: email.trim(),
        category,
        subject: subject.trim(),
        message: message.trim(),
        attachment: attachment
          ? {
              filename: attachment.filename,
              mimeType: attachment.mimeType,
              base64: attachment.base64,
            }
          : null,
      })
      setSentResult({
        ticketId: res.ticketId,
        category,
        subject: subject.trim(),
        attachmentName: res.attachmentName,
        emailSent: res.emailSent,
      })
      setSubject('')
      setMessage('')
      setAttachment(null)
    } catch (err) {
      setError(err.message || 'Gagal mengirim pesan dukungan.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AppShell>
      <div className="animate-fade-in mx-auto max-w-4xl space-y-5 sm:space-y-6">
        <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="label text-accent">Pusat Bantuan &amp; Layanan Pengguna</span>
              <Badge tone="cyan">
                <Headphones className="h-3 w-3" />
                Kontak Admin
              </Badge>
            </div>
            <h1 className="font-editorial mt-1.5 text-2xl font-semibold tracking-tight text-fg sm:text-4xl">
              Dukungan &amp; Kontak Kami
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
              Laporkan bug sistem, kendala akun, pembayaran, atau ajukan request formasi SKB baru. Pesan dan lampiran gambar Anda langsung diteruskan ke email Admin.
            </p>
          </div>
          <Link
            to={activeProfile ? '/dashboard' : '/'}
            className="btn-ghost min-h-[38px] shrink-0 self-start px-3.5 py-2 text-xs whitespace-nowrap sm:self-auto"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {activeProfile ? 'Kembali ke Dashboard' : 'Kembali ke Beranda'}
          </Link>
        </section>

        {sentResult ? (
          <section className="card relative overflow-hidden p-6 text-center sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-ok/25 bg-ok/10 text-ok">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-fg">Pesan Anda Berhasil Dikirim!</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted">
              Terima kasih telah menghubungi kami. Laporan Anda pada kategori{' '}
              <strong className="text-accent">{sentResult.category}</strong> telah tercatat dengan ID{' '}
              <code className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-xs font-semibold text-ok">
                {sentResult.ticketId}
              </code>{' '}
              {sentResult.emailSent
                ? 'dan telah diteruskan ke email Admin untuk segera ditindaklanjuti.'
                : 'di sistem kami untuk segera ditinjau oleh Admin (notifikasi email otomatis sedang nonaktif).'}
            </p>
            {sentResult.attachmentName && (
              <p className="mt-2 text-xs text-muted">
                Lampiran terverifikasi: <strong className="text-fg">{sentResult.attachmentName}</strong>
              </p>
            )}
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setSentResult(null)}
                className="btn-primary px-5 text-xs sm:text-sm"
              >
                Kirim Pesan Lain
              </button>
              <Link to={activeProfile ? '/dashboard' : '/'} className="btn-ghost px-5 text-xs sm:text-sm">
                {activeProfile ? 'Ke Dashboard' : 'Ke Halaman Masuk'}
              </Link>
            </div>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="card relative overflow-hidden space-y-5 p-4 sm:p-6">
            {/* 1. Pilih Kategori */}
            <div>
              <label className="label block">1. Pilih Kategori Laporan / Permintaan</label>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {CATEGORIES.map((c) => {
                  const Icon = c.icon
                  const selected = category === c.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={clsx(
                        'flex min-w-0 cursor-pointer flex-col items-start rounded-xl border p-3 text-left transition',
                        selected
                          ? 'border-accent bg-accent-soft/55 ring-1 ring-accent/20'
                          : 'border-line bg-surface hover:border-line-strong hover:bg-canvas'
                      )}
                    >
                      <span
                        className={clsx(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                          c.tone
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="mt-2 truncate text-xs font-bold text-fg sm:text-sm">{c.label}</div>
                      <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted">{c.desc}</div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 2. Identitas Pengirim */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sup-name" className="label block">
                  2. Nama Lengkap
                </label>
                <input
                  id="sup-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama lengkap Anda"
                  className="input mt-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="sup-email" className="label block">
                  3. Email Aktif (Untuk Balasan Admin)
                </label>
                <input
                  id="sup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="emailanda@gmail.com"
                  className="input mt-1.5 text-sm"
                />
              </div>
            </div>

            {/* 3. Subjek & Isi Pesan */}
            <div className="space-y-4">
              <div>
                <label htmlFor="sup-subject" className="label block">
                  4. Subjek / Judul Singkat ({activeCategoryObj.label})
                </label>
                <input
                  id="sup-subject"
                  type="text"
                  required
                  minLength={4}
                  maxLength={120}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={activeCategoryObj.placeholder}
                  className="input mt-1.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="sup-msg" className="label block">
                  5. Detail Pesan / Kronologi
                </label>
                <textarea
                  id="sup-msg"
                  rows={5}
                  required
                  minLength={10}
                  maxLength={3000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={
                    category === 'Request Formasi SKB'
                      ? 'Tuliskan nama formasi CPNS, jenjang (Ahli Pertama/Terampil/SLTA), dan instansi tujuan jika ada...'
                      : 'Jelaskan kendala, pesan error, atau detail permintaan Anda secara jelas agar cepat kami bantu...'
                  }
                  className="input mt-1.5 min-h-[128px] text-sm leading-relaxed"
                />
                <div className="mt-1 flex justify-between text-[11px] text-faint">
                  <span>Minimal 10 karakter</span>
                  <span className="tabular-nums">{message.length} / 3.000</span>
                </div>
              </div>
            </div>

            {/* 4. Upload Lampiran Gambar (KHUSUS JPG / PNG) */}
            <div className="space-y-2.5 rounded-2xl border border-line bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-accent" />
                  <span className="text-xs font-bold text-fg">Lampiran Screenshot / Gambar (Opsional)</span>
                </div>
                <Badge tone="ok" className="text-[10px]">
                  <ShieldCheck className="h-3 w-3" />
                  Khusus JPG / PNG · Maks. 2 MB
                </Badge>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                onChange={handleFileChange}
                className="hidden"
              />

              {!attachment ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong bg-surface px-4 py-6 text-center transition hover:border-accent/60 hover:bg-accent-soft/30"
                >
                  <Upload className="h-5 w-5 text-accent" />
                  <span className="text-xs font-semibold text-fg">
                    Klik untuk unggah gambar bukti / screenshot
                  </span>
                  <span className="text-[11px] text-faint">
                    Demi keamanan, hanya file asli berformat <strong>.JPG</strong> atau <strong>.PNG</strong> (maks. 2 MB) yang diterima.
                  </span>
                </button>
              ) : (
                <div className="flex flex-col gap-3 rounded-xl border border-ok/30 bg-surface p-3 sm:flex-row sm:items-center">
                  <img
                    src={attachment.previewUrl}
                    alt="Preview lampiran"
                    className="h-24 w-24 shrink-0 rounded-lg border border-line object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-fg">{attachment.filename}</div>
                    <div className="mt-0.5 text-[11px] font-medium text-ok tabular-nums">
                      Terverifikasi {attachment.mimeType === 'image/png' ? 'PNG' : 'JPG'} ·{' '}
                      {(attachment.sizeBytes / 1024).toFixed(1)} KB
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="btn-quiet min-h-[34px] self-start border border-bad/25 bg-bad/8 px-3 py-1.5 text-xs text-bad hover:bg-bad/15 sm:self-center"
                  >
                    <X className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>
              )}

              {fileError && (
                <div className="flex items-start gap-2 rounded-xl border border-bad/30 bg-bad/8 p-3 text-xs text-bad">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
                  <span>{fileError}</span>
                </div>
              )}
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-bad/30 bg-bad/8 p-3.5 text-xs text-bad">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col items-stretch justify-between gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
              <p className="text-[11px] text-faint">
                Pesan Anda akan dikirim langsung ke email pengelola untuk ditindaklanjuti.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary min-h-[42px] px-6 text-xs sm:text-sm"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Mengirim Pesan...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Kirim Pesan Dukungan
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  )
}
