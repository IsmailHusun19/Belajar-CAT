import { Suspense, lazy, useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import LoginPage from './pages/LoginPage.jsx'

// Cegah ChunkLoadError saat user berpindah halaman tepat setelah deploy versi baru
function lazyWithRetry(importer) {
  return lazy(() =>
    importer()
      .then((mod) => {
        try {
          window.sessionStorage.removeItem('siapcat_chunk_reloaded')
        } catch {
          // ignore
        }
        return mod
      })
      .catch((err) => {
        try {
          const key = 'siapcat_chunk_reloaded'
          if (!window.sessionStorage.getItem(key)) {
            window.sessionStorage.setItem(key, '1')
            window.location.reload()
            return new Promise(() => {})
          }
          window.sessionStorage.removeItem(key)
        } catch {
          // ignore storage errors
        }
        throw err
      })
  )
}

const DashboardPage = lazyWithRetry(() => import('./pages/DashboardPage.jsx'))
const QuickDrillPage = lazyWithRetry(() => import('./pages/QuickDrillPage.jsx'))
const TryoutSkdPage = lazyWithRetry(() => import('./pages/TryoutSkdPage.jsx'))
const PracticePage = lazyWithRetry(() => import('./pages/PracticePage.jsx'))
const FormasiPage = lazyWithRetry(() => import('./pages/FormasiPage.jsx'))
const CekFormasiPage = lazyWithRetry(() => import('./pages/CekFormasiPage.jsx'))
const TicketsPage = lazyWithRetry(() => import('./pages/TicketsPage.jsx'))
const ReferralPage = lazyWithRetry(() => import('./pages/ReferralPage.jsx'))
const ProfilePage = lazyWithRetry(() => import('./pages/ProfilePage.jsx'))
const SupportPage = lazyWithRetry(() => import('./pages/SupportPage.jsx'))
const ResetPasswordPage = lazyWithRetry(() => import('./pages/ResetPasswordPage.jsx'))
const ExamIntroPage = lazyWithRetry(() => import('./pages/ExamIntroPage.jsx'))
const ExamPage = lazyWithRetry(() => import('./pages/ExamPage.jsx'))
const ResultPage = lazyWithRetry(() => import('./pages/ResultPage.jsx'))
const AdminPage = lazyWithRetry(() => import('./pages/AdminPage.jsx'))

function PageFallback() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas text-muted">
      <Loader2 className="h-7 w-7 animate-spin text-accent" />
    </div>
  )
}

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const id = hash.slice(1)
      const scrollEl = () => {
        const el = document.getElementById(id)
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' })
          return true
        }
        return false
      }
      if (!scrollEl()) setTimeout(scrollEl, 120)
      return
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

function VisitTracker() {
  const { pathname } = useLocation()
  useEffect(() => {
    try {
      const key = 'sc_vping_at'
      const last = Number(window.sessionStorage.getItem(key) || 0)
      if (Date.now() - last < 30 * 60 * 1000) return
      window.sessionStorage.setItem(key, String(Date.now()))
    } catch {
      // ignore storage errors
    }
    fetch('/api/analytics/visit', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SiapCAT',
      },
      body: JSON.stringify({ path: pathname }),
    }).catch(() => {})
  }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <VisitTracker />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<LoginPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/latihan-cepat" element={<QuickDrillPage />} />
          <Route path="/latihan-subtes" element={<PracticePage />} />
          <Route path="/latihan" element={<PracticePage />} />
          <Route path="/tryout-skd" element={<TryoutSkdPage />} />
          <Route path="/paket/SKD" element={<TryoutSkdPage />} />
          <Route path="/paket/skd" element={<TryoutSkdPage />} />
          <Route path="/paket/:kategori" element={<PracticePage />} />
          <Route path="/formasi" element={<FormasiPage />} />
          <Route path="/cek-formasi" element={<CekFormasiPage />} />
          <Route path="/tiket" element={<TicketsPage />} />
          <Route path="/referral" element={<ReferralPage />} />
          <Route path="/profil" element={<ProfilePage />} />
          <Route path="/dukungan" element={<SupportPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/ujian/:tipe" element={<ExamIntroPage />} />
          <Route path="/ujian/:tipe/:formasiId" element={<ExamIntroPage />} />
          <Route path="/ujian/:tipe/mulai" element={<ExamPage />} />
          <Route path="/ujian/:tipe/:formasiId/mulai" element={<ExamPage />} />
          <Route path="/hasil/:id" element={<ResultPage />} />
          {/* URL Admin tersembunyi — diverifikasi terhadap secret ADMIN_PATH di Cloudflare Worker */}
          <Route
            path="/:secretSlug"
            element={
              <div className="admin-dark min-h-dvh">
                <AdminPage />
              </div>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}
