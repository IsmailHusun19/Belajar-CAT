import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Copy,
  Check,
  Users,
  CheckCircle2,
  Wallet,
  Clock,
  Loader2,
  Lock,
  Sparkles,
  ArrowUpRight,
  Smartphone,
  AlertCircle,
  XCircle,
} from 'lucide-react'
import AppShell from '../components/layout/AppShell.jsx'
import StatCard from '../components/ui/StatCard.jsx'
import Badge from '../components/ui/Badge.jsx'
import ModalDialog from '../components/ui/ModalDialog.jsx'
import { api } from '../lib/api.js'
import { useStore } from '../hooks/useStore.jsx'
import { formatDateShort } from '../lib/shuffle.js'

function formatRupiah(n) {
  return `Rp. ${Number(n || 0).toLocaleString('id-ID')}`
}

function formatRupiahInput(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '')
  if (!digits) return ''
  return Number(digits).toLocaleString('id-ID')
}

function WithdrawStatusBadge({ status }) {
  if (status === 'sukses') {
    return (
      <Badge tone="ok">
        <CheckCircle2 className="h-3 w-3" />
        Sukses
      </Badge>
    )
  }
  if (status === 'ditolak') {
    return (
      <Badge tone="bad">
        <XCircle className="h-3 w-3" />
        Ditolak
      </Badge>
    )
  }
  return (
    <Badge tone="warn">
      <Clock className="h-3 w-3" />
      Proses
    </Badge>
  )
}

export default function ReferralPage() {
  const navigate = useNavigate()
  const { activeProfile, loadingProfile } = useStore()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

  // Modal Withdraw khusus DANA
  const [wdModalOpen, setWdModalOpen] = useState(false)
  const [danaNumber, setDanaNumber] = useState('')
  const [danaName, setDanaName] = useState('')
  const [wdAmount, setWdAmount] = useState('')
  const [wdSubmitting, setWdSubmitting] = useState(false)
  const [wdError, setWdError] = useState('')
  const [wdNotice, setWdNotice] = useState('')

  useEffect(() => {
    if (!loadingProfile && !activeProfile) navigate('/', { replace: true })
  }, [loadingProfile, activeProfile, navigate])

  const loadReferral = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    try {
      const res = await api.get('/api/referrals/me')
      setData(res)
    } catch {
      // ignore
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!activeProfile) return
    loadReferral()
    const onFocus = () => loadReferral({ silent: true })
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [activeProfile, loadReferral])

  if (loadingProfile || loading) {
    return (
      <AppShell>
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted">
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
          <span className="text-sm">Memuat data referral...</span>
        </div>
      </AppShell>
    )
  }

  if (!activeProfile) return null

  const enabled = Boolean(data?.enabled)
  const code = data?.code || ''
  const shareUrl = code ? `${window.location.origin}/?ref=${encodeURIComponent(code)}` : ''
  const stats = data?.stats || {}
  const balance = data?.balance || {
    totalCommission: Number(stats.totalCommission ?? stats.totalCommission40 ?? 0),
    withdrawnSuccess: Number(stats.withdrawnSuccess || 0),
    withdrawnPending: Number(stats.withdrawnPending || 0),
    currentBalance: Number(stats.currentBalance ?? stats.totalCommission ?? 0),
    availableToWithdraw: Number(stats.availableToWithdraw ?? stats.currentBalance ?? 0),
  }
  const referredUsers = data?.referredUsers || []
  const withdrawals = data?.withdrawals || []

  const handleCopy = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore
    }
  }

  const openWithdrawModal = () => {
    setWdError('')
    setDanaName((prev) => prev || activeProfile.name || '')
    setWdAmount(balance.availableToWithdraw >= 1000 ? String(balance.availableToWithdraw) : '')
    setWdModalOpen(true)
  }

  const handleWithdrawSubmit = async (e) => {
    e.preventDefault()
    setWdError('')
    setWdNotice('')

    let cleanDigits = danaNumber.replace(/[^0-9]/g, '')
    if (cleanDigits.startsWith('628')) cleanDigits = '0' + cleanDigits.slice(2)
    else if (cleanDigits.startsWith('8') && cleanDigits.length >= 9) cleanDigits = '0' + cleanDigits
    const amt = Math.floor(Number(wdAmount || 0))
    if (!/^08[0-9]{8,13}$/.test(cleanDigits)) {
      setWdError('Nomor HP DANA harus diawali 08 (atau 628) dan berisi 10–15 digit angka.')
      return
    }
    if (danaName.trim().length < 2) {
      setWdError('Masukkan nama pemilik akun DANA yang valid.')
      return
    }
    if (!Number.isFinite(amt) || amt < 1000) {
      setWdError('Nominal penarikan minimal Rp 1.000.')
      return
    }
    if (amt > balance.availableToWithdraw) {
      setWdError(`Nominal melebihi saldo yang dapat ditarik (${formatRupiah(balance.availableToWithdraw)}).`)
      return
    }

    setWdSubmitting(true)
    try {
      const res = await api.post('/api/referrals/withdraw', {
        danaNumber: cleanDigits,
        danaName: danaName.trim(),
        amount: amt,
      })
      setWdModalOpen(false)
      setWdNotice(
        `Pengajuan Withdraw DANA sebesar ${formatRupiah(amt)} ke ${cleanDigits} berhasil dikirim (Status: Proses).${
          res.emailSent ? ' Notifikasi telah dikirim ke email Admin.' : ' Permintaan telah masuk ke antrean Admin.'
        }`
      )
      await loadReferral()
    } catch (err) {
      setWdError(err.message || 'Gagal mengirim permintaan penarikan.')
    } finally {
      setWdSubmitting(false)
    }
  }

  return (
    <AppShell>
      <div className="animate-fade-in space-y-5 sm:space-y-6">
        <section>
          <div className="min-w-0">
            <span className="label text-accent">Program Kemitraan Promosi</span>
            <h1 className="font-editorial mt-1 text-2xl font-semibold tracking-tight text-fg sm:text-4xl">
              Program Kemitraan Referral
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
              Ajak calon peserta CPNS mendaftar lewat link referral Anda dan dapatkan{' '}
              <strong className="text-ok">komisi kemitraan</strong> dari setiap pembelian tiket mereka. Saldo komisi dapat ditarik khusus ke <strong className="text-cyan">DANA</strong>.
            </p>
          </div>
        </section>

        {wdNotice && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-ok/30 bg-ok/8 p-4 text-xs leading-relaxed text-fg">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
            <span>{wdNotice}</span>
          </div>
        )}

        {!enabled ? (
          <section className="card relative overflow-hidden p-6 text-center sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-warn/25 bg-warn/10 text-warn">
              <Lock className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-fg">
              Fitur Referral Belum Diaktifkan di Akun Anda
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted">
              Program referral kemitraan diaktifkan khusus oleh Admin bagi pengguna yang bekerja sama membantu
              mempromosikan dan menawarkan SiapCAT ke calon peserta CPNS.
            </p>
            <div className="mx-auto mt-6 grid max-w-2xl gap-3 text-left text-xs sm:grid-cols-3">
              <div className="rounded-xl border border-line bg-canvas p-4">
                <div className="font-bold text-accent">1. Aktivasi Admin</div>
                <p className="mt-1 text-muted">
                  Hubungi Admin untuk mengaktifkan link referral unik pada akun Anda.
                </p>
              </div>
              <div className="rounded-xl border border-line bg-canvas p-4">
                <div className="font-bold text-ok">2. Sebarkan Link</div>
                <p className="mt-1 text-muted">
                  Pantau secara langsung siapa saja yang mendaftar dan berstatus VIP (membeli tiket).
                </p>
              </div>
              <div className="rounded-xl border border-line bg-canvas p-4">
                <div className="font-bold text-warn">3. Withdraw via DANA</div>
                <p className="mt-1 text-muted">
                  Komisi kemitraan dihitung otomatis &amp; dapat ditarik ke nomor DANA Anda.
                </p>
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Kartu Link Referral Aktif */}
            <section className="card border-accent/30 bg-accent-soft/50 p-4 sm:p-6">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="ok">
                      <Sparkles className="h-3 w-3" />
                      Mitra Referral Aktif
                    </Badge>
                    <Badge tone="cyan">Program Penawaran Resmi</Badge>
                  </div>
                  <h2 className="text-sm font-bold text-fg sm:text-base">Link Referral Khusus Akun Anda</h2>
                  <p className="text-xs text-muted">
                    Bagikan tautan ini ke media sosial, grup belajar CPNS, atau teman Anda. Pendaftar otomatis tercatat di bawah akun Anda.
                  </p>
                </div>

                <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto lg:min-w-[420px]">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="input flex-1 bg-surface font-mono text-xs text-fg"
                  />
                  <button type="button" onClick={handleCopy} className="btn-primary shrink-0 px-4 text-xs">
                    {copied ? (
                      <>
                        <Check className="h-4 w-4" />
                        Tersalin!
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Salin Link
                      </>
                    )}
                  </button>
                </div>
              </div>
            </section>

            {/* Kartu Saldo & Aksi Withdraw Khusus DANA */}
            <section className="card border-line-strong p-4 sm:p-6">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="label text-accent">Saldo Komisi Referral Anda</span>
                    <Badge tone="cyan">
                      <Smartphone className="h-3 w-3" />
                      Penarikan Khusus DANA
                    </Badge>
                  </div>
                  <div className="text-2xl font-extrabold tracking-tight text-fg tabular-nums sm:text-3xl">
                    {formatRupiah(balance.currentBalance)}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted tabular-nums">
                    <span>
                      Tersedia ditarik:{' '}
                      <strong className="text-ok">{formatRupiah(balance.availableToWithdraw)}</strong>
                    </span>
                    {balance.withdrawnPending > 0 && (
                      <span>
                        Sedang diproses:{' '}
                        <strong className="text-warn">{formatRupiah(balance.withdrawnPending)}</strong>
                      </span>
                    )}
                    <span>
                      Sudah ditarik sukses:{' '}
                      <strong className="text-cyan">{formatRupiah(balance.withdrawnSuccess)}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-stretch gap-1.5 sm:items-end">
                  <button
                    type="button"
                    onClick={openWithdrawModal}
                    className="btn-emerald min-h-[42px] px-5 py-2.5 text-xs sm:text-sm"
                  >
                    <Wallet className="h-4 w-4" />
                    Ajukan Withdraw (DANA)
                  </button>
                  <span className="text-[11px] text-faint">
                    Saldo otomatis berkurang saat status berubah menjadi <strong className="text-ok">Sukses</strong>
                  </span>
                </div>
              </div>
            </section>

            {/* 4 Kartu Statistik Bagi Hasil */}
            <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <StatCard
                label="Total Pendaftar"
                value={stats.totalReferred || 0}
                sub={`${stats.vipReferred || 0} sudah VIP (beli tiket)`}
                icon={Users}
                tone="accent"
              />
              <StatCard
                label="Total Komisi"
                value={formatRupiah(balance.totalCommission || 0)}
                sub={`Dari omzet ${formatRupiah(stats.totalSales || 0)}`}
                icon={Wallet}
                tone="ok"
              />
              <StatCard
                label="Penarikan Sukses"
                value={formatRupiah(balance.withdrawnSuccess || 0)}
                sub="Sudah ditransfer via DANA"
                icon={CheckCircle2}
                tone="ok"
              />
              <StatCard
                label="Withdraw Proses"
                value={formatRupiah(balance.withdrawnPending || 0)}
                sub={balance.withdrawnPending > 0 ? 'Menunggu transfer Admin' : 'Tidak ada antrean'}
                icon={Clock}
                tone={balance.withdrawnPending > 0 ? 'warn' : 'neutral'}
              />
            </section>

            {/* Riwayat Penarikan (Withdraw) Khusus DANA */}
            <section className="card min-w-0 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-fg sm:text-base">
                    Riwayat Penarikan DANA ({withdrawals.length})
                  </h2>
                  <p className="text-xs text-muted">
                    Status penarikan: <strong className="text-warn">Proses</strong> (menunggu transfer),{' '}
                    <strong className="text-ok">Sukses</strong> (terkirim &amp; saldo dikurangi), atau{' '}
                    <strong className="text-bad">Ditolak</strong> (saldo dikembalikan).
                  </p>
                </div>
                <Badge tone="cyan">Khusus DANA</Badge>
              </div>

              {withdrawals.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-canvas py-8 text-center text-xs text-muted">
                  Belum ada pengajuan penarikan DANA. Klik tombol <strong className="text-ok">Ajukan Withdraw (DANA)</strong> saat saldo Anda minimal Rp 1.000.
                </div>
              ) : (
                <>
                  {/* Mobile Card View (< md) */}
                  <div className="mt-4 space-y-2.5 md:hidden">
                    {withdrawals.map((w) => (
                      <div key={w.id} className="rounded-xl border border-line bg-canvas p-3.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-mono font-bold text-cyan">
                              <span>{w.danaNumber}</span>
                              <span className="rounded border border-cyan/25 bg-cyan/10 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-cyan">
                                DANA
                              </span>
                            </div>
                            <div className="mt-0.5 truncate font-medium text-fg">{w.danaName}</div>
                          </div>
                          <WithdrawStatusBadge status={w.status} />
                        </div>
                        <div className="mt-2.5 flex items-center justify-between border-t border-line/70 pt-2.5">
                          <span className="font-mono text-sm font-bold text-ok tabular-nums">{formatRupiah(w.amount)}</span>
                          <span className="text-[11px] text-faint">{formatDateShort(w.processedAt || w.createdAt)}</span>
                        </div>
                        {(w.adminNote || w.status === 'proses') && (
                          <div className="mt-1.5 text-[11px] text-muted">
                            Catatan: {w.adminNote || 'Menunggu konfirmasi transfer Admin'}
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
                          <th className="whitespace-nowrap px-4 py-3 font-semibold">Nomor DANA &amp; Atas Nama</th>
                          <th className="whitespace-nowrap px-4 py-3 font-semibold">Nominal</th>
                          <th className="whitespace-nowrap px-4 py-3 font-semibold">Status</th>
                          <th className="whitespace-nowrap px-4 py-3 font-semibold">Catatan Admin</th>
                          <th className="hidden whitespace-nowrap px-4 py-3 text-right font-semibold lg:table-cell">Waktu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {withdrawals.map((w) => (
                          <tr key={w.id} className="hover:bg-canvas">
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="flex items-center gap-1.5 font-mono font-bold text-cyan">
                                <span>{w.danaNumber}</span>
                                <span className="rounded border border-cyan/25 bg-cyan/10 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-cyan">
                                  DANA
                                </span>
                              </div>
                              <div className="text-xs text-fg">{w.danaName}</div>
                              <div className="font-mono text-[10px] text-faint">{w.id}</div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-bold text-ok tabular-nums">
                              {formatRupiah(w.amount)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <WithdrawStatusBadge status={w.status} />
                              {w.processedAt && (
                                <div className="mt-0.5 text-[10px] text-faint">{formatDateShort(w.processedAt)}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted">
                              {w.adminNote || (w.status === 'proses' ? 'Menunggu konfirmasi transfer Admin' : '—')}
                            </td>
                            <td className="hidden whitespace-nowrap px-4 py-3 text-right text-xs text-muted lg:table-cell">
                              {formatDateShort(w.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {/* Daftar Pendaftar & Status VIP */}
            <section className="card min-w-0 p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-fg sm:text-base">
                    Pendaftar dari Link Anda ({referredUsers.length})
                  </h2>
                  <p className="text-xs text-muted">
                    Lihat daftar pengguna yang mendaftar lewat link Anda beserta status VIP (sudah beli tiket).
                  </p>
                </div>
                <Badge tone="ok" className="shrink-0 whitespace-nowrap">{stats.vipReferred || 0} VIP</Badge>
              </div>

              {referredUsers.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-muted">
                  Belum ada peserta yang mendaftar melalui link referral Anda.
                </div>
              ) : (
                <>
                  {/* Mobile Card View (< md) */}
                  <div className="mt-4 space-y-2.5 md:hidden">
                    {referredUsers.map((u) => (
                      <div key={u.key} className="rounded-xl border border-line bg-canvas p-3.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-fg">{u.name}</div>
                            <div className="mt-0.5 text-[11px] text-faint">{formatDateShort(u.joinedAt)}</div>
                          </div>
                          {u.isVip ? (
                            <Badge tone="ok" className="shrink-0 whitespace-nowrap">VIP</Badge>
                          ) : (
                            <Badge tone="neutral" className="shrink-0 whitespace-nowrap">Free</Badge>
                          )}
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line/70 pt-2.5 text-center">
                          <div>
                            <div className="text-[10px] text-faint">Transaksi</div>
                            <div className="mt-0.5 font-mono font-semibold text-fg tabular-nums">{u.paidOrders}×</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-faint">Belanja</div>
                            <div className="mt-0.5 font-mono font-semibold text-fg tabular-nums">{formatRupiah(u.totalSpent)}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-faint">Komisi</div>
                            <div className="mt-0.5 font-mono font-bold text-ok tabular-nums">{formatRupiah(u.commissionEarned)}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Tablet & Desktop Table (>= md) */}
                  <div className="mt-4 hidden overflow-x-auto rounded-xl border border-line md:block">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="border-b border-line bg-elevated text-faint">
                        <tr>
                          <th className="whitespace-nowrap px-4 py-3 font-semibold">Nama Pendaftar</th>
                          <th className="whitespace-nowrap px-4 py-3 font-semibold">Status</th>
                          <th className="whitespace-nowrap px-4 py-3 font-semibold">Transaksi</th>
                          <th className="whitespace-nowrap px-4 py-3 font-semibold">Total Belanja</th>
                          <th className="whitespace-nowrap px-4 py-3 font-semibold">Komisi Anda</th>
                          <th className="hidden whitespace-nowrap px-4 py-3 text-right font-semibold lg:table-cell">Tanggal Daftar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {referredUsers.map((u) => (
                          <tr key={u.key} className="hover:bg-canvas">
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-fg">{u.name}</td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {u.isVip ? (
                                <Badge tone="ok" className="whitespace-nowrap">VIP</Badge>
                              ) : (
                                <Badge tone="neutral" className="whitespace-nowrap">Free</Badge>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted tabular-nums">{u.paidOrders}×</td>
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-fg tabular-nums">
                              {formatRupiah(u.totalSpent)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-bold text-ok tabular-nums">
                              {formatRupiah(u.commissionEarned)}
                            </td>
                            <td className="hidden whitespace-nowrap px-4 py-3 text-right text-xs text-muted lg:table-cell">
                              {formatDateShort(u.joinedAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>

      {/* ================= MODAL PENGAJUAN WITHDRAW KHUSUS DANA ================= */}
      <ModalDialog
        open={wdModalOpen}
        onClose={() => setWdModalOpen(false)}
        title="Ajukan Penarikan Saldo (Khusus DANA)"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleWithdrawSubmit} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-cyan/25 bg-cyan/8 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-bold text-cyan">
              <Smartphone className="h-4 w-4 text-cyan" />
              <span>Metode Transfer: E-Wallet DANA</span>
            </div>
            <Badge tone="cyan">DANA Only</Badge>
          </div>

          <div className="rounded-xl border border-line bg-canvas p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted">Saldo Dapat Ditarik</span>
              <span className="text-base font-extrabold text-ok tabular-nums">
                {formatRupiah(balance.availableToWithdraw)}
              </span>
            </div>
            {balance.withdrawnPending > 0 && (
              <div className="mt-1 flex items-center justify-between text-[11px] font-medium text-warn">
                <span>Sedang dalam proses</span>
                <span className="tabular-nums">{formatRupiah(balance.withdrawnPending)}</span>
              </div>
            )}
          </div>

          {wdError && (
            <div className="flex items-start gap-2 rounded-xl border border-bad/30 bg-bad/8 p-3 text-xs text-bad">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
              <span>{wdError}</span>
            </div>
          )}

          <div>
            <label className="label block">Nomor HP DANA Tujuan</label>
            <input
              type="tel"
              required
              inputMode="numeric"
              value={danaNumber}
              onChange={(e) => setDanaNumber(e.target.value.replace(/[^0-9]/g, '').slice(0, 15))}
              placeholder="Contoh: 081234567890"
              className="input mt-1 font-mono text-sm"
            />
            <p className="mt-1 text-[11px] text-faint">Pastikan nomor terdaftar aktif di aplikasi DANA.</p>
          </div>

          <div>
            <label className="label block">Nama Pemilik Akun DANA</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={danaName}
              onChange={(e) => setDanaName(e.target.value)}
              placeholder="Nama sesuai akun DANA Anda"
              className="input mt-1 text-xs"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="label block">Nominal Penarikan (Rp)</label>
              {balance.availableToWithdraw >= 1000 && (
                <button
                  type="button"
                  onClick={() => setWdAmount(String(balance.availableToWithdraw))}
                  className="cursor-pointer text-[11px] font-semibold text-accent hover:underline"
                >
                  Tarik Semua ({formatRupiah(balance.availableToWithdraw)})
                </button>
              )}
            </div>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-bold text-faint">
                Rp.
              </span>
              <input
                type="text"
                inputMode="numeric"
                required
                value={formatRupiahInput(wdAmount)}
                onChange={(e) => {
                  const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 12)
                  setWdAmount(digits)
                }}
                placeholder="1.000"
                className="input pl-11 text-sm font-bold tabular-nums"
              />
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-muted">
            Permintaan penarikan akan langsung dikirim sebagai notifikasi ke Admin. Saldo akun Anda otomatis berkurang setelah Admin mentransfer via DANA dan mengubah status menjadi <strong className="text-ok">Sukses</strong>.
          </p>

          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <button type="button" onClick={() => setWdModalOpen(false)} className="btn-ghost">
              Batal
            </button>
            <button
              type="submit"
              disabled={wdSubmitting || balance.availableToWithdraw < 1000}
              className="btn-emerald"
            >
              {wdSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Mengirim...
                </>
              ) : (
                <>
                  <ArrowUpRight className="h-4 w-4" />
                  Kirim Permintaan Withdraw
                </>
              )}
            </button>
          </div>
        </form>
      </ModalDialog>
    </AppShell>
  )
}
