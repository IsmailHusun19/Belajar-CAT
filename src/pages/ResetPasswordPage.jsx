import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  GraduationCap,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Loader2,
  ShieldCheck,
} from 'lucide-react'
import AppShell from '../components/layout/AppShell.jsx'
import BrandLogo from '../components/ui/BrandLogo.jsx'
import { api } from '../lib/api.js'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = String(searchParams.get('token') || searchParams.get('resetToken') || '').trim()

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (newPassword.length < 6) {
      setError('Password baru minimal 6 karakter.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.')
      return
    }

    setSubmitting(true)
    try {
      await api.post('/api/auth/reset-password', { token, newPassword })
      setDone(true)
    } catch (err) {
      setError(err.message || 'Gagal memperbarui password. Tautan mungkin sudah kedaluwarsa.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AppShell showNav={false}>
      <div className="mx-auto flex min-h-[72dvh] max-w-md flex-col justify-center py-6 sm:py-10">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <BrandLogo className="h-10 w-10 shrink-0 shadow-xs" />
            <div className="text-left leading-tight">
              <div className="text-base font-extrabold tracking-tight text-fg">
                Siap<span className="text-accent">CAT</span>
              </div>
              <div className="text-[11px] font-medium text-faint">Keamanan Akun Peserta</div>
            </div>
          </Link>
        </div>

        <section className="card relative overflow-hidden p-6 sm:p-8">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-accent" />

          {done ? (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border badge-tone-ok">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-editorial text-2xl font-semibold tracking-tight text-fg">
                  Password Berhasil Diperbarui
                </h1>
                <p className="text-xs leading-relaxed text-muted sm:text-sm">
                  Password akun Anda sudah diganti dan semua sesi login lama di perangkat lain telah dicabut demi keamanan.
                </p>
              </div>
              <Link to="/" className="btn-primary w-full py-3 text-sm">
                <span>Masuk dengan Password Baru</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : !token ? (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border badge-tone-warn">
                <AlertTriangle className="h-7 w-7" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-editorial text-2xl font-semibold tracking-tight text-fg">
                  Tautan Reset Tidak Valid
                </h1>
                <p className="text-xs leading-relaxed text-muted sm:text-sm">
                  Token reset password tidak ditemukan atau tautan terpotong. Silakan ajukan permintaan{' '}
                  <strong className="text-fg">Lupa password?</strong> ulang di halaman Masuk.
                </p>
              </div>
              <Link to="/" className="btn-primary w-full py-3 text-sm">
                <ArrowLeft className="h-4 w-4" />
                <span>Kembali ke Halaman Masuk</span>
              </Link>
            </div>
          ) : (
            <div>
              <div className="space-y-1">
                <h1 className="font-editorial text-2xl font-semibold tracking-tight text-fg">Atur Password Baru</h1>
                <p className="text-xs leading-relaxed text-muted">
                  Masukkan password baru untuk akun Anda. Tautan ini hanya berlaku 1 kali dan aktif selama 15 menit.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="reset-new-password" className="label block">
                    Password Baru
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="reset-new-password"
                      name="new-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      autoComplete="new-password"
                      enterKeyHint="next"
                      className="input pr-11 pl-10"
                    />
                    <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-md p-1 text-faint transition hover:text-fg"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="reset-confirm-password" className="label block">
                    Konfirmasi Password Baru
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="reset-confirm-password"
                      name="confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi password baru"
                      autoComplete="new-password"
                      enterKeyHint="done"
                      className="input pl-10"
                    />
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
                  </div>
                </div>

                {error && (
                  <p role="alert" className="rounded-xl border badge-tone-bad px-3.5 py-2.5 text-xs font-medium">
                    {error}
                  </p>
                )}

                <button type="submit" disabled={submitting} className="btn-primary w-full py-3 text-sm">
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Menyimpan Password...</span>
                    </>
                  ) : (
                    <>
                      <span>Simpan Password Baru</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-faint">
                  <ShieldCheck className="h-3.5 w-3.5 text-ok" />
                  Sesi lama otomatis dicabut
                </span>
                <Link to="/" className="font-semibold text-accent hover:underline">
                  Ke Halaman Masuk
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  )
}
