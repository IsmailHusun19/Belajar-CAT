import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  RotateCcw,
  ListFilter,
  BarChart3,
  Star,
  GitCompareArrows,
  Users,
  MapPin,
  Wallet,
  GraduationCap,
  ChevronLeft,
  ChevronRight,
  Crown,
  Lock,
  Loader2,
  SearchX,
  Database,
  X,
  Download,
  Swords,
  Info,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import Badge from '../components/ui/Badge.jsx'
import SearchableSelect from '../components/cek-formasi/SearchableSelect.jsx'
import FormasiDetailPanel from '../components/cek-formasi/FormasiDetailPanel.jsx'
import PelamarBoard from '../components/cek-formasi/PelamarBoard.jsx'
import FormasiStatsTab from '../components/cek-formasi/FormasiStatsTab.jsx'
import FormasiCompareTab from '../components/cek-formasi/FormasiCompareTab.jsx'
import { useStore } from '../hooks/useStore.jsx'
import { api } from '../lib/api.js'
import { fmtDate, fmtDateOnly, fmtGajiShort, fmtNum, fmtRasio, getPersainganInfo } from '../lib/cekFormasi/text.js'
import { UNKNOWN_PROVINSI } from '../lib/cekFormasi/wilayah.js'

const MAX_COMPARE = 4
const EMPTY_FILTERS = {
  pendidikan: '',
  jenjang: '',
  instansi: '',
  provinsi: '',
  jabatan: '',
  jenis: '',
}

const FILTER_LABELS = {
  pendidikan: 'Pendidikan',
  jenjang: 'Jenjang',
  instansi: 'Instansi',
  provinsi: 'Provinsi',
  jabatan: 'Jabatan',
  jenis: 'Jenis formasi',
}

const SORT_OPTIONS = [
  { id: 'default', label: 'Urutan default' },
  { id: 'rasioInstansi', label: 'Peluang tertinggi (paling ringan)', premiumOnly: true },
  { id: 'rasioInstansiKetat', label: 'Persaingan paling ketat', premiumOnly: true },
  { id: 'kebutuhan', label: 'Kebutuhan terbanyak' },
  { id: 'spesifik', label: 'Jurusan paling spesifik' },
  { id: 'gaji', label: 'Gaji tertinggi' },
  { id: 'usia', label: 'Batas usia tertinggi' },
  { id: 'jabatan', label: 'Nama jabatan A–Z' },
  { id: 'instansi', label: 'Instansi A–Z' },
  { id: 'provinsi', label: 'Provinsi A–Z' },
]

function lastSegment(s) {
  const parts = String(s ?? '')
    .split('|')
    .map((x) => x.trim())
    .filter(Boolean)
  return parts[parts.length - 1] ?? ''
}

function readLocalList(key) {
  try {
    const raw = localStorage.getItem(key)
    const arr = JSON.parse(raw || '[]')
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

function downloadCsv(rows, filename, isPremium) {
  if (!rows.length) return
  const cols = [
    ['Instansi', (r) => r.instansi],
    ['Nama Jabatan', (r) => r.nama_jabatan],
    ['Rumpun', (r) => r.rumpun],
    ['Jenis Formasi', (r) => r.jenis_formasi],
    ['Provinsi', (r) => r.provinsi],
    ['Lokasi', (r) => r.lokasi_formasi],
    ['Kebutuhan', (r) => r.jumlah],
    ...(isPremium
      ? [
          ['Pelamar Instansi', (r) => r.pelamar_instansi ?? ''],
          ['Submit Instansi', (r) => r.submit_instansi ?? ''],
          ['Rasio Instansi', (r) => (r.rasio_instansi != null ? fmtRasio(r.rasio_instansi) : '')],
        ]
      : []),
    ['Gaji Min', (r) => r.gaji_min ?? ''],
    ['Gaji Max', (r) => r.gaji_max ?? ''],
    ['Usia Min', (r) => r.usia_min ?? ''],
    ['Usia Max', (r) => r.usia_max ?? ''],
    ['Kualifikasi Pendidikan', (r) => r.nama_pendidikan],
  ]
  const esc = (v) => {
    const raw = String(v ?? '')
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
    return `"${safe.replace(/"/g, '""')}"`
  }
  const lines = [cols.map((c) => esc(c[0])).join(',')]
  for (const r of rows) {
    lines.push(cols.map((c) => esc(c[1](r))).join(','))
  }
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function FormasiCard({
  r,
  selected,
  onSelect,
  isFav,
  toggleFav,
  inCompare,
  toggleCompare,
  isPremium,
  upgradeTo,
  hasPelamarData,
  showJurusan,
}) {
  return (
    <article
      onClick={() => onSelect(r.uid)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect(r.uid)
        }
      }}
      role="button"
      tabIndex={0}
      className={clsx(
        'group cursor-pointer rounded-2xl border p-4 transition-all duration-150',
        selected
          ? 'border-accent bg-accent-soft/45 shadow-sm ring-1 ring-accent/20'
          : 'border-line bg-surface hover:border-line-strong hover:bg-canvas/70'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm leading-snug font-bold text-fg group-hover:text-accent">
            {r.nama_jabatan}
          </h3>
          <p className="mt-0.5 truncate text-xs font-medium text-cyan">{r.instansi}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => toggleFav(r.uid)}
            aria-pressed={isFav}
            title={isFav ? 'Hapus dari favorit' : 'Simpan ke favorit'}
            className={clsx(
              'flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition',
              isFav
                ? 'border-warn/35 bg-warn/10 text-warn'
                : 'border-line bg-canvas text-faint hover:border-warn/40 hover:text-warn'
            )}
          >
            <Star className="h-3.5 w-3.5" fill={isFav ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={() => toggleCompare(r.uid)}
            aria-pressed={inCompare}
            title={inCompare ? 'Keluarkan dari perbandingan' : 'Tambah ke perbandingan'}
            className={clsx(
              'flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition',
              inCompare
                ? 'border-violet/35 bg-violet/10 text-violet'
                : 'border-line bg-canvas text-faint hover:border-violet/40 hover:text-violet'
            )}
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-2.5 space-y-1 text-xs text-muted">
        <p className="flex items-start gap-1.5">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />
          <span className="line-clamp-2">
            {r.provinsi !== UNKNOWN_PROVINSI && (
              <strong className="font-semibold text-fg">
                {r.provinsi}
                {r.kabkota && r.kabkota !== r.provinsi ? ` · ${r.kabkota}` : ''}
              </strong>
            )}
            {r.provinsi !== UNKNOWN_PROVINSI && ' — '}
            {lastSegment(r.lokasi_formasi)}
          </span>
        </p>
        {r.nama_pendidikan && (
          <p className="flex items-start gap-1.5">
            <GraduationCap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />
            <span className="line-clamp-2 text-[11px] leading-relaxed text-muted">
              {r.nama_pendidikan}
            </span>
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/80 pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {r.jenis_formasi && <Badge tone="accent">{r.jenis_formasi}</Badge>}
          {r.jenis_pengadaan && <Badge tone="neutral">{r.jenis_pengadaan}</Badge>}
          {r.is_butuh_str && <Badge tone="warn">STR</Badge>}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
          <span className="inline-flex items-center gap-1 text-fg" title="Kebutuhan">
            <Users className="h-3.5 w-3.5 text-cyan" />
            <strong>{fmtNum(r.jumlah)}</strong>
          </span>

          {showJurusan && (
            <span className="text-[11px] text-muted" title="Jumlah jurusan yang diterima">
              {r.jurusan_count >= 1000 ? 'semua jurusan' : `${fmtNum(r.jurusan_count)} jurusan`}
            </span>
          )}

          {isPremium ? (
            (() => {
              const info = getPersainganInfo(r.rasio_instansi)
              if (!info) return null
              const toneClass =
                info.tone === 'ok'
                  ? 'badge-tone-ok'
                  : info.tone === 'cyan'
                    ? 'badge-tone-cyan'
                    : info.tone === 'warn'
                      ? 'badge-tone-warn'
                      : 'badge-tone-bad'
              return (
                <span
                  className={clsx(
                    'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold',
                    toneClass
                  )}
                  title={`${info.desc} (${fmtNum(r.pelamar_instansi)} pelamar di ${r.instansi})`}
                >
                  <Swords className="h-3 w-3 shrink-0" />
                  {info.compact}
                </span>
              )
            })()
          ) : (
            hasPelamarData && (
              <Link
                to={upgradeTo}
                onClick={(e) => e.stopPropagation()}
                title="Aktifkan Premium untuk melihat jumlah pelamar & rasio persaingan"
                className="inline-flex items-center gap-1 rounded-md border border-warn/30 bg-warn/10 px-2 py-0.5 text-[10px] font-semibold text-warn transition hover:bg-warn/15"
              >
                <Lock className="h-2.5 w-2.5" />
                Pelamar · Premium
              </Link>
            )
          )}

          {r.gaji_max ? (
            <span className="inline-flex items-center gap-1 text-muted" title="Estimasi gaji maksimal">
              <Wallet className="h-3.5 w-3.5 text-ok" />
              {fmtGajiShort(r.gaji_max)}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  )
}

export default function CekFormasiPage() {
  const { activeProfile, loadingProfile } = useStore()
  const isLoggedIn = Boolean(activeProfile)
  const upgradeTo = isLoggedIn ? '/tiket' : '/?auth=login#auth-panel'

  const userKey = activeProfile?.key || 'guest'
  const favStorageKey = `cpns_cf_favs_${userKey}`
  const cmpStorageKey = `cpns_cf_cmp_${userKey}`

  const [metaData, setMetaData] = useState(null)
  const [loadingMeta, setLoadingMeta] = useState(true)
  const [metaError, setMetaError] = useState('')

  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [sort, setSort] = useState('default')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [tab, setTab] = useState('formasi') // formasi | pelamar | statistik | favorit | bandingkan

  // List results
  const [listData, setListData] = useState({ items: [], total: 0, totalKebutuhan: 0, pageCount: 1 })
  const [loadingList, setLoadingList] = useState(false)

  // Selected detail
  const [selectedUid, setSelectedUid] = useState(null)
  const [detailData, setDetailData] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)
  const mobileDialogRef = useRef(null)
  const mobileDetailHeadingId = useId()

  const isPageReady = !(loadingProfile || loadingMeta)

  useEffect(() => {
    const dialog = mobileDialogRef.current
    if (!dialog) return
    if (mobileDetailOpen && !dialog.open) {
      dialog.showModal()
    } else if (!mobileDetailOpen && dialog.open) {
      dialog.close()
    }
  }, [mobileDetailOpen, isPageReady])

  useEffect(() => {
    const dialog = mobileDialogRef.current
    if (!dialog) return
    const handleCancel = (e) => {
      e.preventDefault()
      setMobileDetailOpen(false)
    }
    const handleClose = () => {
      dialog.returnValue = ''
      setMobileDetailOpen(false)
    }
    dialog.addEventListener('cancel', handleCancel)
    dialog.addEventListener('close', handleClose)

    // Fallback light-dismiss di browser yang belum mendukung closedby="any" (mis. Safari)
    let cleanupFallback = null
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect()
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
      }
      const onDown = (e) => {
        pressedOutside = isOutside(e)
      }
      const onUp = (e) => {
        if (pressedOutside && isOutside(e)) setMobileDetailOpen(false)
        pressedOutside = false
      }
      dialog.addEventListener('pointerdown', onDown)
      dialog.addEventListener('pointerup', onUp)
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onDown)
        dialog.removeEventListener('pointerup', onUp)
      }
    }

    const mq = window.matchMedia('(min-width: 1024px)')
    const onMqChange = (e) => {
      if (e.matches) setMobileDetailOpen(false)
    }
    mq.addEventListener('change', onMqChange)

    return () => {
      dialog.removeEventListener('cancel', handleCancel)
      dialog.removeEventListener('close', handleClose)
      cleanupFallback?.()
      mq.removeEventListener('change', onMqChange)
    }
  }, [isPageReady])

  // Tabs data
  const [pelamarData, setPelamarData] = useState(null)
  const [loadingPelamar, setLoadingPelamar] = useState(false)
  const [statsData, setStatsData] = useState(null)
  const [loadingStats, setLoadingStats] = useState(false)

  // Fav & Compare (simpan eksplisit hanya saat user mengubah agar tidak pernah tertimpa [] saat profil baru selesai dimuat)
  const [favUids, setFavUids] = useState([])
  const [cmpUids, setCmpUids] = useState([])
  const [favRows, setFavRows] = useState([])
  const [cmpRows, setCmpRows] = useState([])
  const [loadingExtraRows, setLoadingExtraRows] = useState(false)
  const [tabError, setTabError] = useState('')
  const [retryTick, setRetryTick] = useState(0)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (loadingProfile) return
    setFavUids(readLocalList(favStorageKey))
    setCmpUids(readLocalList(cmpStorageKey))
  }, [loadingProfile, favStorageKey, cmpStorageKey])

  const updateFavUids = useCallback(
    (updater) => {
      setFavUids((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater
        try {
          localStorage.setItem(favStorageKey, JSON.stringify(next))
        } catch {
          // ignore
        }
        return next
      })
    },
    [favStorageKey]
  )

  const updateCmpUids = useCallback(
    (updater) => {
      setCmpUids((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater
        try {
          localStorage.setItem(cmpStorageKey, JSON.stringify(next))
        } catch {
          // ignore
        }
        return next
      })
    },
    [cmpStorageKey]
  )

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(t)
  }, [toast])

  // Load meta + facets
  const loadMeta = useCallback(async () => {
    setLoadingMeta(true)
    setMetaError('')
    try {
      const res = await api.get('/api/cek-formasi/meta')
      setMetaData(res)
    } catch (err) {
      setMetaError(err.message || 'Gagal memuat data formasi.')
    } finally {
      setLoadingMeta(false)
    }
  }, [])

  useEffect(() => {
    if (!loadingProfile) loadMeta()
  }, [loadingProfile, activeProfile?.key, activeProfile?.isPremium, loadMeta])

  const queryString = useMemo(() => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(filters)) {
      if (v) p.set(k, v)
    }
    return p.toString()
  }, [filters])

  // Reset page when filters/sort change
  useEffect(() => {
    setPage(1)
  }, [queryString, sort, pageSize])

  // Load paginated list (hanya saat berada di tab Daftar Formasi agar hemat kuota D1)
  useEffect(() => {
    if (tab !== 'formasi' || !metaData || metaData.totalFormasi === 0) return
    let cancelled = false
    setLoadingList(true)
    setTabError('')
    const p = new URLSearchParams(queryString)
    p.set('page', String(page))
    p.set('pageSize', String(pageSize))
    p.set('sort', sort)
    api
      .get(`/api/cek-formasi?${p.toString()}`)
      .then((res) => {
        if (!cancelled) setListData(res)
      })
      .catch((err) => {
        if (!cancelled) setTabError(err.message || 'Gagal memuat daftar formasi. Coba lagi sebentar.')
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false)
      })
    return () => {
      cancelled = true
    }
  }, [tab, metaData, queryString, page, pageSize, sort, retryTick])

  // Load detail when selectedUid changes
  useEffect(() => {
    if (!selectedUid) {
      setDetailData(null)
      return
    }
    let cancelled = false
    setLoadingDetail(true)
    api
      .get(`/api/cek-formasi/detail/${encodeURIComponent(selectedUid)}`)
      .then((res) => {
        if (!cancelled) setDetailData(res.item || null)
      })
      .catch(() => {
        if (!cancelled) setDetailData(null)
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedUid, activeProfile?.key, activeProfile?.isPremium])

  // Load Pelamar tab
  useEffect(() => {
    if (tab !== 'pelamar') return
    let cancelled = false
    setLoadingPelamar(true)
    setTabError('')
    api
      .get('/api/cek-formasi/pelamar')
      .then((res) => {
        if (!cancelled) setPelamarData(res)
      })
      .catch((err) => {
        if (!cancelled) setTabError(err.message || 'Gagal memuat data pelamar instansi.')
      })
      .finally(() => {
        if (!cancelled) setLoadingPelamar(false)
      })
    return () => {
      cancelled = true
    }
  }, [tab, activeProfile?.key, activeProfile?.isPremium, retryTick])

  // Load Stats tab
  useEffect(() => {
    if (tab !== 'statistik' || !metaData?.totalFormasi) return
    let cancelled = false
    setLoadingStats(true)
    setTabError('')
    api
      .get(`/api/cek-formasi/stats${queryString ? `?${queryString}` : ''}`)
      .then((res) => {
        if (!cancelled) setStatsData(res)
      })
      .catch((err) => {
        if (!cancelled) setTabError(err.message || 'Gagal memuat statistik formasi.')
      })
      .finally(() => {
        if (!cancelled) setLoadingStats(false)
      })
    return () => {
      cancelled = true
    }
  }, [tab, metaData?.totalFormasi, queryString, retryTick])

  // Load Favorit / Bandingkan rows
  useEffect(() => {
    if (tab === 'favorit') {
      if (!favUids.length) {
        setFavRows([])
        return
      }
      let cancelled = false
      setLoadingExtraRows(true)
      setTabError('')
      api
        .post('/api/cek-formasi/by-uids', { uids: favUids })
        .then((res) => {
          if (!cancelled) setFavRows(res.items || [])
        })
        .catch((err) => {
          if (!cancelled) setTabError(err.message || 'Gagal memuat daftar favorit.')
        })
        .finally(() => {
          if (!cancelled) setLoadingExtraRows(false)
        })
      return () => {
        cancelled = true
      }
    }
    if (tab === 'bandingkan') {
      if (!cmpUids.length) {
        setCmpRows([])
        return
      }
      let cancelled = false
      setLoadingExtraRows(true)
      setTabError('')
      api
        .post('/api/cek-formasi/by-uids', { uids: cmpUids })
        .then((res) => {
          if (!cancelled) setCmpRows(res.items || [])
        })
        .catch((err) => {
          if (!cancelled) setTabError(err.message || 'Gagal memuat daftar perbandingan.')
        })
        .finally(() => {
          if (!cancelled) setLoadingExtraRows(false)
        })
      return () => {
        cancelled = true
      }
    }
  }, [tab, activeProfile?.key, activeProfile?.isPremium, favUids, cmpUids, retryTick])

  const isPremium = Boolean(metaData?.isPremium ?? activeProfile?.isPremium)
  const hasPelamarData = Boolean(metaData?.pelamar?.available)
  const facets = metaData?.facets || {}

  const setFilter = (k, v) => {
    setFilters((prev) => ({ ...prev, [k]: v }))
  }

  const pickFilterAndOpenList = (k, v) => {
    setFilters((prev) => ({ ...prev, [k]: v }))
    setTab('formasi')
    setMobileDetailOpen(false)
  }

  const activeChips = Object.entries(filters)
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => ({ key: k, label: FILTER_LABELS[k] || k, value: v }))

  const favSet = useMemo(() => new Set(favUids), [favUids])
  const cmpSet = useMemo(() => new Set(cmpUids), [cmpUids])

  const toggleFav = (uid) => {
    updateFavUids((prev) => {
      if (prev.includes(uid)) return prev.filter((x) => x !== uid)
      setToast('Formasi disimpan ke tab Favorit.')
      return [...prev, uid]
    })
  }

  const toggleCompare = (uid) => {
    updateCmpUids((prev) => {
      if (prev.includes(uid)) return prev.filter((x) => x !== uid)
      if (prev.length >= MAX_COMPARE) {
        setToast(`Maksimal ${MAX_COMPARE} formasi untuk dibandingkan.`)
        return prev
      }
      setToast('Ditambahkan ke tab Bandingkan.')
      return [...prev, uid]
    })
  }

  const selectFormasi = (uid) => {
    setSelectedUid(uid)
    if (window.matchMedia('(max-width: 1023px)').matches) {
      setMobileDetailOpen(true)
    }
  }

  if (loadingProfile || loadingMeta) {
    return (
      <AppShell>
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted">
          <Loader2 className="h-7 w-7 animate-spin text-accent" />
          <span className="text-sm">Memuat direktori formasi SSCASN...</span>
        </div>
      </AppShell>
    )
  }

  const totalAll = Number(metaData?.totalFormasi || 0)

  return (
    <AppShell>
      <div className="animate-fade-in space-y-5 sm:space-y-6">
        {/* Header */}
        <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="label text-accent">Direktori Formasi SSCASN</span>
              {totalAll > 0 && <Badge tone="ok">{fmtNum(totalAll)} Formasi Aktif</Badge>}
              {isPremium ? (
                <Badge tone="ok">
                  <Crown className="h-3 w-3" />
                  Cek Pelamar Aktif (Premium)
                </Badge>
              ) : (
                <Badge tone="warn">
                  <Lock className="h-3 w-3" />
                  {isLoggedIn ? 'Akun Free · Pelamar Terkunci' : 'Cek Pelamar Khusus Premium'}
                </Badge>
              )}
            </div>
            <h1 className="font-editorial mt-1.5 text-2xl font-semibold tracking-tight text-fg sm:text-4xl">
              Cek Formasi CPNS &amp; PPPK
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
              Cari formasi berdasarkan kualifikasi pendidikan, instansi, provinsi, dan jabatan secara cepat.
              {(metaData?.pelamar?.latestUpdatedAt || metaData?.pelamar?.latestDate) && (
                <span className="text-faint">
                  {' '}
                  · Data peluang pelamar diperbarui{' '}
                  {metaData.pelamar.latestUpdatedAt
                    ? fmtDate(metaData.pelamar.latestUpdatedAt)
                    : fmtDateOnly(metaData.pelamar.latestDate)}
                </span>
              )}
            </p>
          </div>

          {!isPremium && (
            <Link
              to={upgradeTo}
              className="btn-primary shrink-0 self-start px-4 py-2.5 text-xs whitespace-nowrap sm:self-auto sm:text-sm"
            >
              <Crown className="h-4 w-4 shrink-0" />
              {isLoggedIn ? 'Buka Cek Pelamar (Premium)' : 'Masuk untuk Cek Pelamar'}
            </Link>
          )}
        </section>

        {hasPelamarData && (
          <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface px-4 py-3 text-xs leading-relaxed text-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
            <p>
              <strong className="text-fg">Sumber &amp; Catatan Data Peluang:</strong> Data pelamar direkap kembali dari rilis resmi{' '}
              <strong className="text-fg">Instagram BKN</strong>. Persentase peluang yang ditampilkan merupakan{' '}
              <strong className="text-fg">peluang tingkat instansi (bukan per jabatan/formasi)</strong>, sehingga angka pada tiap formasi bersifat perkiraan dari total pelamar instansi tersebut.
            </p>
          </div>
        )}

        {toast && (
          <div
            role="status"
            className="rounded-xl border border-accent/25 bg-accent-soft px-4 py-2.5 text-xs font-semibold text-accent"
          >
            {toast}
          </div>
        )}

        {metaError && (
          <div className="card p-6 text-center">
            <p className="text-sm font-bold text-bad">Gagal memuat data formasi</p>
            <p className="mt-1 text-xs text-muted">{metaError}</p>
            <button type="button" onClick={loadMeta} className="btn-primary mt-3 text-xs">
              Coba Lagi
            </button>
          </div>
        )}

        {!metaError && totalAll === 0 && (
          <div className="card flex flex-col items-center justify-center gap-2 p-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-elevated text-accent">
              <Database className="h-6 w-6" />
            </span>
            <h2 className="mt-1 text-base font-bold text-fg">Data Formasi Belum Tersedia</h2>
            <p className="max-w-md text-xs leading-relaxed text-muted">
              Admin belum mengunggah data formasi SSCASN terbaru. Silakan cek kembali beberapa saat lagi.
            </p>
          </div>
        )}

        {!metaError && totalAll > 0 && (
          <>
            {/* Filter Panel Ringkas (6 Filter Dropdown Utama) */}
            <section className="card space-y-3.5 p-4 sm:p-5" aria-label="Filter formasi">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <SearchableSelect
                  label="Kualifikasi Pendidikan"
                  value={filters.pendidikan}
                  options={facets.pendidikan || []}
                  onChange={(v) => setFilter('pendidikan', v)}
                  placeholder="Ketik jurusan, mis. S-1 AKUNTANSI"
                />
                <SearchableSelect
                  label="Jenjang Pendidikan"
                  value={filters.jenjang}
                  options={facets.jenjang || []}
                  onChange={(v) => setFilter('jenjang', v)}
                  placeholder="Semua jenjang"
                />
                <SearchableSelect
                  label="Instansi"
                  value={filters.instansi}
                  options={facets.instansi || []}
                  onChange={(v) => setFilter('instansi', v)}
                  placeholder="Semua instansi"
                />
                <SearchableSelect
                  label="Provinsi Penempatan"
                  value={filters.provinsi}
                  options={facets.provinsi || []}
                  onChange={(v) => setFilter('provinsi', v)}
                  placeholder="Semua provinsi"
                />
                <SearchableSelect
                  label="Nama Jabatan"
                  value={filters.jabatan}
                  options={facets.jabatan || []}
                  onChange={(v) => setFilter('jabatan', v)}
                  placeholder="Semua jabatan"
                />
                <SearchableSelect
                  label="Jenis Formasi"
                  value={filters.jenis}
                  options={facets.jenis || []}
                  onChange={(v) => setFilter('jenis', v)}
                  placeholder="Semua jenis formasi"
                />
              </div>

              {activeChips.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-faint">Filter aktif:</span>
                    {activeChips.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setFilter(c.key, '')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-accent/25 bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent transition hover:bg-accent-soft/80"
                      >
                        <span className="text-muted">{c.label}:</span>
                        <span className="max-w-[180px] truncate font-semibold text-fg">{c.value}</span>
                        <X className="h-3 w-3 text-accent" />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFilters(EMPTY_FILTERS)}
                    className="btn-quiet min-h-[30px] shrink-0 px-2.5 py-1 text-[11px]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset Semua
                  </button>
                </div>
              )}
            </section>

            {/* Navigasi Tab */}
            <nav
              aria-label="Tampilan cek formasi"
              className="flex gap-1.5 overflow-x-auto rounded-2xl border border-line bg-elevated p-1.5"
            >
              {[
                { id: 'formasi', label: 'Formasi', icon: ListFilter, badge: fmtNum(listData.total) },
                {
                  id: 'pelamar',
                  label: 'Cek Pelamar',
                  icon: isPremium ? Users : Lock,
                  badge: hasPelamarData ? `${metaData.pelamar.instansiCount} instansi` : null,
                  premiumTag: !isPremium,
                },
                { id: 'statistik', label: 'Statistik', icon: BarChart3 },
                { id: 'favorit', label: 'Favorit', icon: Star, badge: favUids.length ? fmtNum(favUids.length) : null },
                {
                  id: 'bandingkan',
                  label: 'Bandingkan',
                  icon: GitCompareArrows,
                  badge: cmpUids.length ? `${cmpUids.length}/${MAX_COMPARE}` : null,
                },
              ].map((t) => {
                const Icon = t.icon
                const active = tab === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={clsx(
                      'flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition sm:px-4 sm:text-sm',
                      active
                        ? 'bg-surface text-fg shadow-xs ring-1 ring-line'
                        : 'text-muted hover:text-fg'
                    )}
                  >
                    <Icon className={clsx('h-4 w-4', t.premiumTag && !active ? 'text-warn' : active && 'text-accent')} />
                    <span>{t.label}</span>
                    {t.premiumTag && !active && (
                      <span className="rounded-md border border-warn/30 bg-warn/10 px-1.5 py-0.5 text-[10px] font-bold text-warn">
                        Premium
                      </span>
                    )}
                    {t.badge && !(t.premiumTag && !active) && (
                      <span
                        className={clsx(
                          'rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                          active ? 'bg-accent-soft text-accent' : 'bg-surface text-faint'
                        )}
                      >
                        {t.badge}
                      </span>
                    )}
                  </button>
                )
              })}
            </nav>

            {tabError && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bad/30 bg-bad/10 px-4 py-3 text-xs text-bad">
                <span>{tabError}</span>
                <button
                  type="button"
                  onClick={() => setRetryTick((n) => n + 1)}
                  className="btn-ghost min-h-[30px] border-bad/30 px-3 py-1 text-[11px] text-bad hover:bg-bad/15"
                >
                  Coba Lagi
                </button>
              </div>
            )}

            {/* ================= TAB 1: FORMASI ================= */}
            {tab === 'formasi' && (
              <div className="space-y-4">
                {/* Summary + Sort bar */}
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted">
                      Ditemukan <strong className="text-fg tabular-nums">{fmtNum(listData.total)}</strong> formasi ·{' '}
                      <strong className="text-ok tabular-nums">{fmtNum(listData.totalKebutuhan)}</strong> kebutuhan
                    </span>
                    {loadingList && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />}
                  </div>
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <label className="flex w-full items-center gap-2 text-xs text-muted sm:w-auto">
                      <span className="shrink-0">Urutkan:</span>
                      <select
                        name="sort"
                        value={sort}
                        onChange={(e) => {
                          const next = e.target.value
                          if ((next === 'rasioInstansi' || next === 'rasioInstansiKetat') && !isPremium) {
                            setToast('Urutan berdasarkan peluang & tingkat persaingan khusus akun Premium.')
                            return
                          }
                          setSort(next)
                        }}
                        className="brand-select flex-1 sm:w-auto sm:min-w-[235px]"
                      >
                        {SORT_OPTIONS.map((o) => {
                          if (o.premiumOnly && !hasPelamarData) return null
                          const locked = o.premiumOnly && !isPremium
                          return (
                            <option key={o.id} value={o.id} disabled={locked}>
                              {o.label}
                              {locked ? ' (Khusus Premium)' : ''}
                            </option>
                          )
                        })}
                      </select>
                    </label>
                  </div>
                </div>

                {/* Split Grid: List + Sticky Detail */}
                <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
                  <div className="min-w-0 space-y-3 lg:col-span-7">
                    {listData.items.length === 0 && !loadingList ? (
                      <div className="card flex flex-col items-center justify-center gap-2 p-10 text-center">
                        <SearchX className="h-9 w-9 text-faint" />
                        <p className="text-sm font-bold text-fg">Tidak ada formasi yang cocok</p>
                        <p className="text-xs text-muted">Coba ubah atau kurangi filter pencarian Anda.</p>
                        {activeChips.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFilters(EMPTY_FILTERS)}
                            className="btn-ghost mt-2 min-h-[36px] px-4 py-1.5 text-xs"
                          >
                            Reset Semua Filter
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        {listData.items.map((r) => (
                          <FormasiCard
                            key={r.uid}
                            r={r}
                            selected={r.uid === selectedUid}
                            onSelect={selectFormasi}
                            isFav={favSet.has(r.uid)}
                            toggleFav={toggleFav}
                            inCompare={cmpSet.has(r.uid)}
                            toggleCompare={toggleCompare}
                            isPremium={isPremium}
                            upgradeTo={upgradeTo}
                            hasPelamarData={hasPelamarData}
                            showJurusan={sort === 'spesifik'}
                          />
                        ))}

                        {/* Pagination */}
                        {listData.total > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-xs">
                            <span className="text-muted tabular-nums">
                              {fmtNum((page - 1) * pageSize + 1)}–
                              {fmtNum(Math.min(page * pageSize, listData.total))} dari {fmtNum(listData.total)}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={page <= 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className="btn-ghost min-h-[34px] px-2.5 py-1 text-xs"
                              >
                                <ChevronLeft className="h-4 w-4" />
                                <span className="hidden sm:inline">Sebelumnya</span>
                              </button>
                              <span className="rounded-lg border border-line bg-canvas px-3 py-1.5 font-semibold text-fg tabular-nums">
                                {page} / {fmtNum(listData.pageCount || 1)}
                              </span>
                              <button
                                type="button"
                                disabled={page >= (listData.pageCount || 1)}
                                onClick={() => setPage((p) => Math.min(listData.pageCount || 1, p + 1))}
                                className="btn-ghost min-h-[34px] px-2.5 py-1 text-xs"
                              >
                                <span className="hidden sm:inline">Berikutnya</span>
                                <ChevronRight className="h-4 w-4" />
                              </button>
                              <select
                                name="pageSize"
                                value={pageSize}
                                onChange={(e) => setPageSize(Number(e.target.value))}
                                aria-label="Jumlah per halaman"
                                className="brand-select min-h-[34px] min-w-[96px] py-1"
                              >
                                {[10, 20, 50].map((n) => (
                                  <option key={n} value={n}>
                                    {n} / hal
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Desktop Sticky Detail */}
                  <aside className="hidden min-w-0 lg:sticky lg:top-20 lg:col-span-5 lg:block">
                    <FormasiDetailPanel
                      detail={detailData}
                      loading={loadingDetail}
                      isPremium={isPremium}
                      isLoggedIn={isLoggedIn}
                      isFav={detailData ? favSet.has(detailData.uid) : false}
                      toggleFav={toggleFav}
                      inCompare={detailData ? cmpSet.has(detailData.uid) : false}
                      toggleCompare={toggleCompare}
                      onPickFilter={pickFilterAndOpenList}
                      onOpenPelamarTab={() => setTab('pelamar')}
                    />
                  </aside>
                </div>
              </div>
            )}

            {/* ================= TAB 2: CEK PELAMAR (PREMIUM) ================= */}
            {tab === 'pelamar' && (
              <PelamarBoard
                data={pelamarData}
                loading={loadingPelamar}
                isLoggedIn={isLoggedIn}
                onFilterInstansi={(inst) => pickFilterAndOpenList('instansi', inst)}
              />
            )}

            {/* ================= TAB 3: STATISTIK ================= */}
            {tab === 'statistik' && (
              <FormasiStatsTab
                stats={statsData}
                loading={loadingStats}
                totalAll={totalAll}
                onPickFilter={pickFilterAndOpenList}
              />
            )}

            {/* ================= TAB 4: FAVORIT ================= */}
            {tab === 'favorit' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-xs">
                  <span className="text-muted">
                    <strong className="text-fg tabular-nums">{fmtNum(favRows.length)}</strong> formasi tersimpan di favorit
                  </span>
                  <button
                    type="button"
                    disabled={!favRows.length}
                    onClick={() => downloadCsv(favRows, 'formasi-favorit', isPremium)}
                    className="btn-ghost min-h-[34px] px-3 py-1 text-xs"
                  >
                    <Download className="h-3.5 w-3.5 text-ok" />
                    Ekspor CSV
                  </button>
                </div>

                {loadingExtraRows ? (
                  <div className="card flex min-h-[220px] items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-accent" />
                  </div>
                ) : favRows.length === 0 ? (
                  <div className="card flex flex-col items-center justify-center gap-2 p-10 text-center">
                    <Star className="h-9 w-9 text-faint" />
                    <p className="text-sm font-bold text-fg">Belum ada formasi favorit</p>
                    <p className="text-xs text-muted">
                      Klik ikon bintang pada kartu formasi untuk menyimpannya di sini.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
                    <div className="min-w-0 space-y-3 lg:col-span-7">
                      {favRows.map((r) => (
                        <FormasiCard
                          key={r.uid}
                          r={r}
                          selected={r.uid === selectedUid}
                          onSelect={selectFormasi}
                          isFav={favSet.has(r.uid)}
                          toggleFav={toggleFav}
                          inCompare={cmpSet.has(r.uid)}
                          toggleCompare={toggleCompare}
                          isPremium={isPremium}
                          hasPelamarData={hasPelamarData}
                        />
                      ))}
                    </div>
                    <aside className="hidden min-w-0 lg:sticky lg:top-20 lg:col-span-5 lg:block">
                      <FormasiDetailPanel
                        detail={detailData}
                        loading={loadingDetail}
                        isPremium={isPremium}
                        isLoggedIn={isLoggedIn}
                        isFav={detailData ? favSet.has(detailData.uid) : false}
                        toggleFav={toggleFav}
                        inCompare={detailData ? cmpSet.has(detailData.uid) : false}
                        toggleCompare={toggleCompare}
                        onPickFilter={pickFilterAndOpenList}
                        onOpenPelamarTab={() => setTab('pelamar')}
                      />
                    </aside>
                  </div>
                )}
              </div>
            )}

            {/* ================= TAB 5: BANDINGKAN ================= */}
            {tab === 'bandingkan' &&
              (loadingExtraRows ? (
                <div className="card flex min-h-[220px] items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-accent" />
                </div>
              ) : (
                <FormasiCompareTab
                  rows={cmpRows}
                  isPremium={isPremium}
                  isLoggedIn={isLoggedIn}
                  hasPelamar={hasPelamarData}
                  remove={(uid) => updateCmpUids((c) => c.filter((x) => x !== uid))}
                  clear={() => updateCmpUids([])}
                  onOpen={(uid) => {
                    setTab('formasi')
                    selectFormasi(uid)
                  }}
                />
              ))}
          </>
        )}
      </div>

      {/* Mobile & Tablet Detail Modal (native <dialog> + showModal()) */}
      <dialog
        ref={mobileDialogRef}
        closedby="any"
        aria-labelledby={detailData ? mobileDetailHeadingId : undefined}
        aria-label={detailData ? undefined : 'Detail formasi'}
        className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1rem)] max-w-2xl overflow-hidden rounded-2xl border border-line-strong bg-surface p-0 text-fg shadow-2xl open:flex open:flex-col sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-2rem)] lg:hidden"
      >
        {mobileDetailOpen && (
          <FormasiDetailPanel
            detail={detailData}
            loading={loadingDetail}
            isPremium={isPremium}
            isLoggedIn={isLoggedIn}
            isFav={detailData ? favSet.has(detailData.uid) : false}
            toggleFav={toggleFav}
            inCompare={detailData ? cmpSet.has(detailData.uid) : false}
            toggleCompare={toggleCompare}
            onClose={() => setMobileDetailOpen(false)}
            onPickFilter={pickFilterAndOpenList}
            onOpenPelamarTab={() => {
              setMobileDetailOpen(false)
              setTab('pelamar')
            }}
            inModal
            headingId={mobileDetailHeadingId}
          />
        )}
      </dialog>
    </AppShell>
  )
}
