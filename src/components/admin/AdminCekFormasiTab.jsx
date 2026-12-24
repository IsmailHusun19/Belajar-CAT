import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Database,
  Upload,
  ClipboardPaste,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Users,
  Plus,
  ChevronDown,
  ChevronRight,
  Crown,
  Building2,
  Briefcase,
  FileJson,
  RefreshCw,
} from 'lucide-react'
import clsx from 'clsx'
import StatCard from '../ui/StatCard.jsx'
import Badge from '../ui/Badge.jsx'
import SearchableSelect from '../cek-formasi/SearchableSelect.jsx'
import { api } from '../../lib/api.js'
import { CONSOLE_SNIPPET, SSCASN_URL, parseInput, prepareRecordsForUpload } from '../../lib/cekFormasi/dataset.js'
import { PELAMAR_BASIS, detectRekapTime, parsePaste } from '../../lib/cekFormasi/pelamar.js'
import { fmtDate, fmtDateOnly, fmtNum, fmtRasio, toNum } from '../../lib/cekFormasi/text.js'

const CHUNK_SIZE = 150

export default function AdminCekFormasiTab({ onNotify }) {
  const [subTab, setSubTab] = useState('import') // import | pelamar
  const [statusData, setStatusData] = useState(null)
  const [loadingStatus, setLoadingStatus] = useState(true)

  // Import Formasi state
  const [guideMode, setGuideMode] = useState('console') // console | network
  const [copiedSnippet, setCopiedSnippet] = useState(false)
  const [staged, setStaged] = useState(() => new Map())
  const [eventNames, setEventNames] = useState({})
  const [mergeMode, setMergeMode] = useState('merge')
  const [dragOver, setDragOver] = useState(false)
  const [importNotice, setImportNotice] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(null) // { done, total, phase }
  const [confirmClear, setConfirmClear] = useState(false)
  const [clearing, setClearing] = useState(false)
  const fileInputRef = useRef(null)

  // Pelamar Instansi state
  const [pelamarData, setPelamarData] = useState({
    settings: { tutup: '2026-12-21', basis: 'pelamar' },
    entries: [],
    items: [],
    instansiNames: [],
    kebutuhanPerInstansi: {},
  })
  const [loadingPelamar, setLoadingPelamar] = useState(false)
  const [savingPelamar, setSavingPelamar] = useState(false)
  const [pelamarMode, setPelamarMode] = useState('daftar') // daftar | tempel | manual
  const [expanded, setExpanded] = useState(() => new Set())
  const [pasteText, setPasteText] = useState('')
  const [pasteMeta, setPasteMeta] = useState({
    tanggal: new Date().toISOString().slice(0, 10),
    jam: '',
    sumber: 'IG @bkngoidofficial',
  })
  const [manualForm, setManualForm] = useState({
    instansi: '',
    pelamar: '',
    submit: '',
    tanggal: new Date().toISOString().slice(0, 10),
    jam: '',
    sumber: 'IG @bkngoidofficial',
  })
  const pelamarJsonRef = useRef(null)

  const notify = useCallback(
    (msg) => {
      if (onNotify) onNotify(msg)
    },
    [onNotify]
  )

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true)
    try {
      const res = await api.get('/api/admin/cek-formasi/status')
      setStatusData(res)
    } catch (err) {
      setImportNotice({ type: 'error', text: err.message || 'Gagal memuat status Cek Formasi.' })
    } finally {
      setLoadingStatus(false)
    }
  }, [])

  const loadPelamar = useCallback(async () => {
    setLoadingPelamar(true)
    try {
      const res = await api.get('/api/admin/cek-formasi/pelamar')
      setPelamarData(res)
    } catch (err) {
      setImportNotice({ type: 'error', text: err.message || 'Gagal memuat data pelamar.' })
    } finally {
      setLoadingPelamar(false)
    }
  }, [])

  useEffect(() => {
    loadStatus()
  }, [loadStatus])

  useEffect(() => {
    if (subTab === 'pelamar') loadPelamar()
  }, [subTab, loadPelamar])

  // Auto-detect tanggal & jam dari teks Smart Paste
  useEffect(() => {
    const t = detectRekapTime(pasteText)
    if (t) setPasteMeta((m) => ({ ...m, tanggal: t.tanggal, jam: t.jam ?? m.jam }))
  }, [pasteText])

  /* ---------------- Import Formasi Handlers ---------------- */
  const ingestText = useCallback((text, sourceLabel) => {
    const parsed = parseInput(text)
    const records = [...parsed.records, ...parsed.datasets.flatMap((d) => d.records || [])]
    const names = {}
    for (const e of parsed.events) names[String(e.event_id)] = e.nama_event
    for (const d of parsed.datasets) for (const e of d.events || []) names[String(e.event_id)] = e.nama_event
    if (Object.keys(names).length) setEventNames((prev) => ({ ...prev, ...names }))

    if (!records.length) {
      if (parsed.events.length) {
        setImportNotice({ type: 'ok', text: `${parsed.events.length} nama event dikenali. Sekarang unggah/tempel data formasi spf.` })
      } else {
        setImportNotice({
          type: 'error',
          text: parsed.messages[0] || 'Data formasi tidak ditemukan. Pastikan file JSON / HAR valid dari SSCASN.',
        })
      }
      return
    }

    const groups = new Map()
    for (const r of records) {
      const id = String(r.event_id ?? '-')
      if (!groups.has(id)) groups.set(id, [])
      groups.get(id).push(r)
    }

    setStaged((prev) => {
      const next = new Map(prev)
      for (const [id, recs] of groups) {
        next.set(id, {
          eventId: id,
          name: recs.find((r) => r.nama_event)?.nama_event || names[id] || id,
          records: recs,
          source: sourceLabel,
        })
      }
      return next
    })
    setImportNotice({
      type: 'ok',
      text: `${fmtNum(records.length)} formasi dari ${groups.size} event berhasil dibaca (${sourceLabel}). Klik "Upload ke Database" untuk menyimpan.`,
    })
  }, [])

  const readFiles = async (files) => {
    for (const f of files) {
      try {
        const text = await f.text()
        ingestText(text, `file ${f.name}`)
      } catch (err) {
        setImportNotice({ type: 'error', text: `Gagal membaca ${f.name}: ${err.message}` })
      }
    }
  }

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText()
      ingestText(text, 'clipboard')
    } catch {
      setImportNotice({ type: 'error', text: 'Izin clipboard ditolak browser. Gunakan tombol Pilih File (.json).' })
    }
  }

  const stagedList = [...staged.values()]
  const stagedTotal = stagedList.reduce((s, g) => s + g.records.length, 0)

  const handleUploadToD1 = async () => {
    if (!stagedTotal || uploading) return
    setUploading(true)
    setImportNotice(null)
    try {
      setUploadProgress({ done: 0, total: stagedTotal, phase: 'Menyiapkan & mendeduplikasi data di browser...' })
      // Beri browser kesempatan me-render progress awal
      await new Promise((r) => setTimeout(r, 40))

      const rawAll = stagedList.flatMap((g) => g.records)
      const prepared = prepareRecordsForUpload(rawAll, eventNames)

      setUploadProgress({
        done: 0,
        total: prepared.rows.length,
        phase: `Menyimpan ${fmtNum(prepared.persyaratan.length)} kamus persyaratan...`,
      })

      const startRes = await api.post('/api/admin/cek-formasi/import/start', {
        persyaratan: prepared.persyaratan,
      })
      const batchId = startRes.batchId

      let sent = 0
      for (let i = 0; i < prepared.rows.length; i += CHUNK_SIZE) {
        const chunk = prepared.rows.slice(i, i + CHUNK_SIZE)
        await api.post('/api/admin/cek-formasi/import/chunk', {
          batchId,
          rows: chunk,
        })
        sent += chunk.length
        setUploadProgress({
          done: sent,
          total: prepared.rows.length,
          phase: `Mengunggah formasi ke Cloudflare D1 (${fmtNum(sent)} / ${fmtNum(prepared.rows.length)})...`,
        })
      }

      setUploadProgress({
        done: prepared.rows.length,
        total: prepared.rows.length,
        phase: 'Membangun indeks filter & menyelesaikan sinkronisasi...',
      })

      const finishRes = await api.post('/api/admin/cek-formasi/import/finish', {
        batchId,
        mode: mergeMode,
        eventIds: prepared.events.map((e) => e.event_id),
        pesaingKey: prepared.pesaingKey,
      })

      setStaged(new Map())
      setImportNotice({
        type: 'ok',
        text: `Berhasil! Total ${fmtNum(finishRes.meta?.totalFormasi || 0)} formasi (${fmtNum(finishRes.meta?.totalKebutuhan || 0)} kebutuhan) kini aktif di web peserta.`,
      })
      notify('Data Cek Formasi SSCASN berhasil diperbarui.')
      await loadStatus()
    } catch (err) {
      setImportNotice({ type: 'error', text: err.message || 'Gagal mengunggah data formasi.' })
    } finally {
      setUploading(false)
      setUploadProgress(null)
    }
  }

  const handleClearAllFormasi = async () => {
    setClearing(true)
    try {
      await api.delete('/api/admin/cek-formasi/data')
      setConfirmClear(false)
      setImportNotice({ type: 'ok', text: 'Seluruh data formasi SSCASN telah dikosongkan.' })
      notify('Data formasi SSCASN dikosongkan.')
      await loadStatus()
    } catch (err) {
      setImportNotice({ type: 'error', text: err.message || 'Gagal menghapus data formasi.' })
    } finally {
      setClearing(false)
    }
  }

  /* ---------------- Pelamar Instansi Handlers ---------------- */
  const instansiNames = pelamarData.instansiNames || []
  const instansiSelectOptions = useMemo(
    () =>
      instansiNames.map((n) => ({
        value: n,
        label: n,
        count: pelamarData.kebutuhanPerInstansi?.[n] ?? 0,
      })),
    [instansiNames, pelamarData.kebutuhanPerInstansi]
  )

  const parsedPaste = useMemo(
    () => (pasteText.trim() ? parsePaste(pasteText, instansiNames) : []),
    [pasteText, instansiNames]
  )
  const validPasteRows = parsedPaste.filter((x) => x.instansi && x.pelamar)

  const handleUpdateSettings = async (patch) => {
    setSavingPelamar(true)
    try {
      const next = { ...pelamarData.settings, ...patch }
      await api.put('/api/admin/cek-formasi/pelamar/settings', next)
      notify('Pengaturan perhitungan rasio pelamar disimpan.')
      await loadPelamar()
    } catch (err) {
      notify(err.message || 'Gagal menyimpan pengaturan pelamar.')
    } finally {
      setSavingPelamar(false)
    }
  }

  const handleSavePaste = async () => {
    if (!validPasteRows.length) return
    setSavingPelamar(true)
    try {
      await api.post('/api/admin/cek-formasi/pelamar/bulk', {
        entries: validPasteRows.map((x) => ({
          instansi: x.instansi,
          pelamar: x.pelamar,
          submit: x.submit,
          tanggal: pasteMeta.tanggal,
          jam: pasteMeta.jam,
          sumber: pasteMeta.sumber,
        })),
      })
      setPasteText('')
      setPelamarMode('daftar')
      notify(`${validPasteRows.length} rekap pelamar instansi berhasil disimpan.`)
      await Promise.all([loadPelamar(), loadStatus()])
    } catch (err) {
      notify(err.message || 'Gagal menyimpan rekap pelamar.')
    } finally {
      setSavingPelamar(false)
    }
  }

  const handleSaveManual = async (e) => {
    e.preventDefault()
    if (!manualForm.instansi || !Number(manualForm.pelamar) || !manualForm.tanggal) return
    setSavingPelamar(true)
    try {
      await api.post('/api/admin/cek-formasi/pelamar', manualForm)
      setManualForm((prev) => ({ ...prev, pelamar: '', submit: '' }))
      setPelamarMode('daftar')
      notify(`Rekap pelamar ${manualForm.instansi} berhasil disimpan.`)
      await Promise.all([loadPelamar(), loadStatus()])
    } catch (err) {
      notify(err.message || 'Gagal menyimpan rekap manual.')
    } finally {
      setSavingPelamar(false)
    }
  }

  const handleDeletePelamar = async (id) => {
    setSavingPelamar(true)
    try {
      await api.delete(`/api/admin/cek-formasi/pelamar/${encodeURIComponent(id)}`)
      notify('Rekap pelamar dihapus.')
      await Promise.all([loadPelamar(), loadStatus()])
    } catch (err) {
      notify(err.message || 'Gagal menghapus rekap.')
    } finally {
      setSavingPelamar(false)
    }
  }

  const handleImportPelamarJson = async (file) => {
    if (!file) return
    setSavingPelamar(true)
    try {
      const doc = JSON.parse(await file.text())
      const list = Array.isArray(doc?.rules) ? doc.rules : Array.isArray(doc) ? doc : []
      if (!list.length) throw new Error('File JSON tidak memuat array "rules" pelamar.')
      const res = await api.post('/api/admin/cek-formasi/pelamar/bulk', {
        entries: list,
        settings: doc?.settings,
      })
      notify(`Import selesai: ${res.saved} rekap pelamar disimpan ke database.`)
      await Promise.all([loadPelamar(), loadStatus()])
    } catch (err) {
      notify(err.message || 'Gagal import file JSON pelamar.')
    } finally {
      setSavingPelamar(false)
    }
  }

  const meta = statusData?.meta || {}
  const pct = uploadProgress && uploadProgress.total > 0 ? Math.round((uploadProgress.done / uploadProgress.total) * 100) : 0

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <StatCard
          label="Total Formasi SSCASN"
          value={loadingStatus ? '…' : fmtNum(meta.totalFormasi || 0)}
          sub={meta.syncedAt ? `Sinkron ${fmtDate(meta.syncedAt)}` : 'Belum ada data'}
          icon={Briefcase}
          tone="accent"
        />
        <StatCard
          label="Total Kebutuhan"
          value={loadingStatus ? '…' : fmtNum(meta.totalKebutuhan || 0)}
          sub="kuota penerimaan"
          icon={Users}
          tone="ok"
        />
        <StatCard
          label="Jumlah Instansi"
          value={loadingStatus ? '…' : fmtNum(meta.totalInstansi || 0)}
          sub={`${(meta.events || []).length} event aktif`}
          icon={Building2}
          tone="neutral"
        />
        <StatCard
          label="Rekap Pelamar (Premium)"
          value={loadingStatus ? '…' : `${fmtNum(statusData?.pelamarInstansiCount || 0)} instansi`}
          sub={`${fmtNum(statusData?.pelamarCount || 0)} titik riwayat`}
          icon={Crown}
          tone="warn"
        />
      </section>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 rounded-xl border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setSubTab('import')}
            className={clsx(
              'flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition',
              subTab === 'import'
                ? 'bg-indigo-500 text-white shadow-sm'
                : 'text-muted hover:bg-elevated hover:text-fg'
            )}
          >
            <Database className="h-3.5 w-3.5" />
            Import Data Formasi SSCASN
          </button>
          <button
            type="button"
            onClick={() => setSubTab('pelamar')}
            className={clsx(
              'flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition',
              subTab === 'pelamar'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'text-muted hover:bg-elevated hover:text-fg'
            )}
          >
            <Crown className="h-3.5 w-3.5" />
            Kelola Pelamar Instansi (Premium)
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            loadStatus()
            if (subTab === 'pelamar') loadPelamar()
          }}
          className="btn-ghost min-h-[36px] px-3 py-1.5 text-xs"
        >
          <RefreshCw className={clsx('h-3.5 w-3.5 text-sky-400', (loadingStatus || loadingPelamar) && 'animate-spin')} />
          Muat Ulang
        </button>
      </div>

      {/* ================= SUB-TAB 1: IMPORT DATA FORMASI ================= */}
      {subTab === 'import' && (
        <div className="space-y-5">
          {/* Panduan ambil data dari SSCASN */}
          <section className="card space-y-4 p-4 sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-sm font-extrabold text-fg sm:text-base">
                  Import &amp; Sinkron Data Formasi SSCASN
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Hanya admin yang mengunggah data. Setelah tersimpan di Cloudflare D1, seluruh peserta langsung bisa mencari formasi tanpa perlu import apa pun.
                </p>
              </div>
              <a
                href={SSCASN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost min-h-[36px] shrink-0 self-start px-3 py-1.5 text-xs sm:self-auto"
              >
                <ExternalLink className="h-3.5 w-3.5 text-sky-400" />
                Buka SSCASN
              </a>
            </div>

            {/* Pilihan panduan */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-canvas/70 p-1 text-xs">
              <button
                type="button"
                onClick={() => setGuideMode('console')}
                className={clsx(
                  'cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition',
                  guideMode === 'console' ? 'bg-elevated text-sky-300' : 'text-muted hover:text-fg'
                )}
              >
                Cara 1 · Skrip Console (Paling Mudah)
              </button>
              <button
                type="button"
                onClick={() => setGuideMode('network')}
                className={clsx(
                  'cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition',
                  guideMode === 'network' ? 'bg-elevated text-sky-300' : 'text-muted hover:text-fg'
                )}
              >
                Cara 2 · File JSON / HAR
              </button>
            </div>

            {guideMode === 'console' ? (
              <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-4 text-xs text-muted">
                <ol className="list-decimal space-y-2 pl-4 leading-relaxed">
                  <li>
                    Buka halaman Daftar Formasi SSCASN, lalu klik tab event yang diinginkan dan tunggu daftar muncul.
                  </li>
                  <li>
                    Tekan <kbd className="rounded bg-elevated px-1.5 py-0.5 text-fg">F12</kbd> → buka tab <strong className="text-fg">Console</strong> → tempel skrip di bawah dan tekan Enter. File <code className="text-sky-300">sscasn-formasi-….json</code> akan otomatis terunduh.
                  </li>
                  <li>
                    Seret file JSON tersebut (atau file <code className="text-sky-300">formasi.json</code> yang sudah ada) ke kotak upload di bawah.
                  </li>
                </ol>
                <div className="relative rounded-xl border border-line-strong bg-canvas p-3">
                  <pre className="max-h-32 overflow-auto text-[11px] leading-relaxed text-sky-200/90">
                    <code>{CONSOLE_SNIPPET}</code>
                  </pre>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(CONSOLE_SNIPPET).catch(() => {})
                      setCopiedSnippet(true)
                      setTimeout(() => setCopiedSnippet(false), 1800)
                    }}
                    className="btn-primary absolute top-2.5 right-2.5 min-h-[32px] px-3 py-1 text-[11px]"
                  >
                    {copiedSnippet ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedSnippet ? 'Tersalin' : 'Salin Skrip'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-line bg-canvas/50 p-4 text-xs leading-relaxed text-muted">
                Anda dapat mengunggah langsung file <code className="text-sky-300">formasi.json</code> dari aplikasi Cek Formasi, file unduhan <code className="text-sky-300">sscasn-formasi-*.json</code>, file <code className="text-sky-300">.har</code> dari DevTools (<em>Save all as HAR with content</em>), atau menempel respons API <code className="text-sky-300">spf/…</code>.
              </div>
            )}

            {/* Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                readFiles([...e.dataTransfer.files])
              }}
              className={clsx(
                'flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition',
                dragOver
                  ? 'border-sky-400 bg-sky-500/12'
                  : 'border-line-strong bg-canvas/50 hover:border-indigo-400/60'
              )}
            >
              <Upload className="h-8 w-8 text-sky-400" />
              <p className="text-sm font-bold text-fg">
                Seret file JSON / HAR ke sini, atau pilih dari komputer
              </p>
              <p className="text-xs text-muted">
                Mendukung file besar (mis. 71 MB / 28.000+ formasi) — diunggah bertahap (chunked) agar aman di Cloudflare Worker.
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-primary min-h-[38px] px-4 py-2 text-xs"
                >
                  <FileJson className="h-4 w-4" />
                  Pilih File JSON / HAR
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={pasteFromClipboard}
                  className="btn-ghost min-h-[38px] px-4 py-2 text-xs"
                >
                  <ClipboardPaste className="h-4 w-4" />
                  Tempel dari Clipboard
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.har,.txt,application/json"
                  multiple
                  hidden
                  onChange={(e) => {
                    readFiles([...e.target.files])
                    e.target.value = ''
                  }}
                />
              </div>
            </div>

            {importNotice && (
              <div
                className={clsx(
                  'flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs',
                  importNotice.type === 'error'
                    ? 'border-rose-400/40 bg-rose-500/12 text-rose-200'
                    : 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200'
                )}
              >
                {importNotice.type === 'error' ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span>{importNotice.text}</span>
              </div>
            )}

            {/* Staged preview & Upload Progress */}
            {stagedList.length > 0 && (
              <div className="space-y-4 rounded-2xl border border-indigo-400/35 bg-elevated/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold tracking-wide text-fg uppercase">
                    Siap Diunggah ke Database ({fmtNum(stagedTotal)} formasi)
                  </h3>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => setStaged(new Map())}
                    className="cursor-pointer text-xs text-rose-300 hover:underline"
                  >
                    Batalkan antrean
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-line">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-line bg-canvas/80 text-faint">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Event</th>
                        <th className="px-3 py-2 text-right font-semibold">Formasi</th>
                        <th className="px-3 py-2 text-right font-semibold">Kebutuhan</th>
                        <th className="px-3 py-2 font-semibold">Sumber</th>
                        <th className="px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/70">
                      {stagedList.map((g) => (
                        <tr key={g.eventId}>
                          <td className="px-3 py-2 font-semibold text-fg">{g.name || g.eventId}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{fmtNum(g.records.length)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {fmtNum(g.records.reduce((s, r) => s + (toNum(r.jumlah) || 0), 0))}
                          </td>
                          <td className="px-3 py-2 text-muted">{g.source}</td>
                          <td className="px-2 py-2 text-right">
                            <button
                              type="button"
                              disabled={uploading}
                              onClick={() =>
                                setStaged((prev) => {
                                  const n = new Map(prev)
                                  n.delete(g.eventId)
                                  return n
                                })
                              }
                              className="cursor-pointer rounded p-1 text-faint hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-col gap-2 text-xs text-muted sm:flex-row sm:items-center sm:gap-5">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="cf-mode"
                      checked={mergeMode === 'merge'}
                      onChange={() => setMergeMode('merge')}
                      disabled={uploading}
                    />
                    <span>
                      <strong className="text-fg">Gabungkan per event</strong> (event lain dipertahankan)
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="cf-mode"
                      checked={mergeMode === 'replace'}
                      onChange={() => setMergeMode('replace')}
                      disabled={uploading}
                    />
                    <span>
                      <strong className="text-fg">Ganti semua</strong> (hapus data lama)
                    </span>
                  </label>
                </div>

                {uploadProgress && (
                  <div className="space-y-1.5 rounded-xl border border-sky-400/30 bg-canvas/80 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium text-sky-200">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {uploadProgress.phase}
                      </span>
                      <span className="font-bold text-fg tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-sky-400 to-emerald-400 transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={handleUploadToD1}
                    className="btn-emerald px-5 py-2.5 text-xs"
                  >
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    Upload {fmtNum(stagedTotal)} Formasi ke Database
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Event aktif & Danger Zone */}
          {meta.totalFormasi > 0 && (
            <section className="card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
              <div className="space-y-1">
                <h3 className="text-xs font-bold tracking-wide text-fg uppercase">Dataset Aktif di Database</h3>
                <div className="flex flex-wrap gap-2">
                  {(meta.events || []).map((ev) => (
                    <Badge key={ev.event_id} tone="accent">
                      {ev.nama_event}: {fmtNum(ev.total)} formasi · {fmtNum(ev.kebutuhan)} kebutuhan
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {confirmClear ? (
                  <>
                    <button
                      type="button"
                      disabled={clearing}
                      onClick={handleClearAllFormasi}
                      className="btn-quiet min-h-[36px] border border-rose-400/50 bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-200"
                    >
                      {clearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                      Ya, Hapus Semua
                    </button>
                    <button
                      type="button"
                      disabled={clearing}
                      onClick={() => setConfirmClear(false)}
                      className="btn-ghost min-h-[36px] px-3 py-1.5 text-xs"
                    >
                      Batal
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="btn-quiet min-h-[36px] border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Kosongkan Data Formasi
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ================= SUB-TAB 2: KELOLA PELAMAR INSTANSI ================= */}
      {subTab === 'pelamar' && (
        <div className="space-y-5">
          {/* Pengaturan & Mode Switcher */}
          <section className="card space-y-4 p-4 sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-sm font-extrabold text-fg sm:text-base">
                  Kelola Data Jumlah Pelamar per Instansi
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Data ini ditampilkan secara otomatis hanya kepada peserta berstatus <strong className="text-emerald-300">Akun Premium</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingPelamar}
                  onClick={() => pelamarJsonRef.current?.click()}
                  className="btn-ghost min-h-[36px] px-3 py-1.5 text-xs"
                >
                  <FileJson className="h-3.5 w-3.5 text-sky-400" />
                  Import pelamar-instansi.json
                </button>
                <input
                  ref={pelamarJsonRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => {
                    handleImportPelamarJson(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-line bg-canvas/50 p-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">Rasio dihitung dari</label>
                <select
                  name="pelamarBasis"
                  value={pelamarData.settings?.basis || 'pelamar'}
                  disabled={savingPelamar}
                  onChange={(e) => handleUpdateSettings({ basis: e.target.value })}
                  className="brand-select w-full"
                >
                  {Object.entries(PELAMAR_BASIS).map(([k, b]) => (
                    <option key={k} value={k}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">Tanggal Pendaftaran Ditutup</label>
                <input
                  type="date"
                  value={pelamarData.settings?.tutup || '2026-12-21'}
                  disabled={savingPelamar}
                  onChange={(e) => e.target.value && handleUpdateSettings({ tutup: e.target.value })}
                  className="input min-h-[38px] py-1.5 text-xs"
                />
              </div>
              <div className="flex items-end">
                <div className="flex w-full items-center gap-1 rounded-xl border border-line-strong bg-surface p-1 text-xs">
                  {[
                    { id: 'daftar', label: `Daftar (${pelamarData.items?.length || 0})` },
                    { id: 'tempel', label: 'Tempel Rekap' },
                    { id: 'manual', label: '+ Manual' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPelamarMode(m.id)}
                      className={clsx(
                        'flex-1 cursor-pointer rounded-lg px-2 py-1.5 font-semibold whitespace-nowrap transition',
                        pelamarMode === m.id ? 'bg-indigo-500 text-white' : 'text-muted hover:text-fg'
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* MODE: SMART PASTE */}
            {pelamarMode === 'tempel' && (
              <div className="space-y-3 rounded-2xl border border-line bg-elevated/40 p-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-fg">
                    Tempel tabel / teks rekap BKN (satu instansi per baris)
                  </label>
                  <textarea
                    rows={7}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={
                      'Contoh (tabel IG @bkngoidofficial):\nData hingga 1 Desember 2026 Pukul 09.49 WIB\n1 Kementerian Kehutanan 12345 6789\n2 Kementerian Hukum 23456 7890'
                    }
                    className="input font-mono text-xs"
                  />
                  <p className="mt-1 text-[11px] text-faint">
                    Dua angka terakhir per baris otomatis dibaca sebagai Pelamar &amp; Submit. Singkatan seperti KEMENHUT, BPKP, BPS, MA otomatis dicocokkan.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">Data per Tanggal</label>
                    <input
                      type="date"
                      value={pasteMeta.tanggal}
                      onChange={(e) => setPasteMeta((m) => ({ ...m, tanggal: e.target.value }))}
                      className="input min-h-[38px] py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">Jam (Opsional)</label>
                    <input
                      type="time"
                      value={pasteMeta.jam}
                      onChange={(e) => setPasteMeta((m) => ({ ...m, jam: e.target.value }))}
                      className="input min-h-[38px] py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">Sumber</label>
                    <input
                      type="text"
                      value={pasteMeta.sumber}
                      onChange={(e) => setPasteMeta((m) => ({ ...m, sumber: e.target.value }))}
                      placeholder="mis. IG @bkngoidofficial"
                      className="input min-h-[38px] py-1.5 text-xs"
                    />
                  </div>
                </div>

                {parsedPaste.length > 0 && (
                  <div className="max-h-64 overflow-auto rounded-xl border border-line">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 border-b border-line bg-canvas text-faint">
                        <tr>
                          <th className="px-3 py-2">Baris</th>
                          <th className="px-3 py-2">Dicocokkan ke Instansi</th>
                          <th className="px-3 py-2 text-right">Pelamar</th>
                          <th className="px-3 py-2 text-right">Submit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/70">
                        {parsedPaste.map((x, idx) => (
                          <tr key={idx} className={x.instansi && x.pelamar ? '' : 'bg-rose-500/8'}>
                            <td className="px-3 py-1.5 text-[11px] text-muted">{x.line}</td>
                            <td className="px-3 py-1.5 font-medium text-fg">
                              {x.instansi || <span className="text-amber-300">tidak dikenali — dilewati</span>}
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums">
                              {x.pelamar ? fmtNum(x.pelamar) : '–'}
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums">
                              {x.submit === null ? '–' : fmtNum(x.submit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted">
                    <strong className="text-fg">{validPasteRows.length}</strong> dari {parsedPaste.length} baris siap disimpan
                  </span>
                  <button
                    type="button"
                    disabled={!validPasteRows.length || !pasteMeta.tanggal || savingPelamar}
                    onClick={handleSavePaste}
                    className="btn-emerald min-h-[38px] px-4 py-2 text-xs"
                  >
                    {savingPelamar ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardPaste className="h-4 w-4" />}
                    Simpan {validPasteRows.length} Instansi
                  </button>
                </div>
              </div>
            )}

            {/* MODE: TAMBAH MANUAL */}
            {pelamarMode === 'manual' && (
              <form onSubmit={handleSaveManual} className="space-y-3 rounded-2xl border border-line bg-elevated/40 p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <SearchableSelect
                    label="Instansi"
                    value={manualForm.instansi}
                    options={instansiSelectOptions}
                    onChange={(v) => setManualForm((f) => ({ ...f, instansi: v }))}
                    placeholder="Pilih instansi..."
                  />
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">Jumlah Pelamar</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={manualForm.pelamar}
                      onChange={(e) => setManualForm((f) => ({ ...f, pelamar: e.target.value }))}
                      placeholder="mis. 54657"
                      className="input min-h-[40px] py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">Jumlah Submit (Opsional)</label>
                    <input
                      type="number"
                      min="0"
                      value={manualForm.submit}
                      onChange={(e) => setManualForm((f) => ({ ...f, submit: e.target.value }))}
                      placeholder="mis. 13281"
                      className="input min-h-[40px] py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">Data per Tanggal</label>
                    <input
                      type="date"
                      required
                      value={manualForm.tanggal}
                      onChange={(e) => setManualForm((f) => ({ ...f, tanggal: e.target.value }))}
                      className="input min-h-[40px] py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">Jam (Opsional)</label>
                    <input
                      type="time"
                      value={manualForm.jam}
                      onChange={(e) => setManualForm((f) => ({ ...f, jam: e.target.value }))}
                      className="input min-h-[40px] py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">Sumber</label>
                    <input
                      type="text"
                      value={manualForm.sumber}
                      onChange={(e) => setManualForm((f) => ({ ...f, sumber: e.target.value }))}
                      placeholder="mis. IG @bkngoidofficial"
                      className="input min-h-[40px] py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={savingPelamar || !manualForm.instansi} className="btn-emerald min-h-[38px] px-4 py-2 text-xs">
                    {savingPelamar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    Simpan Rekap
                  </button>
                </div>
              </form>
            )}

            {/* MODE: DAFTAR REKAP */}
            {pelamarMode === 'daftar' &&
              (loadingPelamar ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
                </div>
              ) : (pelamarData.items || []).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line-strong bg-canvas/40 p-8 text-center text-xs text-muted">
                  Belum ada data rekap pelamar. Gunakan tab <strong className="text-fg">Tempel Rekap</strong>,{' '}
                  <strong className="text-fg">+ Manual</strong>, atau tombol <strong className="text-fg">Import pelamar-instansi.json</strong>.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-line">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-line bg-elevated/90 text-[11px] text-faint uppercase">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Instansi</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Pelamar / Submit</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Kebutuhan</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Rasio</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Rekap</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/80">
                      {pelamarData.items.map((st) => {
                        const isOpen = expanded.has(st.instansi)
                        return (
                          <Fragment key={st.instansi}>
                            <tr
                              onClick={() =>
                                setExpanded((s) => {
                                  const next = new Set(s)
                                  next.has(st.instansi) ? next.delete(st.instansi) : next.add(st.instansi)
                                  return next
                                })
                              }
                              className="cursor-pointer hover:bg-elevated/50"
                            >
                              <td className="px-4 py-2.5 font-semibold text-fg">
                                <span className="inline-flex items-center gap-1.5">
                                  {isOpen ? (
                                    <ChevronDown className="h-3.5 w-3.5 text-sky-400" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5 text-faint" />
                                  )}
                                  {st.instansi}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">
                                <strong>{fmtNum(st.pelamar)}</strong> /{' '}
                                <span className="text-muted">{st.submit === null ? '–' : fmtNum(st.submit)}</span>
                              </td>
                              <td className="px-3 py-2.5 text-right text-muted tabular-nums">
                                {fmtNum(st.kebutuhan)}
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                <Badge tone="accent">{fmtRasio(st.rasio)}</Badge>
                              </td>
                              <td className="px-3 py-2.5 text-right whitespace-nowrap text-muted tabular-nums">
                                {st.history?.length || 1}× · {fmtDateOnly(st.latest?.tanggal)}
                              </td>
                              <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setManualForm((f) => ({ ...f, instansi: st.instansi, pelamar: '', submit: '' }))
                                    setPelamarMode('manual')
                                  }}
                                  className="cursor-pointer rounded-lg border border-line-strong bg-canvas/80 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-elevated"
                                >
                                  + Rekap
                                </button>
                              </td>
                            </tr>
                            {isOpen &&
                              (st.history || [])
                                .slice()
                                .reverse()
                                .map((h) => (
                                  <tr key={h.id} className="bg-canvas/60 text-[11px] text-muted">
                                    <td className="py-2 pr-3 pl-9">
                                      {fmtDateOnly(h.tanggal)}
                                      {h.jam ? ` · ${h.jam}` : ''}
                                      {h.sumber ? ` · ${h.sumber}` : ''}
                                    </td>
                                    <td className="px-3 py-2 text-right tabular-nums">
                                      {fmtNum(h.pelamar)} / {h.submit === null || h.submit === undefined ? '–' : fmtNum(h.submit)}
                                    </td>
                                    <td colSpan={3} />
                                    <td className="px-3 py-2 text-right">
                                      <button
                                        type="button"
                                        disabled={savingPelamar}
                                        onClick={() => handleDeletePelamar(h.id)}
                                        className="cursor-pointer rounded p-1 text-rose-300 hover:bg-rose-500/15"
                                        title="Hapus rekap ini"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                          </Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
          </section>
        </div>
      )}
    </div>
  )
}
