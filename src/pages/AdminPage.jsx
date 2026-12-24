import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  Shield,
  Users,
  Activity,
  BarChart3,
  Database,
  Heart,
  LogOut,
  RefreshCw,
  Search,
  Ban,
  CheckCircle2,
  Trash2,
  Plus,
  Edit3,
  Upload,
  Download,
  Save,
  Loader2,
  ArrowLeft,
  FolderPlus,
  Lock,
  Image as ImageIcon,
  FileJson,
  Smartphone,
  ShieldAlert,
  X,
  CreditCard,
  Ticket,
  Share2,
  Copy,
  Check,
  KeyRound,
  Wallet,
  UserPlus,
  Percent,
  Mail,
  Send,
  XCircle,
  SearchCheck,
  Eye,
} from 'lucide-react'
import clsx from 'clsx'
import AppShell from '../components/layout/AppShell.jsx'
import StatCard from '../components/ui/StatCard.jsx'
import Badge, { categoryTone } from '../components/ui/Badge.jsx'
import ModalDialog from '../components/ui/ModalDialog.jsx'
import AdminCekFormasiTab from '../components/admin/AdminCekFormasiTab.jsx'
import AdminVisitorsTab from '../components/admin/AdminVisitorsTab.jsx'
import AdminQrisConfigCard from '../components/admin/AdminQrisConfigCard.jsx'
import { api } from '../lib/api.js'
import { useStore } from '../hooks/useStore.jsx'
import { formatDateShort, formatDurationHuman, resolveImageSrc } from '../lib/shuffle.js'
import { RUMPUN_LIST } from '../data/formasi-catalog.js'

/**
 * Kompres & perkecil gambar (PNG/JPG/WebP) ke Data URI ringan (< 150 KB),
 * atau baca langsung teks mentah bila file berformat SVG.
 */
function processUploadedImage(file, maxSize = 680) {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
      const reader = new FileReader()
      reader.onerror = () => reject(new Error('Gagal membaca file SVG.'))
      reader.onload = () => resolve(String(reader.result || ''))
      reader.readAsText(file)
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'))
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
        const w = Math.round(img.width * scale)
        const h = Math.round(img.height * scale)
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

const IMPORT_TEMPLATE = {
  formasi: [
    {
      id: 'analis-kebijakan',
      nama: 'Analis Kebijakan',
      jenjang: 'Ahli Pertama',
      deskripsi: 'Analisis kebijakan publik, penyusunan naskah akademik, tata kelola pemerintahan, dan evaluasi kebijakan.',
      durasiMenit: 90,
      totalSoal: 100,
      kuota: {
        'Kebijakan Publik': 50,
        'Tata Kelola Pemerintahan': 50,
      },
    },
  ],
  questions: [
    {
      id: 'skb-ak-001',
      kategori: 'SKB',
      formasi: 'analis-kebijakan',
      subkategori: 'Kebijakan Publik',
      soal: 'Tulis teks soal di sini ...',
      gambar: null,
      opsi: [
        { teks: 'Opsi benar', skor: 5 },
        { teks: 'Opsi salah 1', skor: 0 },
        { teks: 'Opsi salah 2', skor: 0 },
        { teks: 'Opsi salah 3', skor: 0 },
        { teks: 'Opsi salah 4', skor: 0 },
      ],
      pembahasan: 'Tulis pembahasan di sini.',
    },
    {
      id: 'tiu-gbr-contoh',
      kategori: 'TIU',
      subkategori: 'Serial Gambar',
      soal: 'Contoh soal bergambar (mendukung string <svg...>, Data URI base64 data:image/..., atau URL https://...)',
      gambar: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60" width="120" height="60"><rect width="120" height="60" rx="8" fill="#f8fafc" stroke="#cbd5e1"/><circle cx="30" cy="30" r="14" fill="#1e293b"/><rect x="74" y="16" width="28" height="28" fill="#4338ca"/></svg>',
      opsi: [
        { teks: 'Opsi A (boleh teks saja atau tambahkan field "gambar")', skor: 5, gambar: null },
        { teks: 'Opsi B', skor: 0 },
        { teks: 'Opsi C', skor: 0 },
        { teks: 'Opsi D', skor: 0 },
        { teks: 'Opsi E', skor: 0 },
      ],
      pembahasan: 'Field gambar pada soal maupun opsi mendukung SVG mentah, base64 data:image/png;base64,..., atau URL HTTPS.',
    },
  ],
}

const EMPTY_QUESTION_FORM = {
  id: null,
  kategori: 'TWK',
  formasiId: 'pranata-komputer',
  subkategori: 'Nasionalisme',
  soal: '',
  gambar: null,
  pembahasan: '',
  opsi: [
    { teks: '', skor: 5, gambar: null },
    { teks: '', skor: 0, gambar: null },
    { teks: '', skor: 0, gambar: null },
    { teks: '', skor: 0, gambar: null },
    { teks: '', skor: 0, gambar: null },
  ],
}

const EMPTY_FORMASI_FORM = {
  editId: null,
  nama: '',
  jenjang: 'Ahli Pertama / Terampil',
  rumpunId: 'rumpun-administrasi',
  deskripsi: '',
  durasiMenit: 90,
  totalSoal: 100,
  kuotaText: '{\n  "Umum": 100\n}',
}

export default function AdminPage() {
  const { secretSlug } = useParams()
  const { refreshMeta } = useStore()

  // Gate check untuk URL Admin tersembunyi
  const [gateChecked, setGateChecked] = useState(false)
  const [gateValid, setGateValid] = useState(false)
  const [authenticated, setAuthenticated] = useState(false)
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loggingIn, setLoggingIn] = useState(false)

  const [tab, setTab] = useState('overview') // overview | visitors | users | attempts | bank | donation
  const [visitorsRefreshTick, setVisitorsRefreshTick] = useState(0)
  const [toast, setToast] = useState('')

  // Overview
  const [overview, setOverview] = useState(null)
  const [loadingOverview, setLoadingOverview] = useState(false)

  // Users & Device Bans
  const [users, setUsers] = useState([])
  const [blockedDevices, setBlockedDevices] = useState([])
  const [userSearch, setUserSearch] = useState('')
  const [blockModalUser, setBlockModalUser] = useState(null)
  const [blockDeviceChecked, setBlockDeviceChecked] = useState(true)
  const [blockReason, setBlockReason] = useState('Pelanggaran aturan simulasi')
  const [grantModalUser, setGrantModalUser] = useState(null)
  const [grantTickets, setGrantTickets] = useState(3)
  const [refModalUser, setRefModalUser] = useState(null)
  const [refEnabledForm, setRefEnabledForm] = useState(true)
  const [refCodeForm, setRefCodeForm] = useState('')
  const [refCustomPctForm, setRefCustomPctForm] = useState('')
  const [deleteUserTarget, setDeleteUserTarget] = useState(null)

  // Referrals & Flexible Commission Management
  const [refData, setRefData] = useState({
    settings: { partnerPct: 40, platformPct: 60, notifyEmail: '', emailProvider: 'resend' },
    summary: {},
    partners: [],
    availableUsers: [],
    commissions: [],
    withdrawals: [],
  })
  const [loadingRef, setLoadingRef] = useState(false)
  const [refPartnerPctInput, setRefPartnerPctInput] = useState(40)
  const [savingRefSettings, setSavingRefSettings] = useState(false)
  const [refNotifyEmail, setRefNotifyEmail] = useState('')
  const [refEmailProvider, setRefEmailProvider] = useState('resend')
  const [refEmailApiKey, setRefEmailApiKey] = useState('')
  const [refEmailFrom, setRefEmailFrom] = useState('')
  const [savingEmailCfg, setSavingEmailCfg] = useState(false)
  const [testingEmail, setTestingEmail] = useState(false)
  const [refSearch, setRefSearch] = useState('')
  const [copiedRefCode, setCopiedRefCode] = useState('')

  // Modal Kelola Status Withdraw DANA (proses | sukses | ditolak)
  const [wdModalTarget, setWdModalTarget] = useState(null)
  const [wdStatusForm, setWdStatusForm] = useState('sukses')
  const [wdNoteForm, setWdNoteForm] = useState('')
  const [savingWdStatus, setSavingWdStatus] = useState(false)

  // Modal Tambah Mitra Referral (pilih user terdaftar / buat user baru)
  const [addPartnerOpen, setAddPartnerOpen] = useState(false)
  const [addPartnerMode, setAddPartnerMode] = useState('existing') // existing | new
  const [addPartnerForm, setAddPartnerForm] = useState({
    userKey: '',
    name: '',
    email: '',
    password: '',
    code: '',
    useCustomPct: false,
    customPct: 40,
    enabled: true,
  })
  const [savingPartner, setSavingPartner] = useState(false)

  // Modal Edit Mitra Referral
  const [editPartnerTarget, setEditPartnerTarget] = useState(null)
  const [editPartnerForm, setEditPartnerForm] = useState({
    name: '',
    email: '',
    password: '',
    code: '',
    enabled: true,
    useCustomPct: false,
    customPct: 40,
  })

  // Modal Hapus / Cabut Mitra Referral
  const [deletePartnerTarget, setDeletePartnerTarget] = useState(null)
  const [deletePartnerMode, setDeletePartnerMode] = useState('revoke') // revoke | delete_user

  // Attempts (score-only)
  const [attempts, setAttempts] = useState([])
  const [attSearch, setAttSearch] = useState('')
  const [attType, setAttType] = useState('ALL')
  const [attStatus, setAttStatus] = useState('ALL')

  // Bank, Formasi & Bulk Import
  const [qList, setQList] = useState([])
  const [qTotal, setQTotal] = useState(0)
  const [qPage, setQPage] = useState(1)
  const [qCat, setQCat] = useState('ALL')
  const [qSearch, setQSearch] = useState('')
  const [qModalOpen, setQModalOpen] = useState(false)
  const [qForm, setQForm] = useState(EMPTY_QUESTION_FORM)
  const [savingQ, setSavingQ] = useState(false)

  const [formasiModalOpen, setFormasiModalOpen] = useState(false)
  const [formasiForm, setFormasiForm] = useState(EMPTY_FORMASI_FORM)
  const [formasiSearch, setFormasiSearch] = useState('')
  const [formasiRumpun, setFormasiRumpun] = useState('ALL')
  const [formasiPage, setFormasiPage] = useState(1)

  const [importModalOpen, setImportModalOpen] = useState(false)
  const [importJsonText, setImportJsonText] = useState('')
  const [importDefaultFormasi, setImportDefaultFormasi] = useState('')
  const [importPreview, setImportPreview] = useState(null)
  const [importError, setImportError] = useState('')
  const [importing, setImporting] = useState(false)
  const importFileRef = useRef(null)

  // Donation
  const [donation, setDonation] = useState({
    enabled: false,
    title: 'Dukung Pengembangan Simulasi CAT CPNS',
    description: '',
    qrisImage: '',
    ctaLabel: '',
    ctaUrl: '',
    accounts: [],
  })
  const [savingDonation, setSavingDonation] = useState(false)
  const qrisInputRef = useRef(null)

  // Payment (Midtrans) & Orders
  const [paymentCfg, setPaymentCfg] = useState({
    enabled: false,
    mode: 'midtrans_sandbox',
    freeQuestions: 10,
    packages: [
      { id: 'pack1', name: '1 Tiket Latihan', price: 2000, tickets: 1, badge: 'Satuan' },
      { id: 'pack3', name: '3 Tiket (1× Full SKD/SKB)', price: 5000, tickets: 3, badge: 'Hemat' },
      { id: 'pack9', name: '9 Tiket (3× Full SKD/SKB)', price: 10000, tickets: 9, badge: 'Paling Hemat' },
    ],
    midtransMerchantId: '',
    midtransClientKey: '',
    midtransServerKeyMasked: '',
    hasMidtransServerKey: false,
    serverKeySource: 'none',
    qrisStaticPayload: '',
    qrisMerchantName: '',
    qrisMerchantCity: '',
    qrisReady: false,
    qrisWebhookToken: '',
    qrisLastNotify: null,
    whatsappConfirm: '',
  })
  const [serverKeyInput, setServerKeyInput] = useState('')
  const [copiedWebhook, setCopiedWebhook] = useState(false)
  const [orders, setOrders] = useState([])
  const [savingPayment, setSavingPayment] = useState(false)

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3800)
  }

  // Verifikasi URL Rahasia Admin di server
  useEffect(() => {
    let cancelled = false
    setGateChecked(false)
    api
      .get(`/api/admin/gate?slug=${encodeURIComponent(secretSlug || '')}`)
      .then((r) => {
        if (cancelled) return
        setGateValid(Boolean(r.valid))
        setAuthenticated(Boolean(r.authenticated))
      })
      .catch(() => {
        if (!cancelled) setGateValid(false)
      })
      .finally(() => {
        if (!cancelled) setGateChecked(true)
      })
    return () => {
      cancelled = true
    }
  }, [secretSlug])

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true)
    try {
      const data = await api.get('/api/admin/overview')
      setOverview(data)
    } catch (err) {
      if (err.status === 401) setAuthenticated(false)
    } finally {
      setLoadingOverview(false)
    }
  }, [])

  const userSearchRef = useRef(userSearch)
  userSearchRef.current = userSearch
  const attSearchRef = useRef(attSearch)
  attSearchRef.current = attSearch
  const [debouncedQSearch, setDebouncedQSearch] = useState(qSearch)

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQSearch(qSearch), 300)
    return () => clearTimeout(id)
  }, [qSearch])

  const loadUsers = useCallback(async (q) => {
    const query = q !== undefined ? q : userSearchRef.current
    try {
      const [uRes, bRes] = await Promise.all([
        api.get(`/api/admin/users?q=${encodeURIComponent(query)}`),
        api.get('/api/admin/blocked-devices'),
      ])
      setUsers(uRes.users || [])
      setBlockedDevices(bRes.blockedDevices || [])
    } catch (err) {
      if (err.status === 401) setAuthenticated(false)
    }
  }, [])

  const loadAttempts = useCallback(async () => {
    try {
      const params = new URLSearchParams({ q: attSearchRef.current, type: attType, status: attStatus })
      const res = await api.get(`/api/admin/attempts?${params}`)
      setAttempts(res.attempts || [])
    } catch (err) {
      if (err.status === 401) setAuthenticated(false)
    }
  }, [attType, attStatus])

  const loadQuestions = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        kategori: qCat,
        q: debouncedQSearch,
        page: String(qPage),
        limit: '20',
      })
      const res = await api.get(`/api/admin/questions?${params}`)
      setQList(res.questions || [])
      setQTotal(res.total || 0)
    } catch (err) {
      if (err.status === 401) setAuthenticated(false)
    }
  }, [qCat, debouncedQSearch, qPage])

  const loadDonation = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/donation')
      if (res.donation) setDonation(res.donation)
    } catch (err) {
      if (err.status === 401) setAuthenticated(false)
    }
  }, [])

  const loadPaymentAndOrders = useCallback(async () => {
    try {
      const [pRes, oRes] = await Promise.all([
        api.get('/api/admin/payment'),
        api.get('/api/admin/orders'),
      ])
      if (pRes.payment) setPaymentCfg(pRes.payment)
      setOrders(oRes.orders || [])
    } catch (err) {
      if (err.status === 401) setAuthenticated(false)
    }
  }, [])

  const loadReferrals = useCallback(async () => {
    setLoadingRef(true)
    try {
      const res = await api.get('/api/admin/referrals')
      const settings = res.settings || { partnerPct: 40, platformPct: 60, notifyEmail: '', emailProvider: 'resend' }
      setRefData({
        settings,
        summary: res.summary || {},
        partners: res.partners || [],
        availableUsers: res.availableUsers || [],
        commissions: res.commissions || [],
        withdrawals: res.withdrawals || [],
      })
      setRefPartnerPctInput(settings.partnerPct ?? 40)
      setRefNotifyEmail(settings.notifyEmail || '')
      setRefEmailProvider(settings.emailProvider || 'resend')
      setRefEmailFrom(settings.emailFrom || '')
    } catch (err) {
      if (err.status === 401) setAuthenticated(false)
    } finally {
      setLoadingRef(false)
    }
  }, [])

  useEffect(() => {
    if (!authenticated) return
    loadOverview()
    loadReferrals()
    loadDonation()
    loadPaymentAndOrders()
  }, [authenticated, loadOverview, loadReferrals, loadDonation, loadPaymentAndOrders])

  useEffect(() => {
    if (!authenticated) return
    if (tab === 'users') loadUsers()
    else if (tab === 'referrals') loadReferrals()
    else if (tab === 'attempts') loadAttempts()
    else if (tab === 'bank') loadQuestions()
    else if (tab === 'payment') loadPaymentAndOrders()
    else if (tab === 'donation') loadDonation()
  }, [authenticated, tab, loadUsers, loadReferrals, loadAttempts, loadQuestions, loadPaymentAndOrders, loadDonation])

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoginError('')
    setLoggingIn(true)
    try {
      await api.post('/api/admin/login', { slug: secretSlug, password })
      setPassword('')
      setAuthenticated(true)
    } catch (err) {
      setLoginError(err.message || 'Password admin salah.')
    } finally {
      setLoggingIn(false)
    }
  }

  const handleLogout = async () => {
    await api.post('/api/admin/logout').catch(() => {})
    setAuthenticated(false)
  }

  const handleConfirmBlock = async (e) => {
    e.preventDefault()
    if (!blockModalUser) return
    try {
      await api.patch(`/api/admin/users/${encodeURIComponent(blockModalUser.key)}`, {
        isBlocked: true,
        blockDevice: blockDeviceChecked,
        reason: blockReason,
      })
      showToast(
        blockDeviceChecked
          ? `Akun ${blockModalUser.name} beserta perangkat & jaringannya berhasil diblokir.`
          : `Akun ${blockModalUser.name} berhasil diblokir.`
      )
      setBlockModalUser(null)
      loadUsers()
      loadOverview()
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleUnblockUser = async (u) => {
    try {
      await api.patch(`/api/admin/users/${encodeURIComponent(u.key)}`, {
        isBlocked: false,
      })
      showToast(`Akun ${u.name} & blokir perangkatnya telah dibuka kembali.`)
      loadUsers()
      loadOverview()
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleUnblockDeviceRow = async (banId) => {
    try {
      await api.delete(`/api/admin/blocked-devices/${encodeURIComponent(banId)}`)
      showToast('Blokir perangkat berhasil dicabut.')
      loadUsers()
      loadOverview()
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleDeleteUser = async () => {
    if (!deleteUserTarget) return
    try {
      await api.delete(`/api/admin/users/${encodeURIComponent(deleteUserTarget.key)}`)
      showToast(`Akun ${deleteUserTarget.name} telah dihapus.`)
      setDeleteUserTarget(null)
      loadUsers()
      loadOverview()
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleSaveQuestion = async (e) => {
    e.preventDefault()
    setSavingQ(true)
    try {
      if (qForm.id) {
        await api.put(`/api/admin/questions/${encodeURIComponent(qForm.id)}`, qForm)
        showToast('Soal berhasil diperbarui.')
      } else {
        await api.post('/api/admin/questions', qForm)
        showToast('Soal baru berhasil ditambahkan ke database D1.')
      }
      setQModalOpen(false)
      loadQuestions()
      loadOverview()
      refreshMeta()
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan soal.')
    } finally {
      setSavingQ(false)
    }
  }

  const handleDeleteQuestion = async (id) => {
    if (!window.confirm('Hapus soal ini permanen dari database D1?')) return
    try {
      await api.delete(`/api/admin/questions/${encodeURIComponent(id)}`)
      showToast('Soal dihapus.')
      loadQuestions()
      loadOverview()
      refreshMeta()
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleSaveFormasi = async (e) => {
    e.preventDefault()
    let kuota = { Umum: Number(formasiForm.totalSoal || 100) }
    try {
      if (formasiForm.kuotaText.trim()) {
        kuota = JSON.parse(formasiForm.kuotaText)
      }
    } catch {
      showToast('Format JSON kuota sub-materi tidak valid.')
      return
    }

    try {
      const rumpunObj = RUMPUN_LIST.find((r) => r.id === formasiForm.rumpunId)
      const payload = {
        nama: formasiForm.nama,
        jenjang: formasiForm.jenjang,
        rumpunId: rumpunObj?.id || formasiForm.rumpunId || 'rumpun-administrasi',
        rumpun: rumpunObj?.nama || 'Administrasi, SDM & Pelayanan Publik',
        deskripsi: formasiForm.deskripsi,
        durasiMenit: Number(formasiForm.durasiMenit),
        totalSoal: Number(formasiForm.totalSoal),
        kuota,
      }
      if (formasiForm.editId) {
        await api.put(`/api/admin/formasi/${encodeURIComponent(formasiForm.editId)}`, payload)
        showToast(`Formasi "${formasiForm.nama}" diperbarui.`)
      } else {
        await api.post('/api/admin/formasi', payload)
        showToast(`Formasi "${formasiForm.nama}" berhasil ditambahkan.`)
      }
      setFormasiModalOpen(false)
      setFormasiForm(EMPTY_FORMASI_FORM)
      loadOverview()
      refreshMeta()
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleDeleteFormasi = async (f) => {
    if (!window.confirm(`Hapus formasi "${f.nama}" beserta seluruh soal SKB milik formasi ini?`)) return
    try {
      await api.delete(`/api/admin/formasi/${encodeURIComponent(f.id)}`)
      showToast(`Formasi "${f.nama}" dihapus.`)
      loadOverview()
      loadQuestions()
      refreshMeta()
    } catch (err) {
      showToast(err.message)
    }
  }

  // Parse preview JSON untuk Bulk Import
  const parseImportPreview = (text) => {
    setImportJsonText(text)
    setImportError('')
    if (!text.trim()) {
      setImportPreview(null)
      return
    }
    try {
      const parsed = JSON.parse(text)
      const fList = Array.isArray(parsed) ? [] : Array.isArray(parsed.formasi) ? parsed.formasi : []
      const qArr = Array.isArray(parsed) ? parsed : Array.isArray(parsed.questions) ? parsed.questions : []
      const imgCount = qArr.filter(
        (q) => Boolean(q?.gambar) || (Array.isArray(q?.opsi) && q.opsi.some((o) => Boolean(o?.gambar)))
      ).length
      setImportPreview({
        formasiCount: fList.length,
        questionCount: qArr.length,
        withImages: imgCount,
      })
    } catch (err) {
      setImportPreview(null)
      setImportError(`JSON tidak valid: ${err.message}`)
    }
  }

  const handleDownloadTemplate = () => {
    const blob = new Blob([JSON.stringify(IMPORT_TEMPLATE, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'template-import-formasi-soal-cpns.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImportFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      parseImportPreview(text)
    } catch {
      setImportError('Gagal membaca file JSON.')
    } finally {
      e.target.value = ''
    }
  }

  const handleRunBulkImport = async () => {
    setImportError('')
    let parsed
    try {
      parsed = JSON.parse(importJsonText)
    } catch {
      setImportError('Format JSON tidak valid.')
      return
    }
    setImporting(true)
    try {
      const payload = Array.isArray(parsed)
        ? { questions: parsed, ...(importDefaultFormasi ? { defaultFormasiId: importDefaultFormasi } : {}) }
        : { ...parsed, ...(importDefaultFormasi ? { defaultFormasiId: importDefaultFormasi } : {}) }
      const res = await api.post('/api/admin/import', payload)
      showToast(
        `Import selesai: ${res.importedFormasi} formasi & ${res.importedQuestions} soal masuk D1${
          res.skipped ? ` (${res.skipped} dilewati)` : ''
        }.`
      )
      if (res.errors?.length) {
        setImportError(res.errors.join(' | '))
      } else {
        setImportModalOpen(false)
        setImportJsonText('')
        setImportPreview(null)
      }
      loadOverview()
      loadQuestions()
      refreshMeta()
    } catch (err) {
      setImportError(err.message || 'Gagal melakukan import.')
    } finally {
      setImporting(false)
    }
  }

  const handleUploadQris = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await processUploadedImage(file, 960)
      setDonation((prev) => ({ ...prev, qrisImage: dataUrl }))
      showToast('Gambar QRIS siap disimpan — klik "Simpan Konfigurasi Donasi".')
    } catch (err) {
      showToast(err.message)
    } finally {
      e.target.value = ''
    }
  }

  const handleSaveDonation = async (e) => {
    e.preventDefault()
    setSavingDonation(true)
    try {
      const res = await api.put('/api/admin/donation', donation)
      setDonation(res.donation)
      await refreshMeta()
      showToast('Konfigurasi donasi berhasil disimpan ke database!')
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan konfigurasi donasi.')
    } finally {
      setSavingDonation(false)
    }
  }

  const handleSavePayment = async (e) => {
    e.preventDefault()
    setSavingPayment(true)
    try {
      const payload = {
        ...paymentCfg,
        ...(serverKeyInput.trim() ? { midtransServerKey: serverKeyInput.trim() } : {}),
      }
      const res = await api.put('/api/admin/payment', payload)
      if (res.payment) setPaymentCfg(res.payment)
      setServerKeyInput('')
      await refreshMeta()
      showToast('Konfigurasi pembayaran & paket tiket berhasil disimpan!')
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan konfigurasi pembayaran.')
    } finally {
      setSavingPayment(false)
    }
  }

  const handleRegenerateQrisToken = async () => {
    if (!window.confirm('Acak ulang Webhook Secret Token QRIS? Token lama di MacroDroid harus diperbarui.')) return
    setSavingPayment(true)
    try {
      const res = await api.put('/api/admin/payment', { ...paymentCfg, regenerateQrisToken: true })
      if (res.payment) setPaymentCfg(res.payment)
      showToast('Token webhook QRIS baru berhasil dibuat — perbarui juga di MacroDroid.')
    } catch (err) {
      showToast(err.message || 'Gagal membuat token baru.')
    } finally {
      setSavingPayment(false)
    }
  }

  const handleClearServerKey = async () => {
    if (!window.confirm('Hapus Midtrans Server Key yang tersimpan di database?')) return
    setSavingPayment(true)
    try {
      const res = await api.put('/api/admin/payment', { ...paymentCfg, clearServerKey: true })
      if (res.payment) setPaymentCfg(res.payment)
      setServerKeyInput('')
      await refreshMeta()
      showToast('Midtrans Server Key telah dihapus.')
    } catch (err) {
      showToast(err.message)
    } finally {
      setSavingPayment(false)
    }
  }

  const handleOrderAction = async (orderId, action) => {
    if (
      action === 'recover' &&
      !window.confirm(
        `Pulihkan pesanan batal ${orderId} menjadi LUNAS? Tiket, status VIP, omzet & komisi referral akan otomatis diaktifkan.`
      )
    ) {
      return
    }
    try {
      await api.patch(`/api/admin/orders/${encodeURIComponent(orderId)}`, { action })
      showToast(
        action === 'approve'
          ? 'Pembayaran disetujui, tiket & komisi referral otomatis dicatat!'
          : action === 'recover'
            ? 'Pesanan batal berhasil dipulihkan menjadi LUNAS & tiket sudah masuk!'
            : 'Transaksi dibatalkan.'
      )
      loadPaymentAndOrders()
      loadOverview()
      loadUsers()
      loadReferrals()
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleGrantTicketSubmit = async (e) => {
    e.preventDefault()
    if (!grantModalUser) return
    try {
      await api.post(`/api/admin/users/${encodeURIComponent(grantModalUser.key)}/grant`, {
        addTickets: Number(grantTickets || 0),
      })
      showToast(`+${grantTickets} tiket berhasil ditambahkan ke ${grantModalUser.name}!`)
      setGrantModalUser(null)
      setGrantTickets(3)
      loadUsers()
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleResetTickets = async () => {
    if (!grantModalUser) return
    try {
      await api.post(`/api/admin/users/${encodeURIComponent(grantModalUser.key)}/grant`, {
        setTickets: 0,
      })
      showToast(`Saldo tiket milik ${grantModalUser.name} direset ke 0.`)
      setGrantModalUser(null)
      loadUsers()
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleSaveReferralModal = async (e) => {
    e.preventDefault()
    if (!refModalUser) return
    try {
      const res = await api.post(`/api/admin/users/${encodeURIComponent(refModalUser.key)}/referral`, {
        enabled: refEnabledForm,
        code: refCodeForm.trim() || undefined,
        customPct: refCustomPctForm === '' ? null : Number(refCustomPctForm),
      })
      showToast(
        res.referralEnabled
          ? `Referral aktif untuk ${refModalUser.name} (Kode: ${res.referralCode})`
          : `Referral dinonaktifkan untuk ${refModalUser.name}.`
      )
      setRefModalUser(null)
      loadUsers()
      loadReferrals()
    } catch (err) {
      showToast(err.message || 'Gagal mengatur referral user.')
    }
  }

  const handleSaveRefSettings = async (e) => {
    e.preventDefault()
    const pct = Number(refPartnerPctInput)
    if (!Number.isFinite(pct) || pct < 1 || pct > 95) {
      showToast('Persentase mitra harus antara 1% hingga 95%.')
      return
    }
    setSavingRefSettings(true)
    try {
      const res = await api.put('/api/admin/referrals/settings', { partnerPct: pct })
      showToast(
        `Skema bagi hasil global diperbarui: ${res.settings.partnerPct}% Mitra / ${res.settings.platformPct}% Pengelola.`
      )
      loadReferrals()
      refreshMeta()
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan pengaturan bagi hasil.')
    } finally {
      setSavingRefSettings(false)
    }
  }

  const handleSaveEmailSettings = async (e) => {
    e.preventDefault()
    setSavingEmailCfg(true)
    try {
      await api.put('/api/admin/referrals/settings', {
        notifyEmail: refNotifyEmail.trim(),
        emailProvider: refEmailProvider,
        emailFrom: refEmailFrom.trim(),
        ...(refEmailApiKey.trim() ? { emailApiKey: refEmailApiKey.trim() } : {}),
      })
      setRefEmailApiKey('')
      showToast(`Pengaturan email notifikasi ke ${refNotifyEmail.trim()} berhasil disimpan!`)
      loadReferrals()
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan pengaturan email.')
    } finally {
      setSavingEmailCfg(false)
    }
  }

  const handleSendTestEmail = async () => {
    setTestingEmail(true)
    try {
      const res = await api.post('/api/admin/referrals/test-email', {})
      showToast(`Email tes berhasil dikirim ke ${res.notifyEmail}! Silakan cek kotak masuk / spam.`)
    } catch (err) {
      showToast(err.message || 'Gagal mengirim email tes.')
    } finally {
      setTestingEmail(false)
    }
  }

  const handleQuickWithdrawStatus = async (w, nextStatus) => {
    try {
      await api.patch(`/api/admin/referrals/withdrawals/${encodeURIComponent(w.id)}`, {
        status: nextStatus,
      })
      showToast(
        nextStatus === 'sukses'
          ? `Withdraw ${w.profileName} (Rp ${Number(w.amount).toLocaleString('id-ID')}) ditandai SUKSES — saldo mitra otomatis berkurang!`
          : nextStatus === 'ditolak'
            ? `Withdraw ${w.profileName} ditandai DITOLAK — saldo mitra dikembalikan.`
            : `Status withdraw dikembalikan ke PROSES.`
      )
      loadReferrals()
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui status withdraw.')
    }
  }

  const handleSaveWithdrawModal = async (e) => {
    e.preventDefault()
    if (!wdModalTarget) return
    setSavingWdStatus(true)
    try {
      await api.patch(`/api/admin/referrals/withdrawals/${encodeURIComponent(wdModalTarget.id)}`, {
        status: wdStatusForm,
        adminNote: wdNoteForm.trim(),
      })
      showToast(`Status withdraw ${wdModalTarget.profileName} diubah menjadi ${wdStatusForm.toUpperCase()}.`)
      setWdModalTarget(null)
      loadReferrals()
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan status withdraw.')
    } finally {
      setSavingWdStatus(false)
    }
  }

  const handleDeleteWithdraw = async (w) => {
    if (!window.confirm(`Hapus riwayat withdraw Rp ${Number(w.amount).toLocaleString('id-ID')} milik ${w.profileName}?`)) return
    try {
      await api.delete(`/api/admin/referrals/withdrawals/${encodeURIComponent(w.id)}`)
      showToast('Data withdraw dihapus.')
      loadReferrals()
    } catch (err) {
      showToast(err.message || 'Gagal menghapus data withdraw.')
    }
  }

  const handleCopyDanaNumber = async (num) => {
    try {
      await navigator.clipboard.writeText(num)
      showToast(`Nomor DANA tersalin: ${num}`)
    } catch {
      showToast(`Nomor DANA: ${num}`)
    }
  }

  const openAddPartnerModal = () => {
    const defaultPct = refData.settings?.partnerPct ?? 40
    setAddPartnerMode(refData.availableUsers?.length ? 'existing' : 'new')
    setAddPartnerForm({
      userKey: refData.availableUsers?.[0]?.key || '',
      name: '',
      email: '',
      password: '',
      code: '',
      useCustomPct: false,
      customPct: defaultPct,
      enabled: true,
    })
    setAddPartnerOpen(true)
  }

  const handleAddPartnerSubmit = async (e) => {
    e.preventDefault()
    setSavingPartner(true)
    try {
      const payload =
        addPartnerMode === 'existing'
          ? {
              mode: 'existing',
              userKey: addPartnerForm.userKey,
              code: addPartnerForm.code.trim() || undefined,
              enabled: addPartnerForm.enabled,
              customPct: addPartnerForm.useCustomPct ? Number(addPartnerForm.customPct) : null,
            }
          : {
              mode: 'new',
              name: addPartnerForm.name.trim(),
              email: addPartnerForm.email.trim(),
              password: addPartnerForm.password,
              code: addPartnerForm.code.trim() || undefined,
              enabled: addPartnerForm.enabled,
              customPct: addPartnerForm.useCustomPct ? Number(addPartnerForm.customPct) : null,
            }
      const res = await api.post('/api/admin/referrals/partners', payload)
      showToast(`Mitra referral berhasil ditambahkan (Kode: ${res.referralCode})!`)
      setAddPartnerOpen(false)
      loadReferrals()
      loadUsers()
      loadOverview()
    } catch (err) {
      showToast(err.message || 'Gagal menambahkan mitra referral.')
    } finally {
      setSavingPartner(false)
    }
  }

  const openEditPartnerModal = (p) => {
    const defaultPct = refData.settings?.partnerPct ?? 40
    setEditPartnerTarget(p)
    setEditPartnerForm({
      name: p.name || '',
      email: p.email || '',
      password: '',
      code: p.referralCode || '',
      enabled: Boolean(p.referralEnabled),
      useCustomPct: p.customPct !== null && p.customPct !== undefined,
      customPct: p.customPct ?? defaultPct,
    })
  }

  const handleEditPartnerSubmit = async (e) => {
    e.preventDefault()
    if (!editPartnerTarget) return
    setSavingPartner(true)
    try {
      await api.put(`/api/admin/referrals/partners/${encodeURIComponent(editPartnerTarget.key)}`, {
        name: editPartnerForm.name.trim(),
        email: editPartnerForm.email.trim(),
        password: editPartnerForm.password || undefined,
        code: editPartnerForm.code.trim() || undefined,
        enabled: editPartnerForm.enabled,
        customPct: editPartnerForm.useCustomPct ? Number(editPartnerForm.customPct) : null,
      })
      showToast(`Data mitra "${editPartnerForm.name.trim()}" berhasil diperbarui.`)
      setEditPartnerTarget(null)
      loadReferrals()
      loadUsers()
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui data mitra.')
    } finally {
      setSavingPartner(false)
    }
  }

  const handleConfirmDeletePartner = async () => {
    if (!deletePartnerTarget) return
    try {
      await api.delete(
        `/api/admin/referrals/partners/${encodeURIComponent(deletePartnerTarget.key)}?mode=${deletePartnerMode}`
      )
      showToast(
        deletePartnerMode === 'delete_user'
          ? `Akun mitra "${deletePartnerTarget.name}" telah dihapus permanen.`
          : `Akses referral "${deletePartnerTarget.name}" telah dicabut (akun peserta tetap aman).`
      )
      setDeletePartnerTarget(null)
      loadReferrals()
      loadUsers()
      loadOverview()
    } catch (err) {
      showToast(err.message || 'Gagal menghapus mitra referral.')
    }
  }

  const handleCopyPartnerLink = async (code) => {
    if (!code) return
    const url = `${window.location.origin}/?ref=${encodeURIComponent(code)}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedRefCode(code)
      showToast(`Link referral tersalin: ${url}`)
      setTimeout(() => setCopiedRefCode(''), 2000)
    } catch {
      showToast(url)
    }
  }

  const handleDeleteCommission = async (comm) => {
    if (!window.confirm(`Hapus catatan komisi Rp ${Number(comm.commissionAmount).toLocaleString('id-ID')} milik ${comm.referrerName}?`)) return
    try {
      await api.delete(`/api/admin/referrals/commissions/${encodeURIComponent(comm.id)}`)
      showToast('Catatan komisi berhasil dihapus.')
      loadReferrals()
    } catch (err) {
      showToast(err.message || 'Gagal menghapus catatan komisi.')
    }
  }

  const handleToggleCommissionPayout = async (comm) => {
    const nextStatus = comm.payoutStatus === 'paid' ? 'unpaid' : 'paid'
    try {
      await api.patch(`/api/admin/referrals/commissions/${encodeURIComponent(comm.id)}`, {
        payoutStatus: nextStatus,
      })
      showToast(
        nextStatus === 'paid'
          ? `Bagi hasil ${comm.referrerName} (Rp ${Number(comm.commissionAmount).toLocaleString('id-ID')}) ditandai LUNAS!`
          : `Status bagi hasil dikembalikan ke BELUM LUNAS.`
      )
      loadReferrals()
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui status bagi hasil.')
    }
  }

  // Loading cek URL rahasia
  if (!gateChecked) {
    return (
      <AppShell showNav={false}>
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-sky-400" />
        </div>
      </AppShell>
    )
  }

  // Jika URL salah (misal orang iseng coba /admin), langsung arahkan ke beranda tanpa petunjuk
  if (!gateValid) {
    return <Navigate to="/" replace />
  }

  // Halaman Login Admin
  if (!authenticated) {
    return (
      <AppShell showNav={false}>
        <div className="mx-auto flex max-w-md flex-col justify-center py-10 sm:py-16">
          <Link to="/" className="btn-quiet mb-4 self-start px-2.5 py-1.5 text-xs">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Beranda
          </Link>

          <div className="card relative overflow-hidden p-6 sm:p-8">
            <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-indigo-500 via-sky-400 to-emerald-400" />
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-lg shadow-indigo-500/25">
                <Shield className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-lg font-extrabold text-fg">Akses Admin Terbatas</h1>
                <p className="text-xs text-faint">Dilindungi URL rahasia &amp; kunci brute-force</p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label htmlFor="admin-password" className="label block">
                  Password Admin
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="admin-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password admin"
                    autoFocus
                    className="input pr-10"
                  />
                  <Lock className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
                </div>
                {loginError && <p className="mt-2 text-xs font-medium text-rose-300">{loginError}</p>}
              </div>

              <button type="submit" disabled={loggingIn} className="btn-primary w-full py-3">
                {loggingIn ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memverifikasi...
                  </>
                ) : (
                  'Masuk ke Panel Admin'
                )}
              </button>
            </form>
          </div>
        </div>
      </AppShell>
    )
  }

  const TABS = [
    { id: 'overview', label: 'Ringkasan', icon: BarChart3 },
    { id: 'visitors', label: 'Pengunjung', icon: Eye },
    { id: 'users', label: 'Akun, Tiket & Blokir', icon: Users },
    { id: 'referrals', label: 'Referral & Bagi Hasil', icon: Share2 },
    { id: 'payment', label: 'Pembayaran & Tiket', icon: CreditCard },
    { id: 'attempts', label: 'Riwayat Nilai', icon: Activity },
    { id: 'bank', label: 'Formasi, Soal & Import', icon: Database },
    { id: 'cek-formasi', label: 'Cek Formasi SSCASN', icon: SearchCheck },
    { id: 'donation', label: 'Donasi', icon: Heart },
  ]

  return (
    <AppShell showNav={false}>
      <div className="animate-fade-in space-y-6">
        {/* Header Admin */}
        <header className="card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-md shadow-indigo-500/25">
              <Shield className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold text-fg sm:text-xl">Panel Admin CAT CPNS</h1>
              <p className="text-xs text-muted">
                Kontrol penuh akun, blokir perangkat, import soal + gambar, &amp; donasi
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                loadOverview()
                if (tab === 'visitors') setVisitorsRefreshTick((n) => n + 1)
                if (tab === 'users') loadUsers()
                if (tab === 'referrals') loadReferrals()
                if (tab === 'payment') loadPaymentAndOrders()
                if (tab === 'attempts') loadAttempts()
                if (tab === 'bank') loadQuestions()
                if (tab === 'donation') loadDonation()
              }}
              className="btn-ghost min-h-[38px] px-3 py-1.5 text-xs"
            >
              <RefreshCw className={clsx('h-3.5 w-3.5 text-sky-400', loadingOverview && 'animate-spin')} />
              Refresh
            </button>
            <Link to="/" className="btn-ghost min-h-[38px] px-3 py-1.5 text-xs">
              Web Peserta
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-quiet min-h-[38px] border border-rose-400/25 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        </header>

        {toast && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
            {toast}
          </div>
        )}

        {/* Navigasi Tab */}
        <nav className="flex gap-1.5 overflow-x-auto rounded-2xl border border-line bg-surface/90 p-1.5">
          {TABS.map((t) => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={clsx(
                  'flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition sm:text-sm',
                  active
                    ? 'bg-gradient-to-r from-indigo-500 to-sky-500 text-white shadow-md shadow-indigo-500/20'
                    : 'text-muted hover:bg-elevated hover:text-fg'
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
              </button>
            )
          })}
        </nav>

        {/* ================= TAB 1: OVERVIEW ================= */}
        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <section className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
              <StatCard
                label="Total Akun"
                value={overview.totalProfiles}
                sub={`${overview.blockedProfiles} diblokir · ${overview.blockedDevices || 0} perangkat`}
                icon={Users}
                tone="accent"
              />
              <StatCard
                label="Sedang Online"
                value={overview.onlineUsers}
                sub="Aktif ≤ 3 menit terakhir"
                icon={Activity}
                tone="ok"
              />
              <StatCard
                label="Total Simulasi"
                value={overview.totalAttempts}
                sub={`${overview.skdAttempts} SKD · ${overview.skbAttempts} SKB`}
                icon={BarChart3}
                tone="neutral"
              />
              <StatCard
                label="Bank Soal (D1)"
                value={overview.totalQuestions}
                sub={`Rata-rata SKD: ${overview.avgSkdTotal} · PG ${overview.skdPassRate}%`}
                icon={Database}
                tone="warn"
              />
            </section>

            <section className="grid gap-5 md:grid-cols-2">
              <div className="card p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-fg">Distribusi Soal di Database D1</h2>
                  <span className="text-xs font-bold text-sky-300 tabular-nums">
                    {overview.totalQuestions} total
                  </span>
                </div>

                {/* Stacked Bar Proporsi Bank Soal */}
                <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-canvas p-0.5">
                  {[
                    ['TWK', 'bg-amber-400'],
                    ['TIU', 'bg-sky-400'],
                    ['TKP', 'bg-violet-400'],
                    ['SKB', 'bg-emerald-400'],
                  ].map(([k, bg]) => {
                    const cnt = overview.questionsByCategory?.[k] || 0
                    const pct = overview.totalQuestions > 0 ? (cnt / overview.totalQuestions) * 100 : 0
                    return (
                      <div
                        key={k}
                        className={clsx('h-full first:rounded-l-full last:rounded-r-full', bg)}
                        style={{ width: `${pct}%` }}
                        title={`${k}: ${cnt} soal (${Math.round(pct)}%)`}
                      />
                    )
                  })}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  {[
                    ['TWK', 'from-amber-500 to-yellow-300'],
                    ['TIU', 'from-sky-500 to-cyan-300'],
                    ['TKP', 'from-violet-500 to-fuchsia-400'],
                    ['SKB', 'from-emerald-500 to-teal-300'],
                  ].map(([k, grad]) => {
                    const cnt = overview.questionsByCategory?.[k] || 0
                    const pct = overview.totalQuestions > 0 ? Math.round((cnt / overview.totalQuestions) * 100) : 0
                    return (
                      <div key={k} className="rounded-xl border border-line-strong/70 bg-elevated/70 p-4">
                        <div className="flex items-center justify-between">
                          <Badge tone={categoryTone(k)}>{k}</Badge>
                          <span className="text-xs font-bold text-muted tabular-nums">{pct}%</span>
                        </div>
                        <div className="mt-2 text-2xl font-extrabold text-fg tabular-nums">{cnt}</div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                          <div className={clsx('h-full rounded-full bg-gradient-to-r', grad)} style={{ width: `${Math.max(4, pct)}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Rasio Lulus PG SKD */}
                <div className="mt-4 rounded-xl border border-line-strong/70 bg-elevated/60 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-muted">Rasio Lulus PG SKD Peserta</span>
                    <span className="font-extrabold text-emerald-300 tabular-nums">
                      {overview.skdPassRate}% · Rata-rata {overview.avgSkdTotal}/550
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-canvas">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-sky-400 to-emerald-400"
                      style={{ width: `${Math.max(4, overview.skdPassRate)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="card p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-fg">
                    Formasi SKB Terdaftar ({(overview.formasi || []).length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setFormasiForm(EMPTY_FORMASI_FORM)
                      setFormasiModalOpen(true)
                    }}
                    className="btn-ghost min-h-[34px] px-3 py-1 text-xs"
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-emerald-400" />
                    Tambah Formasi
                  </button>
                </div>
                <ul className="mt-4 max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {(overview.formasi || []).map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-line-strong/70 bg-elevated/70 p-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-fg">{f.nama}</div>
                        <div className="truncate text-xs text-muted">
                          {f.rumpun ? `${f.rumpun} · ` : ''}{f.jenjang} · {f.totalSoal} soal
                        </div>
                      </div>
                      <Badge tone="ok" className="shrink-0">{f.status}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        )}

        {/* ================= TAB 2: AKUN & BLOKIR PERANGKAT ================= */}
        {tab === 'users' && (
          <div className="space-y-5">
            <section className="card space-y-4 p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-bold text-fg">Daftar Akun Peserta ({users.length})</h2>
                  <p className="text-xs text-muted">
                    Blokir akun sekaligus perangkat/jaringannya agar tidak bisa membuat akun baru atau ganti browser.
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    loadUsers(userSearch)
                  }}
                  className="flex gap-2"
                >
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-faint" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Cari nama peserta..."
                      className="input min-h-[40px] py-2 pl-9 text-xs"
                    />
                  </div>
                  <button type="submit" className="btn-primary min-h-[40px] px-3.5 py-2 text-xs">
                    Cari
                  </button>
                </form>
              </div>

              {users.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line-strong py-10 text-center text-xs text-muted">
                  Belum ada akun peserta yang cocok.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-line">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-line bg-elevated text-faint">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Peserta &amp; Email</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold">Tiket &amp; Referral</th>
                        <th className="px-4 py-3 font-semibold">Tes</th>
                        <th className="px-4 py-3 font-semibold">SKD</th>
                        <th className="px-4 py-3 font-semibold">SKB</th>
                        <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {users.map((u) => (
                        <tr key={u.key} className="hover:bg-elevated/50">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-fg">{u.name}</div>
                            <div className="text-[11px] text-sky-300">{u.email || 'Akun lama (belum ada email)'}</div>
                            <div className="text-[10px] text-faint">Aktif: {formatDateShort(u.lastSeenAt)}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              {u.isBlocked ? (
                                <Badge tone="bad">
                                  {u.deviceBanned ? 'Diblokir + Perangkat' : 'Diblokir'}
                                </Badge>
                              ) : u.online ? (
                                <Badge tone="ok">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                  Online
                                </Badge>
                              ) : (
                                <Badge tone="neutral">Offline</Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <Badge tone={u.tickets > 0 ? 'cyan' : 'neutral'}>
                                <Ticket className="h-3 w-3" />
                                {u.tickets || 0} Tiket
                              </Badge>
                              {u.isVipBuyer && <Badge tone="ok">VIP</Badge>}
                              {u.referralEnabled && (
                                <Badge tone="warn">
                                  <Share2 className="h-3 w-3" />
                                  {u.referralCode} ({u.referredCount || 0})
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-semibold text-fg tabular-nums">{u.attemptCount}</td>
                          <td className="px-4 py-3 font-bold text-sky-300 tabular-nums">{u.bestSkd ?? '—'}</td>
                          <td className="px-4 py-3 font-bold text-emerald-300 tabular-nums">
                            {u.bestSkb100 != null ? `${u.bestSkb100}/100` : '—'}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setRefModalUser(u)
                                  setRefEnabledForm(Boolean(u.referralEnabled))
                                  setRefCodeForm(u.referralCode || '')
                                  setRefCustomPctForm(
                                    u.referralPct !== null && u.referralPct !== undefined ? String(u.referralPct) : ''
                                  )
                                }}
                                title="Aktifkan / atur referral user"
                                className={clsx(
                                  'btn-ghost min-h-[34px] px-2.5 py-1 text-xs',
                                  u.referralEnabled
                                    ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200'
                                    : 'border-line-strong text-muted hover:text-fg'
                                )}
                              >
                                <Share2 className="h-3.5 w-3.5" />
                                <span className="hidden xl:inline">{u.referralEnabled ? 'Ref Aktif' : 'Referral'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setGrantModalUser(u)
                                  setGrantTickets(3)
                                }}
                                title="Tambah saldo tiket"
                                className="btn-ghost min-h-[34px] border-sky-400/35 bg-sky-500/12 px-2.5 py-1 text-xs text-sky-200 hover:bg-sky-500/20"
                              >
                                <Ticket className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">+ Tiket</span>
                              </button>
                              {u.isBlocked ? (
                                <button
                                  type="button"
                                  onClick={() => handleUnblockUser(u)}
                                  className="btn-ghost min-h-[34px] border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-500/20"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Unblokir
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBlockModalUser(u)
                                    setBlockDeviceChecked(true)
                                    setBlockReason('Pelanggaran aturan simulasi')
                                  }}
                                  className="btn-ghost min-h-[34px] border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200 hover:bg-amber-500/20"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  Blokir
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setDeleteUserTarget(u)}
                                title="Hapus akun"
                                className="btn-quiet min-h-[34px] border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Daftar Blokir Perangkat & Jaringan */}
            <section className="card space-y-3 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-rose-400" />
                  <h2 className="text-base font-bold text-fg">
                    Perangkat &amp; Jaringan Diblokir ({blockedDevices.length})
                  </h2>
                </div>
              </div>
              <p className="text-xs text-muted">
                Perangkat di bawah ini diblokir berlapis (Device ID + Hardware Fingerprint lintas browser + Hash IP Cloudflare) sehingga tidak bisa membuat akun baru.
              </p>

              {blockedDevices.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line-strong py-6 text-center text-xs text-faint">
                  Belum ada perangkat yang diblokir.
                </div>
              ) : (
                <div className="space-y-2">
                  {blockedDevices.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-rose-400/25 bg-rose-500/10 p-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-fg">{b.profileName}</span>
                          {b.hasFingerprint && <Badge tone="bad">Hardware FP</Badge>}
                          {b.hasIpHash && <Badge tone="warn">IP Hash</Badge>}
                          {b.hasDeviceId && <Badge tone="neutral">Device Token</Badge>}
                        </div>
                        <p className="text-xs text-muted">
                          Alasan: {b.reason} · {formatDateShort(b.createdAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUnblockDeviceRow(b.id)}
                        className="btn-ghost min-h-[36px] shrink-0 px-3 py-1.5 text-xs text-emerald-300"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Cabut Blokir
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================= TAB REFERRAL & BAGI HASIL FLEKSIBEL ================= */}
        {tab === 'referrals' && (() => {
          const globalPartnerPct = refData.settings?.partnerPct ?? 40
          const globalPlatformPct = refData.settings?.platformPct ?? 60
          const previewPartner = Math.min(95, Math.max(1, Number(refPartnerPctInput || 0)))
          const previewPlatform = Math.round((100 - previewPartner) * 10) / 10
          const qRef = refSearch.trim().toLowerCase()
          const filteredPartners = (refData.partners || []).filter((p) => {
            if (!qRef) return true
            return (
              String(p.name || '').toLowerCase().includes(qRef) ||
              String(p.email || '').toLowerCase().includes(qRef) ||
              String(p.referralCode || '').toLowerCase().includes(qRef)
            )
          })

          return (
            <div className="space-y-6">
              {/* 4 Kartu Ringkasan */}
              <section className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
                <StatCard
                  label="Mitra Referral Aktif"
                  value={refData.summary?.totalPartners || 0}
                  sub={`${refData.summary?.totalReferred || 0} pendaftar · ${refData.summary?.totalVipReferred || 0} VIP`}
                  icon={Share2}
                  tone="accent"
                />
                <StatCard
                  label="Total Omzet Referral"
                  value={`Rp ${Number(refData.summary?.totalRevenue || 0).toLocaleString('id-ID')}`}
                  sub="Pembelian tiket via link mitra"
                  icon={CreditCard}
                  tone="neutral"
                />
                <StatCard
                  label="Withdraw DANA (Proses)"
                  value={refData.summary?.pendingWithdrawalsCount || 0}
                  sub={`Pending: Rp ${Number(refData.summary?.pendingWithdrawalsAmount || 0).toLocaleString('id-ID')}`}
                  icon={Wallet}
                  tone={Number(refData.summary?.pendingWithdrawalsCount || 0) > 0 ? 'warn' : 'ok'}
                />
                <StatCard
                  label="Total Bagian Mitra / Admin"
                  value={`Rp ${Number(refData.summary?.totalPartner ?? refData.summary?.totalPartner40 ?? 0).toLocaleString('id-ID')}`}
                  sub={`Admin: Rp ${Number(refData.summary?.totalPlatform ?? refData.summary?.totalPlatform60 ?? 0).toLocaleString('id-ID')} (${globalPartnerPct}/${globalPlatformPct})`}
                  icon={CheckCircle2}
                  tone="ok"
                />
              </section>

              {/* Permintaan Withdraw Khusus DANA */}
              <section className="card space-y-4 border-sky-400/30 p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-fg">
                        Permintaan Withdraw Mitra (Khusus DANA)
                      </h2>
                      {Number(refData.summary?.pendingWithdrawalsCount || 0) > 0 && (
                        <Badge tone="warn">
                          {refData.summary.pendingWithdrawalsCount} Menunggu Transfer
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      Transfer ke nomor DANA mitra lalu klik <strong className="text-emerald-300">Sukses</strong> agar saldo di akun mitra otomatis berkurang, atau <strong className="text-rose-300">Tolak</strong> untuk mengembalikan saldo.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="cyan">
                      Total Sukses: Rp {Number(refData.summary?.totalWithdrawnSuccess || 0).toLocaleString('id-ID')}
                    </Badge>
                    <button
                      type="button"
                      onClick={loadReferrals}
                      className="btn-ghost min-h-[32px] px-2.5 py-1 text-xs"
                    >
                      <RefreshCw className={clsx('h-3.5 w-3.5 text-sky-400', loadingRef && 'animate-spin')} />
                      Refresh
                    </button>
                  </div>
                </div>

                {(refData.withdrawals || []).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-muted">
                    Belum ada permintaan withdraw DANA dari mitra referral.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="border-b border-line bg-elevated text-faint">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Mitra</th>
                          <th className="px-4 py-3 font-semibold">Nomor DANA &amp; Atas Nama</th>
                          <th className="px-4 py-3 font-semibold">Nominal</th>
                          <th className="px-4 py-3 font-semibold">Status &amp; Email</th>
                          <th className="px-4 py-3 text-right font-semibold">Ubah Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {(refData.withdrawals || []).map((w) => (
                          <tr key={w.id} className="hover:bg-elevated/50">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-fg">{w.profileName}</div>
                              <div className="text-[11px] text-muted">{w.profileEmail || w.profileKey}</div>
                              <div className="text-[10px] text-faint">{formatDateShort(w.createdAt)}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-sm font-bold text-sky-300">{w.danaNumber}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyDanaNumber(w.danaNumber)}
                                  className="cursor-pointer rounded-md border border-line-strong bg-canvas/70 p-1 text-faint hover:text-sky-300"
                                  title="Salin nomor DANA"
                                >
                                  <Copy className="h-3 w-3" />
                                </button>
                              </div>
                              <div className="text-xs text-fg">{w.danaName}</div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap font-extrabold text-emerald-300 tabular-nums">
                              Rp {Number(w.amount).toLocaleString('id-ID')}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {w.status === 'sukses' ? (
                                  <Badge tone="ok">Sukses</Badge>
                                ) : w.status === 'ditolak' ? (
                                  <Badge tone="bad">Ditolak</Badge>
                                ) : (
                                  <Badge tone="warn">Proses</Badge>
                                )}
                                <Badge tone={w.emailSent ? 'cyan' : 'neutral'} className="text-[10px]">
                                  {w.emailSent ? 'Email Terkirim' : 'Email Belum Aktif'}
                                </Badge>
                              </div>
                              {w.adminNote && (
                                <div className="mt-1 text-[11px] text-muted">Catatan: {w.adminNote}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex flex-wrap justify-end gap-1.5">
                                {w.status !== 'sukses' && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickWithdrawStatus(w, 'sukses')}
                                    className="btn-emerald min-h-[32px] px-2.5 py-1 text-xs whitespace-nowrap"
                                    title="ACC — Tandai sudah ditransfer via DANA & otomatis kurangi saldo mitra"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    ACC / Sukses
                                  </button>
                                )}
                                {w.status !== 'ditolak' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setWdModalTarget(w)
                                      setWdStatusForm('ditolak')
                                      setWdNoteForm(w.adminNote || '')
                                    }}
                                    className="btn-quiet min-h-[32px] border border-rose-400/30 bg-rose-500/12 px-2.5 py-1 text-xs text-rose-200 hover:bg-rose-500/20"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Tolak
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setWdModalTarget(w)
                                    setWdStatusForm(w.status)
                                    setWdNoteForm(w.adminNote || '')
                                  }}
                                  className="btn-ghost min-h-[32px] px-2.5 py-1 text-xs"
                                  title="Edit status & catatan"
                                >
                                  <Edit3 className="h-3.5 w-3.5 text-sky-400" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWithdraw(w)}
                                  className="btn-quiet min-h-[32px] border border-line-strong px-2 py-1 text-xs text-faint hover:text-rose-300"
                                  title="Hapus data withdraw"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Pengaturan Skema Bagi Hasil Global (Fleksibel) */}
              <section className="card p-5 sm:p-6">
                <form onSubmit={handleSaveRefSettings} className="space-y-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex items-center gap-2">
                        <Percent className="h-4 w-4 text-sky-400" />
                        <h2 className="text-base font-bold text-fg">
                          Pengaturan Skema Bagi Hasil Global (Fleksibel)
                        </h2>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        Atur persentase default Mitra &amp; Pengelola di sini. Setiap mitra juga dapat diberi persentase khusus berbeda saat tambah/edit mitra.
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={savingRefSettings}
                      className="btn-primary min-h-[38px] shrink-0 px-4 py-2 text-xs"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingRefSettings ? 'Menyimpan...' : 'Simpan Skema Global'}
                    </button>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-12">
                    <div className="space-y-3 rounded-xl border border-line-strong/80 bg-elevated/60 p-4 lg:col-span-7">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <label htmlFor="ref-global-pct" className="font-semibold text-fg">
                          Persentase Default Mitra (%)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id="ref-global-pct"
                            type="number"
                            min={1}
                            max={95}
                            step={1}
                            value={refPartnerPctInput}
                            onChange={(e) => setRefPartnerPctInput(Number(e.target.value))}
                            className="input min-h-[36px] w-20 py-1 text-center text-sm font-extrabold tabular-nums"
                          />
                          <span className="text-xs font-bold text-emerald-300">
                            Mitra {previewPartner}% : Pengelola {previewPlatform}%
                          </span>
                        </div>
                      </div>

                      <input
                        type="range"
                        min={5}
                        max={85}
                        step={5}
                        value={previewPartner}
                        onChange={(e) => setRefPartnerPctInput(Number(e.target.value))}
                        className="w-full cursor-pointer accent-sky-400"
                      />

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-faint">Preset cepat:</span>
                        {[20, 25, 30, 40, 50, 60].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setRefPartnerPctInput(val)}
                            className={clsx(
                              'cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition',
                              previewPartner === val
                                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                                : 'border-line-strong bg-canvas/60 text-muted hover:text-fg'
                            )}
                          >
                            {val}/{100 - val}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col justify-center space-y-2 rounded-xl border border-emerald-400/25 bg-emerald-500/8 p-4 text-xs lg:col-span-5">
                      <div className="font-bold text-emerald-300">Simulasi Hitungan Otomatis</div>
                      {[2000, 5000, 10000].map((amt) => {
                        const mAmt = Math.round((amt * previewPartner) / 100)
                        const aAmt = amt - mAmt
                        return (
                          <div key={amt} className="flex items-center justify-between gap-2 tabular-nums">
                            <span className="text-muted">Paket Rp {amt.toLocaleString('id-ID')}</span>
                            <span>
                              <strong className="text-emerald-300">Rp {mAmt.toLocaleString('id-ID')}</strong>
                              <span className="text-faint"> / </span>
                              <span className="text-sky-300">Rp {aAmt.toLocaleString('id-ID')}</span>
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </form>

                {/* Pengaturan Email Notifikasi Withdraw */}
                <form onSubmit={handleSaveEmailSettings} className="mt-5 space-y-4 border-t border-line pt-5">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Mail className="h-4 w-4 text-emerald-400" />
                        <h3 className="text-sm font-bold text-fg sm:text-base">
                          Notifikasi Email Pengajuan Withdraw DANA
                        </h3>
                        <Badge tone={refData.settings?.hasEmailApiKey ? 'ok' : 'warn'}>
                          {refData.settings?.hasEmailApiKey ? 'API Key Aktif' : 'API Key Belum Diisi'}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        Digunakan untuk email <strong>Reset / Lupa Password</strong> peserta, notifikasi <strong>Withdraw DANA</strong>, dan <strong>Form Dukungan</strong>. Direkomendasikan pakai{' '}
                        <strong className="text-sky-300">Brevo</strong> (gratis 300 email/hari, bisa kirim ke semua peserta cukup verifikasi 1 email Sender) atau <strong className="text-sky-300">Resend</strong>.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={testingEmail || !refData.settings?.hasEmailApiKey}
                        onClick={handleSendTestEmail}
                        className="btn-ghost min-h-[36px] px-3 py-1.5 text-xs"
                      >
                        <Send className="h-3.5 w-3.5 text-sky-400" />
                        {testingEmail ? 'Mengirim...' : 'Kirim Email Tes'}
                      </button>
                      <button
                        type="submit"
                        disabled={savingEmailCfg}
                        className="btn-emerald min-h-[36px] px-4 py-1.5 text-xs"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingEmailCfg ? 'Menyimpan...' : 'Simpan Email'}
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="label block">Email Tujuan Notifikasi</label>
                      <input
                        type="email"
                        required
                        value={refNotifyEmail}
                        onChange={(e) => setRefNotifyEmail(e.target.value)}
                        placeholder="admin@example.com"
                        className="input mt-1 min-h-[40px] py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="label block">Provider Email</label>
                      <select
                        value={refEmailProvider}
                        onChange={(e) => setRefEmailProvider(e.target.value)}
                        className="input mt-1 min-h-[40px] py-2 text-xs"
                      >
                        <option value="brevo">Brevo (Gratis 300/hari — Direkomendasikan)</option>
                        <option value="resend">Resend (Gratis 3.000/bln — butuh domain kustom)</option>
                      </select>
                    </div>
                    <div>
                      <label className="label block">
                        API Key {refData.settings?.emailApiKeyMasked ? `(${refData.settings.emailApiKeyMasked})` : ''}
                      </label>
                      <input
                        type="password"
                        value={refEmailApiKey}
                        onChange={(e) => setRefEmailApiKey(e.target.value)}
                        placeholder={
                          refData.settings?.hasEmailApiKey
                            ? 'Kosongkan jika tidak ganti'
                            : refEmailProvider === 'resend'
                              ? 're_xxxxxxxxxxxxxxxx'
                              : 'xkeysib-xxxxxxxx'
                        }
                        className="input mt-1 min-h-[40px] py-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="label block">Sender / From (Opsional)</label>
                      <input
                        type="text"
                        value={refEmailFrom}
                        onChange={(e) => setRefEmailFrom(e.target.value)}
                        placeholder="Default: onboarding@resend.dev"
                        className="input mt-1 min-h-[40px] py-2 text-xs"
                      />
                    </div>
                  </div>
                </form>
              </section>

              {/* Kelola Mitra Referral (Tambah User Terdaftar / Buat Akun Baru / Edit / Hapus) */}
              <section className="card space-y-4 p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-base font-bold text-fg">
                      Kelola Mitra Referral ({refData.partners.length})
                    </h2>
                    <p className="text-xs text-muted">
                      Tambah user terdaftar atau buat akun mitra baru, ubah kode &amp; persen bagi hasil per mitra, atau cabut/hapus mitra.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={openAddPartnerModal}
                      className="btn-emerald min-h-[36px] px-3.5 py-1.5 text-xs"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Tambah Mitra Referral
                    </button>
                    <button
                      type="button"
                      onClick={loadReferrals}
                      className="btn-ghost min-h-[36px] px-3 py-1.5 text-xs"
                    >
                      <RefreshCw className={clsx('h-3.5 w-3.5 text-sky-400', loadingRef && 'animate-spin')} />
                      Refresh
                    </button>
                  </div>
                </div>

                {refData.partners.length > 0 && (
                  <div className="relative max-w-sm">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-faint" />
                    <input
                      type="text"
                      value={refSearch}
                      onChange={(e) => setRefSearch(e.target.value)}
                      placeholder="Cari nama, email, atau kode referral..."
                      className="input min-h-[38px] py-1.5 pl-9 text-xs"
                    />
                  </div>
                )}

                {filteredPartners.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-line-strong py-10 text-center text-xs text-muted">
                    {refData.partners.length === 0 ? (
                      <>
                        Belum ada mitra referral. Klik tombol <strong className="text-emerald-300">Tambah Mitra Referral</strong> di atas untuk memilih akun terdaftar atau membuat akun mitra baru.
                      </>
                    ) : (
                      'Tidak ada mitra yang cocok dengan pencarian Anda.'
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="border-b border-line bg-elevated text-faint">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Mitra</th>
                          <th className="px-4 py-3 font-semibold">Kode &amp; Status</th>
                          <th className="px-4 py-3 font-semibold">Bagi Hasil</th>
                          <th className="px-4 py-3 font-semibold">Pendaftar / VIP</th>
                          <th className="px-4 py-3 font-semibold">Saldo Akun / Ditarik</th>
                          <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {filteredPartners.map((p) => (
                          <tr key={p.key} className="hover:bg-elevated/50">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-fg">{p.name}</div>
                              <div className="text-[11px] text-muted">{p.email || p.key}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-sky-300">{p.referralCode || '-'}</span>
                                <Badge tone={p.referralEnabled ? 'ok' : 'neutral'}>
                                  {p.referralEnabled ? 'Aktif' : 'Nonaktif'}
                                </Badge>
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-1.5 tabular-nums">
                                <span className="font-bold text-emerald-300">{p.effectivePct}%</span>
                                <span className="text-faint">/</span>
                                <span className="text-sky-300">{p.platformPct}%</span>
                                {p.customPct !== null && p.customPct !== undefined ? (
                                  <Badge tone="cyan" className="px-1.5 py-0 text-[10px]">Khusus</Badge>
                                ) : (
                                  <span className="text-[10px] text-faint">(Default)</span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                              <span className="font-bold text-fg">{p.referredCount}</span> daftar ·{' '}
                              <span className="font-bold text-emerald-300">{p.vipCount} VIP</span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                              <div className="font-bold text-emerald-300">
                                Saldo: Rp {Number(p.currentBalance ?? p.totalPartner ?? 0).toLocaleString('id-ID')}
                              </div>
                              <div className="text-[11px] text-sky-300">
                                Ditarik: Rp {Number(p.withdrawnSuccess || 0).toLocaleString('id-ID')}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex justify-end gap-1.5">
                                {p.referralCode && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopyPartnerLink(p.referralCode)}
                                    className="btn-ghost min-h-[32px] px-2.5 py-1 text-xs"
                                    title="Salin link referral mitra"
                                  >
                                    {copiedRefCode === p.referralCode ? (
                                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5 text-sky-400" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditPartnerModal(p)}
                                  className="btn-ghost min-h-[32px] px-2.5 py-1 text-xs"
                                  title="Edit mitra & persentase"
                                >
                                  <Edit3 className="h-3.5 w-3.5 text-sky-400" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeletePartnerTarget(p)
                                    setDeletePartnerMode('revoke')
                                  }}
                                  className="btn-quiet min-h-[32px] border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-500/20"
                                  title="Cabut akses / hapus mitra"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Riwayat Komisi Masuk (Sumber Saldo Mitra) */}
              <section className="card space-y-4 p-5 sm:p-6">
                <div>
                  <h2 className="text-base font-bold text-fg">
                    Riwayat Komisi Masuk — Sumber Saldo Mitra ({refData.commissions.length})
                  </h2>
                  <p className="text-xs text-muted">
                    Daftar komisi yang masuk ke saldo mitra dari pembelian tiket pendaftar VIP. Untuk menyetujui atau menolak pencairan dana, gunakan tabel <strong>Permintaan Withdraw Mitra (Khusus DANA)</strong> di bagian paling atas.
                  </p>
                </div>

                {refData.commissions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-muted">
                    Belum ada transaksi pembelian tiket yang berasal dari link referral.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="border-b border-line bg-elevated text-faint">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Mitra</th>
                          <th className="px-4 py-3 font-semibold">Pendaftar VIP &amp; Paket</th>
                          <th className="px-4 py-3 font-semibold">Total</th>
                          <th className="px-4 py-3 font-semibold">Bagian Mitra</th>
                          <th className="px-4 py-3 font-semibold">Bagian Admin</th>
                          <th className="px-4 py-3 font-semibold">Waktu</th>
                          <th className="px-4 py-3 text-right font-semibold">Hapus</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {refData.commissions.map((c) => (
                          <tr key={c.id} className="hover:bg-elevated/50">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-fg">{c.referrerName}</div>
                              <div className="font-mono text-[10px] text-sky-300">{c.referrerCode}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-fg">{c.referredName}</div>
                              <div className="text-[11px] text-muted">{c.packageName}</div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-muted tabular-nums">
                              Rp {Number(c.orderAmount).toLocaleString('id-ID')}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                              <div className="font-bold text-emerald-300">
                                Rp {Number(c.commissionAmount).toLocaleString('id-ID')}
                              </div>
                              <div className="text-[10px] text-faint">{c.commissionPct}%</div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                              <div className="font-semibold text-sky-300">
                                Rp {Number(c.platformAmount).toLocaleString('id-ID')}
                              </div>
                              <div className="text-[10px] text-faint">
                                {c.platformPct ?? Math.round((100 - Number(c.commissionPct || 40)) * 10) / 10}%
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-xs text-muted">
                              {formatDateShort(c.createdAt)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteCommission(c)}
                                className="btn-quiet min-h-[32px] border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-300"
                                title="Hapus catatan komisi"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )
        })()}

        {/* ================= TAB PEMBAYARAN MIDTRANS & TIKET ================= */}
        {tab === 'payment' && (
          <div className="space-y-6">
            <form onSubmit={handleSavePayment} className="grid gap-5 lg:grid-cols-12">
              <div className="card space-y-5 p-5 sm:p-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                  <div>
                    <h2 className="text-base font-bold text-fg">Konfigurasi Pembayaran &amp; Paywall Tiket</h2>
                    <p className="text-xs text-muted">
                      Pilih QRIS Mandiri Otomatis (langsung aktif via MacroDroid) atau Midtrans. Saldo tiket ketat terverifikasi di D1.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line-strong bg-elevated px-3 py-2 text-xs font-semibold text-fg">
                    <input
                      type="checkbox"
                      checked={Boolean(paymentCfg.enabled)}
                      onChange={(e) => setPaymentCfg((p) => ({ ...p, enabled: e.target.checked }))}
                      className="h-4 w-4 accent-emerald-400"
                    />
                    <span>{paymentCfg.enabled ? 'Mode Berbayar Aktif' : 'Nonaktif (Gratis Semua)'}</span>
                  </label>
                </div>

                <div>
                  <label className="label block">Metode / Provider Pembayaran</label>
                  <select
                    value={paymentCfg.mode}
                    onChange={(e) => setPaymentCfg((p) => ({ ...p, mode: e.target.value }))}
                    className="input mt-1.5 min-h-[42px] py-2 text-xs"
                  >
                    <option value="qris_dynamic">QRIS Mandiri Otomatis (Kode Unik + MacroDroid)</option>
                    <option value="midtrans_sandbox">Midtrans Sandbox (Mode Testing)</option>
                    <option value="midtrans_live">Midtrans Production (Mode Live)</option>
                  </select>
                </div>

                {/* Konfigurasi QRIS Mandiri Dinamis + MacroDroid atau Midtrans */}
                {paymentCfg.mode === 'qris_dynamic' ? (
                  <AdminQrisConfigCard
                    paymentCfg={paymentCfg}
                    setPaymentCfg={setPaymentCfg}
                    onRegenerateToken={handleRegenerateQrisToken}
                    savingPayment={savingPayment}
                    onToast={showToast}
                  />
                ) : (
                <div className="space-y-3.5 rounded-2xl border border-sky-400/30 bg-sky-500/8 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-sky-200">
                      <KeyRound className="h-4 w-4 text-sky-400" />
                      <span>Kredensial API Midtrans</span>
                    </div>
                    <Badge tone={paymentCfg.hasMidtransServerKey ? 'ok' : 'warn'}>
                      {paymentCfg.hasMidtransServerKey
                        ? `Server Key Aktif (${paymentCfg.midtransServerKeyMasked})`
                        : 'Server Key Belum Dipasang'}
                    </Badge>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label block">Merchant ID (Opsional)</label>
                      <input
                        type="text"
                        value={paymentCfg.midtransMerchantId || ''}
                        onChange={(e) => setPaymentCfg((p) => ({ ...p, midtransMerchantId: e.target.value }))}
                        placeholder="G123456789"
                        className="input mt-1 min-h-[38px] py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="label block">Client Key Midtrans</label>
                      <input
                        type="text"
                        value={paymentCfg.midtransClientKey || ''}
                        onChange={(e) => setPaymentCfg((p) => ({ ...p, midtransClientKey: e.target.value }))}
                        placeholder="SB-Mid-client-... atau Mid-client-..."
                        className="input mt-1 min-h-[38px] py-1.5 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label className="label block">Server Key Midtrans (Tempel di sini)</label>
                      {paymentCfg.hasMidtransServerKey && paymentCfg.serverKeySource === 'admin_ui' && (
                        <button
                          type="button"
                          onClick={handleClearServerKey}
                          className="cursor-pointer text-[11px] text-rose-300 underline hover:text-rose-200"
                        >
                          Hapus Server Key
                        </button>
                      )}
                    </div>
                    <input
                      type="password"
                      value={serverKeyInput}
                      onChange={(e) => setServerKeyInput(e.target.value)}
                      placeholder={
                        paymentCfg.hasMidtransServerKey
                          ? 'Biarkan kosong jika tidak ingin mengganti Server Key tersimpan'
                          : 'Tempel SB-Mid-server-... atau Mid-server-...'
                      }
                      className="input mt-1 min-h-[40px] py-1.5 font-mono text-xs"
                    />
                    <p className="mt-1 text-[11px] text-muted">
                      Server Key disimpan khusus di database server untuk API Midtrans Snap &amp; verifikasi webhook SHA-512 (tidak pernah dikirim ke browser peserta).
                    </p>
                  </div>

                  <div>
                    <label className="label block">Payment Notification URL (Tempel di Dashboard Midtrans)</label>
                    <div className="mt-1 flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={`${window.location.origin}/api/payments/webhook`}
                        className="input min-h-[38px] flex-1 py-1.5 font-mono text-xs text-emerald-300"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(`${window.location.origin}/api/payments/webhook`)
                            setCopiedWebhook(true)
                            setTimeout(() => setCopiedWebhook(false), 1800)
                          } catch {
                            // ignore
                          }
                        }}
                        className="btn-ghost min-h-[38px] px-3 py-1 text-xs"
                      >
                        {copiedWebhook ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedWebhook ? 'Tersalin' : 'Salin'}
                      </button>
                    </div>
                  </div>
                </div>
                )}

                <div>
                  <label className="label block">Nomor WhatsApp Bantuan Pembayaran (Opsional)</label>
                  <input
                    type="text"
                    value={paymentCfg.whatsappConfirm || ''}
                    onChange={(e) => setPaymentCfg((p) => ({ ...p, whatsappConfirm: e.target.value }))}
                    placeholder="Contoh: 081234567890"
                    className="input mt-1.5 min-h-[40px] py-2 text-xs"
                  />
                </div>

                <div className="flex justify-end border-t border-line pt-4">
                  <button type="submit" disabled={savingPayment} className="btn-primary px-6">
                    {savingPayment ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Menyimpan...
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        Simpan Konfigurasi Pembayaran
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Daftar Paket Tiket (Hanya Tiket, Tanpa Paket Harian!) */}
              <div className="card flex flex-col justify-between space-y-4 p-5 sm:p-6 lg:col-span-5">
                <div className="space-y-3">
                  <div>
                    <h3 className="text-base font-bold text-fg">Paket Harga Tiket</h3>
                    <p className="mt-1 text-xs text-muted">
                      Sistem murni berbasis tiket (tanpa paket harian). Default: 2k = 1 tiket, 5k = 3 tiket, 10k = 9 tiket.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {(paymentCfg.packages || []).map((pkg, idx) => (
                      <div key={pkg.id || idx} className="space-y-2 rounded-xl border border-line-strong/80 bg-elevated/60 p-3">
                        <div className="grid grid-cols-12 gap-2">
                          <input
                            type="text"
                            placeholder="Nama Paket"
                            value={pkg.name}
                            onChange={(e) => {
                              const next = [...paymentCfg.packages]
                              next[idx] = { ...next[idx], name: e.target.value }
                              setPaymentCfg((p) => ({ ...p, packages: next }))
                            }}
                            className="input col-span-8 min-h-[36px] py-1 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Badge"
                            value={pkg.badge || ''}
                            onChange={(e) => {
                              const next = [...paymentCfg.packages]
                              next[idx] = { ...next[idx], badge: e.target.value }
                              setPaymentCfg((p) => ({ ...p, packages: next }))
                            }}
                            className="input col-span-4 min-h-[36px] py-1 text-xs"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-[10px] text-faint">Harga (Rp)</span>
                            <input
                              type="number"
                              min={1000}
                              value={pkg.price}
                              onChange={(e) => {
                                const next = [...paymentCfg.packages]
                                next[idx] = { ...next[idx], price: Number(e.target.value) }
                                setPaymentCfg((p) => ({ ...p, packages: next }))
                              }}
                              className="input mt-0.5 min-h-[36px] py-1 text-xs"
                            />
                          </div>
                          <div>
                            <span className="text-[10px] text-faint">Jumlah Tiket</span>
                            <input
                              type="number"
                              min={1}
                              value={pkg.tickets}
                              onChange={(e) => {
                                const next = [...paymentCfg.packages]
                                next[idx] = { ...next[idx], tickets: Number(e.target.value) }
                                setPaymentCfg((p) => ({ ...p, packages: next }))
                              }}
                              className="input mt-0.5 min-h-[36px] py-1 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-line bg-canvas/55 p-3.5 text-xs text-muted">
                  <div className="font-bold text-fg">Tarif Pemakaian Tiket (Terkunci di Server)</div>
                  <ul className="mt-1.5 space-y-1 text-[11px]">
                    <li>• Latihan Terpisah TWK / TIU / TKP: <strong className="text-sky-300">1 Tiket</strong></li>
                    <li>• SKD Penuh (110 Soal): <strong className="text-emerald-300">3 Tiket</strong></li>
                    <li>• SKB Formasi (100 Soal): <strong className="text-emerald-300">3 Tiket</strong></li>
                  </ul>
                </div>
              </div>
            </form>

            {/* Daftar Transaksi Pembayaran */}
            <section className="card space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-fg">Daftar Transaksi Pembayaran ({orders.length})</h2>
                  <p className="text-xs text-muted">
                    Total omzet lunas:{' '}
                    <strong className="text-emerald-300">
                      Rp {Number(overview?.revenue || 0).toLocaleString('id-ID')}
                    </strong>{' '}
                    ({overview?.paidOrders || 0} lunas · {overview?.pendingOrders || 0} menunggu)
                  </p>
                </div>
                <button type="button" onClick={loadPaymentAndOrders} className="btn-ghost min-h-[34px] px-3 py-1 text-xs">
                  <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
                  Refresh
                </button>
              </div>

              {orders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-muted">
                  Belum ada transaksi masuk.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-line">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-line bg-elevated text-faint">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Order ID</th>
                        <th className="px-4 py-3 font-semibold">Peserta</th>
                        <th className="px-4 py-3 font-semibold">Paket</th>
                        <th className="px-4 py-3 font-semibold">Nominal</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {orders.map((o) => (
                        <tr key={o.id} className="hover:bg-elevated/50">
                          <td className="px-4 py-3 font-mono text-xs text-muted">{o.id}</td>
                          <td className="px-4 py-3 font-semibold text-fg">{o.profileName}</td>
                          <td className="px-4 py-3 text-muted">
                            {o.packageName} (+{o.ticketsGrant} tiket)
                          </td>
                          <td className="px-4 py-3 font-bold text-fg tabular-nums">
                            Rp {Number(o.totalPay).toLocaleString('id-ID')}
                            {Number(o.uniqueCode) > 0 && (
                              <span className="ml-1.5 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                                +{o.uniqueCode}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={o.status === 'paid' ? 'ok' : o.status === 'pending' ? 'warn' : 'bad'}>
                              {o.status === 'paid' ? 'Lunas' : o.status === 'pending' ? 'Pending' : 'Batal'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {o.status === 'pending' ? (
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOrderAction(o.id, 'approve')}
                                  className="btn-emerald min-h-[32px] px-3 py-1 text-xs"
                                >
                                  Setujui &amp; Aktifkan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOrderAction(o.id, 'cancel')}
                                  className="btn-quiet min-h-[32px] border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-300"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : o.status === 'cancelled' ? (
                              <div className="flex items-center justify-end gap-2">
                                <span className="text-xs text-faint">{formatDateShort(o.createdAt)}</span>
                                <button
                                  type="button"
                                  onClick={() => handleOrderAction(o.id, 'recover')}
                                  className="btn-ghost min-h-[30px] border-amber-400/35 bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                                >
                                  Pulihkan &amp; Lunas
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-faint">{formatDateShort(o.paidAt || o.createdAt)}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================= TAB 3: RIWAYAT NILAI ================= */}
        {tab === 'attempts' && (
          <section className="card space-y-4 p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
              <div>
                <h2 className="text-base font-bold text-fg">Riwayat Nilai Semua Peserta ({attempts.length})</h2>
                <p className="text-xs text-muted">Ringkasan nilai dan status kelulusan seluruh peserta.</p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  loadAttempts()
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  value={attSearch}
                  onChange={(e) => setAttSearch(e.target.value)}
                  placeholder="Cari nama..."
                  className="input min-h-[38px] w-44 py-1.5 text-xs"
                />
                <select
                  value={attType}
                  onChange={(e) => setAttType(e.target.value)}
                  className="input min-h-[38px] w-auto py-1.5 text-xs"
                >
                  <option value="ALL">Semua Jenis</option>
                  <option value="SKD">SKD Full</option>
                  <option value="LATIHAN_SKD">Latihan Cepat 5 Soal</option>
                  <option value="SKB">SKB Formasi</option>
                  <option value="TWK">TWK Satuan</option>
                  <option value="TIU">TIU Satuan</option>
                  <option value="TKP">TKP Satuan</option>
                </select>
                <select
                  value={attStatus}
                  onChange={(e) => setAttStatus(e.target.value)}
                  className="input min-h-[38px] w-auto py-1.5 text-xs"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="PASS">Lulus PG / Baik</option>
                  <option value="FAIL">Belum Memenuhi</option>
                </select>
                <button type="submit" className="btn-primary min-h-[38px] px-3.5 py-1.5 text-xs">
                  Terapkan
                </button>
              </form>
            </div>

            {attempts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line-strong py-10 text-center text-xs text-muted">
                Belum ada riwayat nilai.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-line bg-elevated text-faint">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Peserta</th>
                      <th className="px-4 py-3 font-semibold">Jenis</th>
                      <th className="px-4 py-3 font-semibold">Rincian Nilai</th>
                      <th className="px-4 py-3 font-semibold">Total</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="hidden px-4 py-3 font-semibold md:table-cell">Waktu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {attempts.map((a) => (
                      <tr key={a.id} className="hover:bg-elevated/50">
                        <td className="px-4 py-3 font-semibold text-fg">{a.displayName}</td>
                        <td className="px-4 py-3">
                          <Badge tone={a.type === 'SKD' ? 'cyan' : 'ok'}>
                            {a.type}
                            {a.formasiNama ? ` · ${a.formasiNama}` : ''}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted tabular-nums">
                          {a.type === 'SKD' || a.type === 'LATIHAN_SKD'
                            ? `TWK ${a.scores.TWK ?? 0} · TIU ${a.scores.TIU ?? 0} · TKP ${a.scores.TKP ?? 0}`
                            : ['TWK', 'TIU', 'TKP'].includes(a.type)
                              ? `${a.type}: ${a.scores[a.type] ?? a.total} (Skala ${a.skala100})`
                              : `Skala 100: ${a.skala100}`}
                        </td>
                        <td className="px-4 py-3 font-bold text-fg tabular-nums">
                          {a.total} <span className="font-normal text-faint">/ {a.maxSkor}</span>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={a.passed ? 'ok' : 'bad'}>
                            {['SKD', 'TWK', 'TIU', 'TKP'].includes(a.type)
                              ? a.passed
                                ? 'Lulus PG'
                                : 'Belum PG'
                              : a.passed
                                ? 'Baik'
                                : 'Kurang'}
                          </Badge>
                        </td>
                        <td className="hidden px-4 py-3 text-xs text-muted md:table-cell">
                          {formatDateShort(a.finishedAt)} · {formatDurationHuman(a.durationSec)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ================= TAB 4: FORMASI, SOAL & IMPORT MASSAL (D1) ================= */}
        {tab === 'bank' && (
          <div className="space-y-5">
            {/* Kelola Formasi SKB */}
            <section className="card space-y-4 p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-bold text-fg">Kelola Formasi SKB ({overview?.formasi?.length || 0})</h2>
                  <p className="text-xs text-muted">
                    Tambah, edit, atau hapus formasi SKB secara fleksibel — langsung tampil di Dashboard peserta.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setImportJsonText('')
                      setImportPreview(null)
                      setImportError('')
                      setImportModalOpen(true)
                    }}
                    className="btn-emerald min-h-[38px] px-3.5 py-1.5 text-xs"
                  >
                    <FileJson className="h-4 w-4" />
                    Import Formasi &amp; Soal (JSON)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormasiForm(EMPTY_FORMASI_FORM)
                      setFormasiModalOpen(true)
                    }}
                    className="btn-ghost min-h-[38px] px-3 py-1.5 text-xs"
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-emerald-400" />
                    Tambah Formasi
                  </button>
                </div>
              </div>

              {(() => {
                const allF = overview?.formasi || []
                const rumpuns = [...new Set(allF.map((x) => x.rumpun).filter(Boolean))]
                const qf = formasiSearch.trim().toLowerCase()
                const filteredF = allF.filter((f) => {
                  if (formasiRumpun !== 'ALL' && f.rumpun !== formasiRumpun) return false
                  if (!qf) return true
                  return (
                    String(f.nama || '').toLowerCase().includes(qf) ||
                    String(f.id || '').toLowerCase().includes(qf) ||
                    String(f.rumpun || '').toLowerCase().includes(qf)
                  )
                })
                const F_PAGE_SIZE = 12
                const fTotalPages = Math.max(1, Math.ceil(filteredF.length / F_PAGE_SIZE))
                const fSafePage = Math.min(formasiPage, fTotalPages)
                const pageF = filteredF.slice((fSafePage - 1) * F_PAGE_SIZE, fSafePage * F_PAGE_SIZE)

                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={formasiSearch}
                        onChange={(e) => {
                          setFormasiSearch(e.target.value)
                          setFormasiPage(1)
                        }}
                        placeholder={`Cari dari ${allF.length} formasi...`}
                        className="input min-h-[38px] max-w-xs py-1.5 text-xs"
                      />
                      <select
                        value={formasiRumpun}
                        onChange={(e) => {
                          setFormasiRumpun(e.target.value)
                          setFormasiPage(1)
                        }}
                        className="input min-h-[38px] w-auto max-w-xs py-1.5 text-xs"
                      >
                        <option value="ALL">Semua Rumpun ({allF.length})</option>
                        {rumpuns.map((r) => (
                          <option key={r} value={r}>
                            {r} ({allF.filter((x) => x.rumpun === r).length})
                          </option>
                        ))}
                      </select>
                      <span className="text-xs text-muted tabular-nums">
                        {filteredF.length} formasi cocok
                      </span>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      {pageF.map((f) => (
                        <div
                          key={f.id}
                          className="flex items-start justify-between gap-3 rounded-xl border border-line-strong/70 bg-elevated/70 p-4"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-fg">{f.nama}</span>
                              <span className="font-mono text-[11px] text-faint">({f.id})</span>
                            </div>
                            <p className="text-xs text-emerald-300">
                              {f.rumpun ? `${f.rumpun} · ` : ''}{f.jenjang} · {f.totalSoal} soal · {f.durasiMenit} menit
                            </p>
                            {f.deskripsi && <p className="line-clamp-2 text-xs text-muted">{f.deskripsi}</p>}
                          </div>
                          <div className="flex shrink-0 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setFormasiForm({
                                  editId: f.id,
                                  nama: f.nama,
                                  jenjang: f.jenjang,
                                  rumpunId: f.rumpunId || 'rumpun-administrasi',
                                  deskripsi: f.deskripsi,
                                  durasiMenit: f.durasiMenit,
                                  totalSoal: f.totalSoal,
                                  kuotaText: JSON.stringify(f.kuota || {}, null, 2),
                                })
                                setFormasiModalOpen(true)
                              }}
                              className="btn-ghost min-h-[34px] px-2.5 py-1 text-xs"
                              title="Edit Formasi"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-sky-400" />
                            </button>
                            {f.id !== 'pranata-komputer' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteFormasi(f)}
                                className="btn-quiet min-h-[34px] border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-300"
                                title="Hapus Formasi"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {fTotalPages > 1 && (
                      <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
                        <span>
                          Halaman {fSafePage} dari {fTotalPages}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={fSafePage <= 1}
                            onClick={() => setFormasiPage((p) => Math.max(1, p - 1))}
                            className="btn-ghost min-h-[32px] px-3 py-1 text-xs"
                          >
                            Sebelumnya
                          </button>
                          <button
                            type="button"
                            disabled={fSafePage >= fTotalPages}
                            onClick={() => setFormasiPage((p) => Math.min(fTotalPages, p + 1))}
                            className="btn-ghost min-h-[32px] px-3 py-1 text-xs"
                          >
                            Berikutnya
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()}
            </section>

            {/* Kelola Bank Soal */}
            <section className="card space-y-4 p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-bold text-fg">Daftar Soal di Database D1 ({qTotal} soal)</h2>
                  <p className="text-xs text-muted">Tambah, ubah (termasuk unggah gambar soal &amp; opsi), atau hapus soal.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQForm(EMPTY_QUESTION_FORM)
                    setQModalOpen(true)
                  }}
                  className="btn-primary min-h-[38px] px-3.5 py-1.5 text-xs"
                >
                  <Plus className="h-4 w-4" />
                  Tambah Soal Satuan
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {['ALL', 'TWK', 'TIU', 'TKP', 'SKB'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setQCat(cat)
                      setQPage(1)
                    }}
                    className={clsx(
                      'cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition',
                      qCat === cat
                        ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                        : 'border-line bg-elevated text-muted hover:text-fg'
                    )}
                  >
                    {cat === 'ALL' ? 'Semua' : cat}
                  </button>
                ))}
                <input
                  type="text"
                  value={qSearch}
                  onChange={(e) => {
                    setQSearch(e.target.value)
                    setQPage(1)
                  }}
                  placeholder="Cari teks soal / subkategori / ID..."
                  className="input min-h-[36px] max-w-xs py-1.5 text-xs"
                />
              </div>

              <div className="space-y-2.5">
                {qList.map((q) => {
                  const hasImg = Boolean(q.gambar) || (q.opsi || []).some((o) => Boolean(o?.gambar))
                  return (
                    <div
                      key={q.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-line-strong/70 bg-elevated/70 p-4 sm:flex-row sm:items-start"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-faint">{q.id}</span>
                          <Badge tone={categoryTone(q.kategori)}>{q.kategori}</Badge>
                          <Badge tone="neutral">{q.subkategori}</Badge>
                          {q.formasiId && <Badge tone="ok">{q.formasiId}</Badge>}
                          {hasImg && (
                            <Badge tone="cyan">
                              <ImageIcon className="h-3 w-3" />
                              Bergambar
                            </Badge>
                          )}
                        </div>
                        <p className="line-clamp-2 text-sm text-fg">{q.soal}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setQForm({
                              id: q.id,
                              kategori: q.kategori,
                              formasiId: q.formasiId || 'pranata-komputer',
                              subkategori: q.subkategori,
                              soal: q.soal,
                              gambar: q.gambar || null,
                              pembahasan: q.pembahasan,
                              opsi: (q.opsi || []).map((o) => ({
                                teks: o.teks || '',
                                skor: Number(o.skor || 0),
                                gambar: o.gambar || null,
                              })),
                            })
                            setQModalOpen(true)
                          }}
                          className="btn-ghost min-h-[34px] px-2.5 py-1 text-xs"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-sky-400" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="btn-quiet min-h-[34px] border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="flex items-center justify-between border-t border-line pt-4 text-xs text-muted">
                <span>
                  Halaman {qPage} dari {Math.max(1, Math.ceil(qTotal / 20))} ({qTotal} soal)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={qPage <= 1}
                    onClick={() => setQPage((p) => Math.max(1, p - 1))}
                    className="btn-ghost min-h-[34px] px-3 py-1 text-xs"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={qPage * 20 >= qTotal}
                    onClick={() => setQPage((p) => p + 1)}
                    className="btn-ghost min-h-[34px] px-3 py-1 text-xs"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================= TAB PENGUNJUNG WEBSITE (4 STATISTIK) ================= */}
        {tab === 'visitors' && (
          <AdminVisitorsTab onNotify={showToast} refreshSignal={visitorsRefreshTick} />
        )}

        {/* ================= TAB CEK FORMASI SSCASN (IMPORT + PELAMAR) ================= */}
        {tab === 'cek-formasi' && <AdminCekFormasiTab onNotify={showToast} />}

        {/* ================= TAB 5: KONFIGURASI DONASI ================= */}
        {tab === 'donation' && (
          <form onSubmit={handleSaveDonation} className="grid gap-5 lg:grid-cols-12">
            <div className="card space-y-5 p-5 sm:p-6 lg:col-span-7">
              <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
                <div>
                  <h2 className="text-base font-bold text-fg">Pengaturan Donasi</h2>
                  <p className="text-xs text-muted">
                    Atur QRIS, rekening/e-wallet, atau tautan donasi. Unggah sendiri gambar QRIS Anda di sini.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line-strong bg-elevated px-3 py-2 text-xs font-semibold text-fg">
                  <input
                    type="checkbox"
                    checked={Boolean(donation.enabled)}
                    onChange={(e) => setDonation((d) => ({ ...d, enabled: e.target.checked }))}
                    className="h-4 w-4 accent-emerald-400"
                  />
                  <span>{donation.enabled ? 'Aktif' : 'Nonaktif'}</span>
                </label>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="label block">Judul Modal Donasi</label>
                  <input
                    type="text"
                    value={donation.title || ''}
                    onChange={(e) => setDonation((d) => ({ ...d, title: e.target.value }))}
                    placeholder="Dukung Pengembangan Simulasi CAT CPNS"
                    className="input mt-1.5"
                  />
                </div>

                <div>
                  <label className="label block">Pesan / Ajakan</label>
                  <textarea
                    rows={3}
                    value={donation.description || ''}
                    onChange={(e) => setDonation((d) => ({ ...d, description: e.target.value }))}
                    placeholder="Tulis pesan singkat ucapan terima kasih untuk donatur..."
                    className="input mt-1.5 min-h-[90px]"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label block">Label Tombol Link (Opsional)</label>
                    <input
                      type="text"
                      value={donation.ctaLabel || ''}
                      onChange={(e) => setDonation((d) => ({ ...d, ctaLabel: e.target.value }))}
                      placeholder="Contoh: Traktir Kopi di Saweria"
                      className="input mt-1.5"
                    />
                  </div>
                  <div>
                    <label className="label block">URL Link Donasi (Opsional)</label>
                    <input
                      type="url"
                      value={donation.ctaUrl || ''}
                      onChange={(e) => setDonation((d) => ({ ...d, ctaUrl: e.target.value }))}
                      placeholder="https://saweria.co/..."
                      className="input mt-1.5"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-line pt-4">
                  <div className="flex items-center justify-between">
                    <span className="label">Daftar Rekening / E-Wallet (Opsional)</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDonation((d) => ({
                          ...d,
                          accounts: [...(d.accounts || []), { provider: '', number: '', holder: '' }],
                        }))
                      }
                      className="btn-ghost min-h-[32px] px-2.5 py-1 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah
                    </button>
                  </div>

                  {(donation.accounts || []).map((acc, idx) => (
                    <div key={idx} className="grid gap-2 rounded-xl border border-line bg-elevated/60 p-3 sm:grid-cols-12">
                      <input
                        type="text"
                        placeholder="Bank / E-Wallet"
                        value={acc.provider}
                        onChange={(e) => {
                          const next = [...donation.accounts]
                          next[idx] = { ...next[idx], provider: e.target.value }
                          setDonation((d) => ({ ...d, accounts: next }))
                        }}
                        className="input min-h-[38px] py-1.5 text-xs sm:col-span-3"
                      />
                      <input
                        type="text"
                        placeholder="Nomor Rekening / HP"
                        value={acc.number}
                        onChange={(e) => {
                          const next = [...donation.accounts]
                          next[idx] = { ...next[idx], number: e.target.value }
                          setDonation((d) => ({ ...d, accounts: next }))
                        }}
                        className="input min-h-[38px] py-1.5 text-xs sm:col-span-4"
                      />
                      <input
                        type="text"
                        placeholder="Atas Nama"
                        value={acc.holder}
                        onChange={(e) => {
                          const next = [...donation.accounts]
                          next[idx] = { ...next[idx], holder: e.target.value }
                          setDonation((d) => ({ ...d, accounts: next }))
                        }}
                        className="input min-h-[38px] py-1.5 text-xs sm:col-span-4"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = donation.accounts.filter((_, i) => i !== idx)
                          setDonation((d) => ({ ...d, accounts: next }))
                        }}
                        className="btn-quiet min-h-[38px] px-2 text-rose-300 sm:col-span-1"
                        aria-label="Hapus rekening"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end border-t border-line pt-4">
                <button type="submit" disabled={savingDonation} className="btn-primary px-6">
                  {savingDonation ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Simpan Konfigurasi Donasi
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="card flex flex-col justify-between space-y-4 p-5 sm:p-6 lg:col-span-5">
              <div>
                <h3 className="text-base font-bold text-fg">Unggah Gambar QRIS</h3>
                <p className="mt-1 text-xs text-muted">
                  Pilih gambar QRIS (PNG/JPG/WebP). Gambar otomatis dikompres agar ringan di database.
                </p>

                <input
                  ref={qrisInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadQris}
                  className="hidden"
                />

                {donation.qrisImage ? (
                  <div className="mt-4 flex flex-col items-center rounded-2xl border border-line-strong bg-white p-4">
                    <img
                      src={donation.qrisImage}
                      alt="Preview QRIS"
                      className="h-auto max-h-80 w-auto max-w-[280px] rounded-lg object-contain"
                    />
                  </div>
                ) : (
                  <div className="mt-4 flex h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-canvas/50 p-6 text-center">
                    <ImageIcon className="h-8 w-8 text-faint" />
                    <p className="mt-2 text-xs font-medium text-muted">Belum ada gambar QRIS diunggah</p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => qrisInputRef.current?.click()}
                  className="btn-ghost flex-1 text-xs"
                >
                  <Upload className="h-4 w-4 text-sky-400" />
                  {donation.qrisImage ? 'Ganti Gambar QRIS' : 'Pilih Gambar QRIS'}
                </button>
                {donation.qrisImage && (
                  <button
                    type="button"
                    onClick={() => setDonation((d) => ({ ...d, qrisImage: '' }))}
                    className="btn-quiet border border-rose-400/25 bg-rose-500/10 px-3 text-xs text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </div>

      {/* ================= MODAL BERI AKSES TIKET (STRICT TICKET-ONLY) ================= */}
      <ModalDialog
        open={Boolean(grantModalUser)}
        onClose={() => setGrantModalUser(null)}
        title={`Kelola Tiket — ${grantModalUser?.name || ''}`}
      >
        <form onSubmit={handleGrantTicketSubmit} className="space-y-4">
          <div className="rounded-xl border border-line bg-elevated/70 p-3 text-xs text-muted">
            Saldo tersimpan di database:{' '}
            <strong className="text-sky-300">{grantModalUser?.tickets || 0} Tiket</strong>
          </div>

          <div>
            <label className="label block">Tambah Jumlah Tiket</label>
            <input
              type="number"
              min={1}
              max={999}
              value={grantTickets}
              onChange={(e) => setGrantTickets(Number(e.target.value))}
              className="input mt-1"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[1, 3, 6, 9, 15].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setGrantTickets(n)}
                  className="cursor-pointer rounded-lg border border-line-strong bg-elevated px-2.5 py-1 text-xs font-semibold text-sky-300 hover:border-sky-400"
                >
                  +{n} tiket
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={handleResetTickets}
              className="btn-quiet border border-rose-400/25 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300"
            >
              Reset Tiket ke 0
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={() => setGrantModalUser(null)} className="btn-ghost">
                Batal
              </button>
              <button type="submit" className="btn-emerald">
                <Ticket className="h-4 w-4" />
                Tambahkan Tiket
              </button>
            </div>
          </div>
        </form>
      </ModalDialog>

      {/* ================= MODAL AKTIFKAN / ATUR REFERRAL PER USER (DARI TAB AKUN) ================= */}
      <ModalDialog
        open={Boolean(refModalUser)}
        onClose={() => setRefModalUser(null)}
        title={`Pengaturan Referral — ${refModalUser?.name || ''}`}
      >
        <form onSubmit={handleSaveReferralModal} className="space-y-4">
          <p className="text-xs leading-relaxed text-muted">
            Aktifkan akses referral untuk peserta ini. Kosongkan persentase khusus jika ingin mengikuti skema global (saat ini{' '}
            <strong className="text-emerald-300">{refData.settings?.partnerPct ?? 40}% Mitra</strong> /{' '}
            <strong className="text-sky-300">{refData.settings?.platformPct ?? 60}% Pengelola</strong>).
          </p>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-line-strong bg-elevated p-3.5 text-xs font-semibold text-fg">
            <span>Aktifkan Fitur Referral pada Akun Ini</span>
            <input
              type="checkbox"
              checked={refEnabledForm}
              onChange={(e) => setRefEnabledForm(e.target.checked)}
              className="h-4 w-4 accent-emerald-400"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label block">Kode Referral (Opsional)</label>
              <input
                type="text"
                value={refCodeForm}
                onChange={(e) => setRefCodeForm(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                placeholder="Otomatis jika kosong"
                maxLength={20}
                className="input mt-1 font-mono text-xs uppercase"
              />
            </div>
            <div>
              <label className="label block">Persen Khusus Mitra (%)</label>
              <input
                type="number"
                min={1}
                max={95}
                value={refCustomPctForm}
                onChange={(e) => setRefCustomPctForm(e.target.value)}
                placeholder={`Default (${refData.settings?.partnerPct ?? 40}%)`}
                className="input mt-1 text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <button type="button" onClick={() => setRefModalUser(null)} className="btn-ghost">
              Batal
            </button>
            <button type="submit" className="btn-primary">
              <Share2 className="h-4 w-4" />
              Simpan Pengaturan Referral
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* ================= MODAL TAMBAH MITRA REFERRAL (PILIH USER / BUAT BARU) ================= */}
      <ModalDialog
        open={addPartnerOpen}
        onClose={() => setAddPartnerOpen(false)}
        title="Tambah Mitra Referral"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleAddPartnerSubmit} className="space-y-4">
          <div className="flex rounded-xl border border-line bg-canvas/70 p-1 text-xs">
            <button
              type="button"
              onClick={() => setAddPartnerMode('existing')}
              className={clsx(
                'flex-1 cursor-pointer rounded-lg py-2 font-semibold transition',
                addPartnerMode === 'existing'
                  ? 'bg-gradient-to-r from-indigo-500 to-sky-500 text-white'
                  : 'text-muted hover:text-fg'
              )}
            >
              Pilih User Terdaftar ({refData.availableUsers?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setAddPartnerMode('new')}
              className={clsx(
                'flex-1 cursor-pointer rounded-lg py-2 font-semibold transition',
                addPartnerMode === 'new'
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950'
                  : 'text-muted hover:text-fg'
              )}
            >
              Buat Akun Mitra Baru
            </button>
          </div>

          {addPartnerMode === 'existing' ? (
            <div>
              <label className="label block">Pilih Akun Peserta</label>
              {(refData.availableUsers || []).length === 0 ? (
                <p className="mt-1.5 rounded-xl border border-dashed border-line-strong bg-canvas/50 p-3 text-xs text-muted">
                  Semua akun terdaftar sudah menjadi mitra referral. Silakan gunakan tab <strong>Buat Akun Mitra Baru</strong>.
                </p>
              ) : (
                <select
                  required
                  value={addPartnerForm.userKey}
                  onChange={(e) => setAddPartnerForm((f) => ({ ...f, userKey: e.target.value }))}
                  className="input mt-1 text-xs"
                >
                  <option value="">-- Pilih akun peserta --</option>
                  {(refData.availableUsers || []).map((u) => (
                    <option key={u.key} value={u.key}>
                      {u.name} {u.email ? `(${u.email})` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="label block">Nama Lengkap Mitra</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={addPartnerForm.name}
                  onChange={(e) => setAddPartnerForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Contoh: Budi Promosi CPNS"
                  className="input mt-1 text-xs"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label block">Email Login Mitra</label>
                  <input
                    type="email"
                    required
                    value={addPartnerForm.email}
                    onChange={(e) => setAddPartnerForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="mitra@email.com"
                    className="input mt-1 text-xs"
                  />
                </div>
                <div>
                  <label className="label block">Password Awal (Min. 6 Karakter)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={addPartnerForm.password}
                    onChange={(e) => setAddPartnerForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="Minimal 6 karakter"
                    className="input mt-1 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label block">Kode Referral (Opsional)</label>
              <input
                type="text"
                value={addPartnerForm.code}
                onChange={(e) =>
                  setAddPartnerForm((f) => ({
                    ...f,
                    code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                  }))
                }
                placeholder="Otomatis jika dikosongkan"
                maxLength={20}
                className="input mt-1 font-mono text-xs uppercase"
              />
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex min-h-[46px] cursor-pointer items-center justify-between rounded-xl border border-line-strong bg-elevated px-3 text-xs font-semibold text-fg">
                <span>Langsung Aktifkan</span>
                <input
                  type="checkbox"
                  checked={addPartnerForm.enabled}
                  onChange={(e) => setAddPartnerForm((f) => ({ ...f, enabled: e.target.checked }))}
                  className="h-4 w-4 accent-emerald-400"
                />
              </label>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-line-strong bg-elevated/60 p-3.5">
            <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-fg">
              <span>Gunakan Persentase Bagi Hasil Khusus untuk Mitra Ini</span>
              <input
                type="checkbox"
                checked={addPartnerForm.useCustomPct}
                onChange={(e) => setAddPartnerForm((f) => ({ ...f, useCustomPct: e.target.checked }))}
                className="h-4 w-4 accent-sky-400"
              />
            </label>
            {addPartnerForm.useCustomPct ? (
              <div className="flex items-center gap-3 pt-1">
                <input
                  type="number"
                  min={1}
                  max={95}
                  value={addPartnerForm.customPct}
                  onChange={(e) => setAddPartnerForm((f) => ({ ...f, customPct: Number(e.target.value) }))}
                  className="input min-h-[38px] w-24 py-1 text-center text-sm font-bold tabular-nums"
                />
                <span className="text-xs text-muted">
                  <strong className="text-emerald-300">{Math.min(95, Math.max(1, Number(addPartnerForm.customPct || 0)))}% Mitra</strong>{' '}
                  ·{' '}
                  <strong className="text-sky-300">
                    {Math.round((100 - Math.min(95, Math.max(1, Number(addPartnerForm.customPct || 0)))) * 10) / 10}% Pengelola
                  </strong>
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-muted">
                Mengikuti default global: <strong className="text-emerald-300">{refData.settings?.partnerPct ?? 40}% Mitra</strong> /{' '}
                <strong className="text-sky-300">{refData.settings?.platformPct ?? 60}% Pengelola</strong>.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <button type="button" onClick={() => setAddPartnerOpen(false)} className="btn-ghost">
              Batal
            </button>
            <button
              type="submit"
              disabled={savingPartner || (addPartnerMode === 'existing' && !addPartnerForm.userKey)}
              className="btn-emerald"
            >
              <UserPlus className="h-4 w-4" />
              {savingPartner ? 'Menyimpan...' : 'Simpan Mitra'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* ================= MODAL EDIT MITRA REFERRAL ================= */}
      <ModalDialog
        open={Boolean(editPartnerTarget)}
        onClose={() => setEditPartnerTarget(null)}
        title={`Edit Mitra — ${editPartnerTarget?.name || ''}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleEditPartnerSubmit} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label block">Nama Mitra</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={editPartnerForm.name}
                onChange={(e) => setEditPartnerForm((f) => ({ ...f, name: e.target.value }))}
                className="input mt-1 text-xs"
              />
            </div>
            <div>
              <label className="label block">Email</label>
              <input
                type="email"
                value={editPartnerForm.email}
                onChange={(e) => setEditPartnerForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="Opsional"
                className="input mt-1 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label block">Kode Referral</label>
              <input
                type="text"
                value={editPartnerForm.code}
                onChange={(e) =>
                  setEditPartnerForm((f) => ({
                    ...f,
                    code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                  }))
                }
                maxLength={20}
                className="input mt-1 font-mono text-xs uppercase"
              />
            </div>
            <div>
              <label className="label block">Reset Password (Opsional)</label>
              <input
                type="password"
                minLength={6}
                value={editPartnerForm.password}
                onChange={(e) => setEditPartnerForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="Kosongkan jika tidak ganti"
                className="input mt-1 text-xs"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-line-strong bg-elevated p-3 text-xs font-semibold text-fg">
            <span>Status Akses Referral Aktif</span>
            <input
              type="checkbox"
              checked={editPartnerForm.enabled}
              onChange={(e) => setEditPartnerForm((f) => ({ ...f, enabled: e.target.checked }))}
              className="h-4 w-4 accent-emerald-400"
            />
          </label>

          <div className="space-y-2.5 rounded-xl border border-line-strong bg-elevated/60 p-3.5">
            <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-fg">
              <span>Persentase Bagi Hasil Khusus untuk Mitra Ini</span>
              <input
                type="checkbox"
                checked={editPartnerForm.useCustomPct}
                onChange={(e) => setEditPartnerForm((f) => ({ ...f, useCustomPct: e.target.checked }))}
                className="h-4 w-4 accent-sky-400"
              />
            </label>
            {editPartnerForm.useCustomPct ? (
              <div className="flex items-center gap-3 pt-1">
                <input
                  type="number"
                  min={1}
                  max={95}
                  value={editPartnerForm.customPct}
                  onChange={(e) => setEditPartnerForm((f) => ({ ...f, customPct: Number(e.target.value) }))}
                  className="input min-h-[38px] w-24 py-1 text-center text-sm font-bold tabular-nums"
                />
                <span className="text-xs text-muted">
                  <strong className="text-emerald-300">{Math.min(95, Math.max(1, Number(editPartnerForm.customPct || 0)))}% Mitra</strong>{' '}
                  ·{' '}
                  <strong className="text-sky-300">
                    {Math.round((100 - Math.min(95, Math.max(1, Number(editPartnerForm.customPct || 0)))) * 10) / 10}% Pengelola
                  </strong>
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-muted">
                Mengikuti skema global ({refData.settings?.partnerPct ?? 40}% Mitra / {refData.settings?.platformPct ?? 60}% Pengelola).
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <button type="button" onClick={() => setEditPartnerTarget(null)} className="btn-ghost">
              Batal
            </button>
            <button type="submit" disabled={savingPartner} className="btn-primary">
              <Save className="h-4 w-4" />
              {savingPartner ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* ================= MODAL UBAH STATUS WITHDRAW DANA ================= */}
      <ModalDialog
        open={Boolean(wdModalTarget)}
        onClose={() => setWdModalTarget(null)}
        title={`Kelola Withdraw DANA — ${wdModalTarget?.profileName || ''}`}
      >
        <form onSubmit={handleSaveWithdrawModal} className="space-y-4">
          <div className="space-y-1.5 rounded-xl border border-line-strong bg-elevated/70 p-3.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Nomor DANA</span>
              <span className="font-mono font-bold text-sky-300">{wdModalTarget?.danaNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Atas Nama</span>
              <span className="font-semibold text-fg">{wdModalTarget?.danaName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Nominal Penarikan</span>
              <span className="font-extrabold text-emerald-300 tabular-nums">
                Rp {Number(wdModalTarget?.amount || 0).toLocaleString('id-ID')}
              </span>
            </div>
          </div>

          <div>
            <label className="label block">Status Penarikan</label>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {[
                ['proses', 'Proses', 'border-amber-400/60 bg-amber-500/15 text-amber-200'],
                ['sukses', 'Sukses', 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'],
                ['ditolak', 'Ditolak', 'border-rose-400/60 bg-rose-500/15 text-rose-200'],
              ].map(([val, lbl, activeCls]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setWdStatusForm(val)}
                  className={clsx(
                    'cursor-pointer rounded-xl border py-2.5 text-xs font-bold transition',
                    wdStatusForm === val
                      ? activeCls
                      : 'border-line-strong bg-elevated text-muted hover:text-fg'
                  )}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-muted">
              {wdStatusForm === 'sukses'
                ? 'Saldo akun mitra akan otomatis berkurang sebesar nominal penarikan.'
                : wdStatusForm === 'ditolak'
                  ? 'Saldo mitra tidak berkurang dan dana dikembalikan agar bisa diajukan ulang.'
                  : 'Pengajuan tetap berada dalam antrean proses.'}
            </p>
          </div>

          <div>
            <label className="label block">Catatan Admin (Opsional)</label>
            <input
              type="text"
              maxLength={200}
              value={wdNoteForm}
              onChange={(e) => setWdNoteForm(e.target.value)}
              placeholder={
                wdStatusForm === 'sukses'
                  ? 'Mis. Sudah ditransfer via DANA, Ref #123456'
                  : wdStatusForm === 'ditolak'
                    ? 'Mis. Nomor DANA tidak ditemukan / tidak aktif'
                    : 'Catatan opsional untuk mitra...'
              }
              className="input mt-1 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <button type="button" onClick={() => setWdModalTarget(null)} className="btn-ghost">
              Batal
            </button>
            <button type="submit" disabled={savingWdStatus} className="btn-primary">
              <Save className="h-4 w-4" />
              {savingWdStatus ? 'Menyimpan...' : 'Simpan Status'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* ================= MODAL HAPUS / CABUT MITRA REFERRAL ================= */}
      <ModalDialog
        open={Boolean(deletePartnerTarget)}
        onClose={() => setDeletePartnerTarget(null)}
        title={`Hapus Mitra "${deletePartnerTarget?.name || ''}"?`}
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-muted">
            Pilih tindakan penghapusan untuk mitra <strong className="text-fg">{deletePartnerTarget?.name}</strong>:
          </p>

          <div className="space-y-2">
            <label
              className={clsx(
                'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition',
                deletePartnerMode === 'revoke'
                  ? 'border-amber-400/60 bg-amber-500/12 text-fg'
                  : 'border-line-strong bg-elevated/60 text-muted'
              )}
            >
              <input
                type="radio"
                name="delPartnerMode"
                checked={deletePartnerMode === 'revoke'}
                onChange={() => setDeletePartnerMode('revoke')}
                className="mt-0.5 accent-amber-400"
              />
              <span>
                <strong className="block font-bold text-fg">Cabut Akses Referral Saja (Disarankan)</strong>
                Menghapus dari daftar mitra dan menghapus kode referralnya, tetapi akun peserta &amp; riwayat ujian tetap aman.
              </span>
            </label>

            <label
              className={clsx(
                'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition',
                deletePartnerMode === 'delete_user'
                  ? 'border-rose-400/60 bg-rose-500/15 text-fg'
                  : 'border-line-strong bg-elevated/60 text-muted'
              )}
            >
              <input
                type="radio"
                name="delPartnerMode"
                checked={deletePartnerMode === 'delete_user'}
                onChange={() => setDeletePartnerMode('delete_user')}
                className="mt-0.5 accent-rose-400"
              />
              <span>
                <strong className="block font-bold text-rose-200">Hapus Permanen Akun Mitra</strong>
                Menghapus seluruh akun user, riwayat tes, dan data komisinya secara permanen dari database.
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <button type="button" onClick={() => setDeletePartnerTarget(null)} className="btn-ghost">
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmDeletePartner}
              className="btn border border-rose-400/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30"
            >
              <Trash2 className="h-4 w-4" />
              {deletePartnerMode === 'delete_user' ? 'Hapus Akun Permanen' : 'Cabut Akses Mitra'}
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* ================= MODAL BLOKIR AKUN & PERANGKAT ================= */}
      <ModalDialog
        open={Boolean(blockModalUser)}
        onClose={() => setBlockModalUser(null)}
        title={`Blokir "${blockModalUser?.name || ''}"?`}
      >
        <form onSubmit={handleConfirmBlock} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/30 bg-amber-500/12 p-3 text-xs text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Pengguna yang diblokir tidak dapat masuk lagi. Aktifkan opsi di bawah agar perangkat &amp; jaringannya juga ikut diblokir (mencegah buat akun baru).
            </span>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line-strong bg-elevated p-3 text-xs text-fg">
            <input
              type="checkbox"
              checked={blockDeviceChecked}
              onChange={(e) => setBlockDeviceChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-rose-400"
            />
            <span>
              <strong className="block font-semibold">Blokir sampai perangkat &amp; jaringan</strong>
              <span className="text-muted">
                Mencatat Hardware Fingerprint lintas browser, Device Token, dan Hash IP agar tidak bisa ganti nama atau browser.
              </span>
            </span>
          </label>

          <div>
            <label className="label block">Alasan Blokir</label>
            <input
              type="text"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              className="input mt-1 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" autoFocus onClick={() => setBlockModalUser(null)} className="btn-ghost">
              Batal
            </button>
            <button
              type="submit"
              className="btn border border-rose-400/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30"
            >
              <Ban className="h-4 w-4" />
              Blokir Sekarang
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* ================= MODAL HAPUS AKUN ================= */}
      <ModalDialog
        open={Boolean(deleteUserTarget)}
        onClose={() => setDeleteUserTarget(null)}
        title="Hapus Akun Peserta?"
        description={
          deleteUserTarget
            ? `Akun "${deleteUserTarget.name}" beserta seluruh ${deleteUserTarget.attemptCount} riwayat nilainya akan dihapus permanen dari database.`
            : ''
        }
        actions={
          <>
            <button type="button" autoFocus onClick={() => setDeleteUserTarget(null)} className="btn-ghost">
              Batal
            </button>
            <button
              type="button"
              onClick={handleDeleteUser}
              className="btn border border-rose-400/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30"
            >
              Hapus Permanen
            </button>
          </>
        }
      />

      {/* ================= MODAL IMPORT MASSAL JSON (FORMASI + SOAL + GAMBAR) ================= */}
      <ModalDialog
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Import Formasi & Soal (JSON + Gambar)"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-muted">
            Unggah file <code className="text-sky-300">.json</code> atau tempel langsung. Mendukung import{' '}
            <strong className="text-fg">formasi + soal sekaligus</strong>, termasuk gambar pada soal (<code className="text-sky-300">gambar</code>) maupun tiap opsi (<code className="text-sky-300">opsi[].gambar</code>) dalam format{' '}
            <strong className="text-fg">SVG</strong>, <strong className="text-fg">Base64 Data URI</strong>, atau <strong className="text-fg">URL HTTPS</strong>.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importFileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => importFileRef.current?.click()}
              className="btn-primary min-h-[38px] px-3.5 py-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              Pilih File JSON
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="btn-ghost min-h-[38px] px-3.5 py-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              Unduh Template JSON
            </button>
          </div>

          <div>
            <label className="label block">Formasi Tujuan Default untuk Soal SKB (Opsional)</label>
            <select
              value={importDefaultFormasi}
              onChange={(e) => setImportDefaultFormasi(e.target.value)}
              className="input mt-1 min-h-[38px] py-1.5 text-xs"
            >
              <option value="">Otomatis (sesuai field "formasi" di JSON)</option>
              {(overview?.formasi || []).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nama} ({f.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label block">Isi JSON</label>
            <textarea
              rows={7}
              value={importJsonText}
              onChange={(e) => parseImportPreview(e.target.value)}
              placeholder='Tempel JSON di sini: { "formasi": [...], "questions": [...] } atau [ ...soal ]'
              className="input mt-1 min-h-[150px] font-mono text-xs"
            />
          </div>

          {importPreview && (
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/12 p-3 text-center text-xs">
              <div>
                <div className="text-base font-bold text-emerald-300 tabular-nums">{importPreview.formasiCount}</div>
                <div className="text-muted">Formasi</div>
              </div>
              <div>
                <div className="text-base font-bold text-sky-300 tabular-nums">{importPreview.questionCount}</div>
                <div className="text-muted">Total Soal</div>
              </div>
              <div>
                <div className="text-base font-bold text-amber-300 tabular-nums">{importPreview.withImages}</div>
                <div className="text-muted">Soal Bergambar</div>
              </div>
            </div>
          )}

          {importError && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 p-3 text-xs text-rose-200">
              {importError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setImportModalOpen(false)} className="btn-ghost">
              Batal
            </button>
            <button
              type="button"
              disabled={importing || !importPreview}
              onClick={handleRunBulkImport}
              className="btn-emerald"
            >
              {importing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Mengimpor ke D1...
                </>
              ) : (
                'Mulai Import ke Database'
              )}
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* ================= MODAL TAMBAH / EDIT SOAL (+ UPLOAD GAMBAR) ================= */}
      <ModalDialog
        open={qModalOpen}
        onClose={() => setQModalOpen(false)}
        title={qForm.id ? 'Edit Soal' : 'Tambah Soal Baru ke D1'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveQuestion} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label block">Kategori</label>
              <select
                value={qForm.kategori}
                onChange={(e) => setQForm((f) => ({ ...f, kategori: e.target.value }))}
                className="input mt-1 min-h-[40px] py-2 text-xs"
              >
                <option value="TWK">TWK</option>
                <option value="TIU">TIU</option>
                <option value="TKP">TKP</option>
                <option value="SKB">SKB</option>
              </select>
            </div>
            <div>
              <label className="label block">Subkategori</label>
              <input
                type="text"
                required
                value={qForm.subkategori}
                onChange={(e) => setQForm((f) => ({ ...f, subkategori: e.target.value }))}
                placeholder="Contoh: Nasionalisme"
                className="input mt-1 min-h-[40px] py-2 text-xs"
              />
            </div>
            {qForm.kategori === 'SKB' && (
              <div>
                <label className="label block">Formasi SKB</label>
                <select
                  value={qForm.formasiId}
                  onChange={(e) => setQForm((f) => ({ ...f, formasiId: e.target.value }))}
                  className="input mt-1 min-h-[40px] py-2 text-xs"
                >
                  {(overview?.formasi || []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nama}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="label block">Teks Soal</label>
            <textarea
              required
              rows={3}
              value={qForm.soal}
              onChange={(e) => setQForm((f) => ({ ...f, soal: e.target.value }))}
              className="input mt-1 min-h-[80px] text-xs"
            />
          </div>

          {/* Gambar Soal Opsional */}
          <div className="rounded-xl border border-line bg-elevated/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="label">Gambar Soal (Opsional · PNG/JPG/WebP/SVG)</span>
              <div className="flex items-center gap-2">
                <label className="btn-ghost min-h-[32px] cursor-pointer px-2.5 py-1 text-xs">
                  <Upload className="h-3.5 w-3.5 text-sky-400" />
                  <span>{qForm.gambar ? 'Ganti Gambar' : 'Unggah Gambar'}</span>
                  <input
                    type="file"
                    accept="image/*,.svg"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      try {
                        const res = await processUploadedImage(file, 640)
                        setQForm((f) => ({ ...f, gambar: res }))
                      } catch (err) {
                        showToast(err.message)
                      }
                      e.target.value = ''
                    }}
                  />
                </label>
                {qForm.gambar && (
                  <button
                    type="button"
                    onClick={() => setQForm((f) => ({ ...f, gambar: null }))}
                    className="btn-quiet min-h-[32px] px-2 text-xs text-rose-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
            {qForm.gambar && (
              <div className="mt-2.5 rounded-lg bg-white p-2 text-center">
                <img
                  src={resolveImageSrc(qForm.gambar)}
                  alt="Preview soal"
                  className="mx-auto max-h-32 w-auto object-contain"
                />
              </div>
            )}
          </div>

          {/* 5 Opsi Jawaban (+ gambar opsional per opsi) */}
          <div className="space-y-2">
            <label className="label block">5 Opsi Jawaban, Skor &amp; Gambar Opsi (Opsional)</label>
            {qForm.opsi.map((o, idx) => (
              <div key={idx} className="space-y-1.5 rounded-xl border border-line bg-elevated/50 p-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder={`Teks opsi ${idx + 1} (boleh kosong jika pakai gambar)`}
                    value={o.teks}
                    onChange={(e) => {
                      const next = [...qForm.opsi]
                      next[idx] = { ...next[idx], teks: e.target.value }
                      setQForm((f) => ({ ...f, opsi: next }))
                    }}
                    className="input min-h-[36px] flex-1 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={o.skor}
                    onChange={(e) => {
                      const next = [...qForm.opsi]
                      next[idx] = { ...next[idx], skor: Number(e.target.value) }
                      setQForm((f) => ({ ...f, opsi: next }))
                    }}
                    className="input min-h-[36px] w-14 py-1.5 text-center text-xs"
                    title="Skor opsi (5 = benar; TKP = 1..5)"
                  />
                  <label className="btn-ghost min-h-[36px] cursor-pointer px-2.5 py-1 text-xs" title="Unggah gambar opsi">
                    <ImageIcon className="h-3.5 w-3.5 text-sky-400" />
                    <input
                      type="file"
                      accept="image/*,.svg"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        try {
                          const res = await processUploadedImage(file, 360)
                          const next = [...qForm.opsi]
                          next[idx] = { ...next[idx], gambar: res }
                          setQForm((f) => ({ ...f, opsi: next }))
                        } catch (err) {
                          showToast(err.message)
                        }
                        e.target.value = ''
                      }}
                    />
                  </label>
                  {o.gambar && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...qForm.opsi]
                        next[idx] = { ...next[idx], gambar: null }
                        setQForm((f) => ({ ...f, opsi: next }))
                      }}
                      className="btn-quiet min-h-[36px] px-2 text-rose-300"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {o.gambar && (
                  <div className="rounded-lg bg-white p-1.5">
                    <img
                      src={resolveImageSrc(o.gambar)}
                      alt={`Preview opsi ${idx + 1}`}
                      className="h-16 w-auto object-contain"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div>
            <label className="label block">Pembahasan</label>
            <textarea
              rows={2}
              value={qForm.pembahasan}
              onChange={(e) => setQForm((f) => ({ ...f, pembahasan: e.target.value }))}
              className="input mt-1 min-h-[68px] text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setQModalOpen(false)} className="btn-ghost">
              Batal
            </button>
            <button type="submit" disabled={savingQ} className="btn-primary">
              {savingQ ? 'Menyimpan...' : 'Simpan Soal'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* ================= MODAL TAMBAH / EDIT FORMASI SKB ================= */}
      <ModalDialog
        open={formasiModalOpen}
        onClose={() => setFormasiModalOpen(false)}
        title={formasiForm.editId ? 'Edit Formasi SKB' : 'Tambah Formasi SKB Baru'}
      >
        <form onSubmit={handleSaveFormasi} className="space-y-3.5">
          <div>
            <label className="label block">Nama Formasi</label>
            <input
              type="text"
              required
              value={formasiForm.nama}
              onChange={(e) => setFormasiForm((f) => ({ ...f, nama: e.target.value }))}
              placeholder="Contoh: Analis Kebijakan"
              className="input mt-1"
            />
          </div>
          <div>
            <label className="label block">Jenjang</label>
            <input
              type="text"
              value={formasiForm.jenjang}
              onChange={(e) => setFormasiForm((f) => ({ ...f, jenjang: e.target.value }))}
              className="input mt-1"
            />
          </div>
          <div>
            <label className="label block">Rumpun Jabatan (Bank Soal Umum)</label>
            <select
              value={formasiForm.rumpunId || 'rumpun-administrasi'}
              onChange={(e) => setFormasiForm((f) => ({ ...f, rumpunId: e.target.value }))}
              className="input mt-1"
            >
              {RUMPUN_LIST.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nama}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label block">Deskripsi Materi</label>
            <textarea
              rows={2}
              value={formasiForm.deskripsi}
              onChange={(e) => setFormasiForm((f) => ({ ...f, deskripsi: e.target.value }))}
              className="input mt-1 min-h-[68px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label block">Jumlah Soal</label>
              <input
                type="number"
                value={formasiForm.totalSoal}
                onChange={(e) => setFormasiForm((f) => ({ ...f, totalSoal: Number(e.target.value) }))}
                className="input mt-1"
              />
            </div>
            <div>
              <label className="label block">Durasi (Menit)</label>
              <input
                type="number"
                value={formasiForm.durasiMenit}
                onChange={(e) => setFormasiForm((f) => ({ ...f, durasiMenit: Number(e.target.value) }))}
                className="input mt-1"
              />
            </div>
          </div>
          <div>
            <label className="label block">Kuota Sub-Materi (JSON)</label>
            <textarea
              rows={4}
              value={formasiForm.kuotaText}
              onChange={(e) => setFormasiForm((f) => ({ ...f, kuotaText: e.target.value }))}
              className="input mt-1 min-h-[88px] font-mono text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormasiModalOpen(false)} className="btn-ghost">
              Batal
            </button>
            <button type="submit" className="btn-emerald">
              Simpan Formasi
            </button>
          </div>
        </form>
      </ModalDialog>
    </AppShell>
  )
}
