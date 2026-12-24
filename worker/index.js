import { Hono } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import {
  SKD,
  SUBTEST_EXAMS,
  SKD_DRILLS,
  FREE_DRILL_LIMIT,
  DEFAULT_SKD_DRILL_ID,
  getSkdDrill,
  getExamPack,
  getExamPacks,
  getDefaultPackId,
  VALID_EXAM_TYPES,
  TICKET_COSTS,
  getTicketCost,
  DEFAULT_SKB_FORMASI_ID,
} from '../src/config/exam.js'
import { RUMPUN_LIST } from '../src/data/formasi-catalog.js'
import {
  parseQrisInfo,
  buildDynamicQris,
  extractRupiahAmountsFromText,
  parseMacroDroidPayload,
} from '../src/lib/qris.js'
import { registerCekFormasiRoutes } from './cekFormasiRoutes.js'

const app = new Hono()

const ONLINE_WINDOW_MS = 3 * 60 * 1000
const ADMIN_COOKIE = 'cpns_admin_session'
const USER_COOKIE = 'cpns_user_session'
const DEVICE_COOKIE = 'cpns_device_id'
const ADMIN_TTL_SEC = 60 * 60 * 24 // 24 jam
const USER_TTL_SEC = 60 * 60 * 24 * 14 // 14 hari
const MAX_LOGIN_FAILS = 5
const LOCKOUT_MS = 15 * 60 * 1000
const REFERRAL_PARTNER_PCT = 40
const DEFAULT_WITHDRAW_NOTIFY_EMAIL = ''
const QRIS_ORDER_TTL_MS = 2 * 60 * 60 * 1000 // 2 jam
const QRIS_RECOVERY_WINDOW_MS = 150 * 60 * 1000 // 2,5 jam batas pemulihan order baru kadaluarsa/batal
const QRIS_CODE_COOLDOWN_MS = 3 * 60 * 60 * 1000 // 3 jam jeda sebelum kode unik boleh dipakai ulang (> TTL + recovery window)
const PUBLIC_AUTH_ENABLED = true
const PUBLIC_AUTH_DISABLED_MESSAGE =
  'Sistem kami masih dalam tahap pengembangan (on going) dan secepatnya akan segera dipublikasikan.'

const DEFAULT_PAYMENT_CONFIG = {
  enabled: true,
  mode: 'midtrans_sandbox', // qris_dynamic | midtrans_sandbox | midtrans_live
  freeQuestions: 10,
  packages: [
    { id: 'pack1', name: '1 Tiket Latihan', price: 2000, tickets: 1, badge: 'Satuan' },
    { id: 'pack3', name: '3 Tiket (1× Full SKD/SKB)', price: 5000, tickets: 3, badge: 'Hemat' },
    { id: 'pack9', name: '9 Tiket (3× Full SKD/SKB)', price: 10000, tickets: 9, badge: 'Paling Hemat' },
  ],
  midtransMerchantId: '',
  midtransClientKey: '',
  midtransServerKey: '',
  qrisStaticPayload: '',
  qrisMerchantName: '',
  qrisMerchantCity: '',
  qrisWebhookToken: '',
  whatsappConfirm: '',
}

/* ============================================================================
 * Utilitas Kriptografi, Password PBKDF2, Token & Identifikasi Perangkat
 * ========================================================================== */

function normalizeName(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

function safeDecodeParam(raw) {
  try {
    return decodeURIComponent(String(raw ?? ''))
  } catch {
    return null
  }
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase()
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
}

function cryptoShuffle(arr) {
  const copy = [...arr]
  if (copy.length <= 1) return copy
  const rand = new Uint32Array(copy.length)
  crypto.getRandomValues(rand)
  for (let i = copy.length - 1; i > 0; i--) {
    const j = rand[i] % (i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function randomHex(bytes = 16) {
  const arr = new Uint8Array(bytes)
  crypto.getRandomValues(arr)
  return toHex(arr)
}

async function sha256Hex(str) {
  const data = new TextEncoder().encode(String(str))
  return toHex(await crypto.subtle.digest('SHA-256', data))
}

async function sha512Hex(str) {
  const data = new TextEncoder().encode(String(str))
  return toHex(await crypto.subtle.digest('SHA-512', data))
}

async function sha256Bytes(str) {
  const data = new TextEncoder().encode(String(str))
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data))
}

async function safeEqual(a, b) {
  const [ha, hb] = await Promise.all([sha256Bytes(a), sha256Bytes(b)])
  let diff = 0
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i]
  return diff === 0
}

async function hashPassword(password, saltHex = randomHex(16)) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: new TextEncoder().encode(saltHex),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    key,
    256
  )
  return { hash: toHex(bits), salt: saltHex }
}

async function verifyPassword(password, storedHash, storedSalt) {
  if (!storedHash || !storedSalt) return false
  const { hash } = await hashPassword(password, storedSalt)
  return safeEqual(hash, storedHash)
}

async function hmacSign(payload, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))
  return toHex(sig)
}

async function createSignedToken(subject, ttlSec, secret, version = 1) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec
  const ver = Math.max(1, Math.floor(Number(version || 1)))
  const nonce = crypto.randomUUID()
  const payload = `${encodeURIComponent(subject)}.${ver}.${exp}.${nonce}`
  const sig = await hmacSign(payload, secret)
  return `${payload}.${sig}`
}

async function verifySignedTokenPayload(token, secret) {
  if (!token || !secret) return null
  const parts = String(token).split('.')
  if (parts.length !== 5) return null
  const [subEnc, verStr, expStr, nonce, sig] = parts
  const exp = Number(expStr)
  const version = Number(verStr)
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null
  if (!Number.isInteger(version) || version < 1) return null
  const expected = await hmacSign(`${subEnc}.${verStr}.${expStr}.${nonce}`, secret)
  const ok = await safeEqual(sig, expected)
  if (!ok) return null
  try {
    return { subject: decodeURIComponent(subEnc), version }
  } catch {
    return null
  }
}

function fromHex(hex) {
  const clean = String(hex || '').trim()
  if (clean.length % 2 !== 0) return new Uint8Array(0)
  const out = new Uint8Array(clean.length / 2)
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

async function deriveAesKey(secret) {
  const rawKey = await sha256Bytes(`cpns-aes-v1:${secret}`)
  return crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

async function encryptSecret(plaintext, secret) {
  const val = String(plaintext || '').trim()
  if (!val) return ''
  if (val.startsWith('enc:v1:')) return val
  const key = await deriveAesKey(secret)
  const iv = new Uint8Array(12)
  crypto.getRandomValues(iv)
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(val)
  )
  return `enc:v1:${toHex(iv)}:${toHex(cipher)}`
}

async function decryptSecret(stored, secret) {
  const val = String(stored || '').trim()
  if (!val) return ''
  if (!val.startsWith('enc:v1:')) return val // kompatibilitas mundur data lama
  const parts = val.split(':')
  if (parts.length !== 4) return ''
  try {
    const iv = fromHex(parts[2])
    const data = fromHex(parts[3])
    const key = await deriveAesKey(secret)
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)
    return new TextDecoder().decode(plainBuf)
  } catch {
    return ''
  }
}

function getSessionSecret(c) {
  const secret = String(c.env.SESSION_SECRET || c.env.ADMIN_PASSWORD || '').trim()
  if (secret) return secret
  const isHttps = String(c.req.url || '').startsWith('https://')
  if (isHttps) {
    throw new Error('MISSING_SESSION_SECRET')
  }
  return 'dev-local-only-secret'
}

async function getClientSignals(c, ensureCookie = false) {
  const salt = getSessionSecret(c)
  const rawIp =
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    'local'

  const isLocal = rawIp === 'local' || rawIp === '127.0.0.1' || rawIp === '::1'
  const ipHash = isLocal ? null : await sha256Hex(`${salt}:ip:${rawIp}`)

  let deviceId = getCookie(c, DEVICE_COOKIE) || String(c.req.header('x-device-id') || '').trim()
  if (!deviceId && ensureCookie) {
    deviceId = `dev_${crypto.randomUUID().replace(/-/g, '')}`
  }
  if (deviceId && ensureCookie && !getCookie(c, DEVICE_COOKIE)) {
    const isHttps = c.req.url.startsWith('https://')
    setCookie(c, DEVICE_COOKIE, deviceId, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'Lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    })
  }

  const rawFp = String(c.req.header('x-device-fp') || '').trim()
  const deviceFp = rawFp.length >= 12 ? rawFp.slice(0, 80) : null

  return {
    ipHash,
    rawIpHashForGuard: await sha256Hex(`${salt}:guard:${rawIp}`),
    deviceId: deviceId ? deviceId.slice(0, 80) : null,
    deviceFp,
  }
}

async function findDeviceBlock(db, signals) {
  const conds = []
  const params = []
  if (signals.deviceId) {
    conds.push('device_id = ?')
    params.push(signals.deviceId)
  }
  if (signals.deviceFp) {
    conds.push('device_fp = ?')
    params.push(signals.deviceFp)
  }
  // Hanya gunakan ip_hash bila request tidak membawa sinyal perangkat (cegah blokir massal pengguna jujur di CGNAT seluler / WiFi kampus)
  if (conds.length === 0 && signals.ipHash) {
    conds.push('ip_hash = ?')
    params.push(signals.ipHash)
  }
  if (conds.length === 0) return null

  return db
    .prepare(`SELECT id, reason, profile_name FROM blocked_devices WHERE ${conds.join(' OR ')} LIMIT 1`)
    .bind(...params)
    .first()
}

async function getAdminTokenVersion(db) {
  const row = await db.prepare("SELECT value_json FROM site_settings WHERE key = 'admin_security'").first()
  const parsed = parseJsonSafe(row?.value_json, {})
  return Math.max(1, Math.floor(Number(parsed?.tokenVersion || 1)))
}

async function bumpAdminTokenVersion(db) {
  const nextVer = (await getAdminTokenVersion(db)) + 1
  await db
    .prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('admin_security', ?, ?)")
    .bind(JSON.stringify({ tokenVersion: nextVer }), new Date().toISOString())
    .run()
  return nextVer
}

async function isValidAdminRequest(c) {
  const secret = String(c.env.SESSION_SECRET || c.env.ADMIN_PASSWORD || '').trim()
  if (!secret) return false
  const token = getCookie(c, ADMIN_COOKIE)
  const payload = await verifySignedTokenPayload(token, secret)
  if (!payload || payload.subject !== 'admin') return false
  const currentVer = await getAdminTokenVersion(c.env.DB)
  return payload.version === currentVer
}

async function resolveActiveUser(c) {
  if (!PUBLIC_AUTH_ENABLED) {
    if (getCookie(c, USER_COOKIE)) {
      deleteCookie(c, USER_COOKIE, { path: '/' })
    }
    return { status: 503, error: PUBLIC_AUTH_DISABLED_MESSAGE, profile: null, maintenance: true }
  }
  const token = getCookie(c, USER_COOKIE)
  if (!token) return { status: 401, error: 'Silakan masuk terlebih dahulu.', profile: null }
  const payload = await verifySignedTokenPayload(token, getSessionSecret(c))
  if (!payload) {
    deleteCookie(c, USER_COOKIE, { path: '/' })
    return { status: 401, error: 'Sesi login berakhir. Silakan masuk kembali.', profile: null }
  }

  const db = c.env.DB
  const signals = await getClientSignals(c, false)
  const blocked = await findDeviceBlock(db, signals)
  if (blocked) {
    deleteCookie(c, USER_COOKIE, { path: '/' })
    return {
      status: 403,
      error: `Akses perangkat Anda telah diblokir oleh admin${blocked.reason ? ` (${blocked.reason})` : ''}.`,
      profile: null,
    }
  }

  const profile = await db.prepare('SELECT * FROM profiles WHERE name_key = ?').bind(payload.subject).first()
  if (!profile) {
    deleteCookie(c, USER_COOKIE, { path: '/' })
    return { status: 401, error: 'Akun tidak ditemukan.', profile: null }
  }
  if (profile.is_blocked) {
    deleteCookie(c, USER_COOKIE, { path: '/' })
    return { status: 403, error: 'Akun Anda sedang diblokir oleh admin.', profile: null }
  }
  const currentVer = Math.max(1, Number(profile.token_version || 1))
  if (payload.version !== currentVer) {
    deleteCookie(c, USER_COOKIE, { path: '/' })
    return { status: 401, error: 'Sesi Anda telah berakhir karena perubahan keamanan akun. Silakan masuk kembali.', profile: null }
  }

  return { status: 200, error: null, profile, signals }
}

async function requireActiveUser(c, next) {
  const res = await resolveActiveUser(c)
  if (!res.profile) {
    return c.json({ error: res.error }, res.status)
  }
  c.set('authProfile', res.profile)
  c.set('authKey', res.profile.name_key)
  c.set('clientSignals', res.signals)
  await next()
}

async function optionalActiveUser(c, next) {
  const token = getCookie(c, USER_COOKIE)
  if (token) {
    const res = await resolveActiveUser(c)
    if (res.profile) {
      c.set('authProfile', res.profile)
      c.set('authKey', res.profile.name_key)
      c.set('clientSignals', res.signals)
      return next()
    }
  }
  c.set('authProfile', null)
  c.set('authKey', null)
  await next()
}

async function requireAdmin(c, next) {
  const secret = String(c.env.SESSION_SECRET || c.env.ADMIN_PASSWORD || '').trim()
  if (!secret) {
    return c.json({ error: 'Konfigurasi ADMIN_PASSWORD / SESSION_SECRET belum disetel.' }, 500)
  }
  const ok = await isValidAdminRequest(c)
  if (!ok) {
    return c.json({ error: 'Sesi admin tidak valid atau sudah berakhir.' }, 401)
  }
  await next()
}

async function checkRateLimit(db, bucketKey, maxHits, windowMs, consume = true) {
  const now = Date.now()
  const row = await db
    .prepare('SELECT count, window_start FROM rate_limits WHERE bucket_key = ?')
    .bind(bucketKey)
    .first()

  if (!row || now - Number(row.window_start || 0) >= windowMs) {
    if (consume) {
      await db
        .prepare('INSERT OR REPLACE INTO rate_limits (bucket_key, count, window_start, updated_at) VALUES (?, 1, ?, ?)')
        .bind(bucketKey, now, new Date(now).toISOString())
        .run()
    }
    return { allowed: true, retryAfterMin: 0 }
  }

  const count = Number(row.count || 0)
  if (count >= maxHits) {
    const retryAfterMin = Math.max(1, Math.ceil((Number(row.window_start) + windowMs - now) / 60000))
    return { allowed: false, retryAfterMin }
  }

  if (consume) {
    await db
      .prepare('UPDATE rate_limits SET count = count + 1, updated_at = ? WHERE bucket_key = ?')
      .bind(new Date(now).toISOString(), bucketKey)
      .run()
  }
  return { allowed: true, retryAfterMin: 0 }
}

async function clearRateLimit(db, bucketKey) {
  await db.prepare('DELETE FROM rate_limits WHERE bucket_key = ?').bind(bucketKey).run().catch(() => {})
}

async function pruneOldSystemRows(db) {
  const now = Date.now()
  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString()
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString()
  const twoHoursAgoMs = now - 2 * 60 * 60 * 1000
  const oneDayAgoMs = now - 24 * 60 * 60 * 1000

  await db
    .batch([
      db
        .prepare("DELETE FROM exam_sessions_server WHERE status = 'finished' AND COALESCE(updated_at, created_at) < ?")
        .bind(sevenDaysAgo),
      db
        .prepare("DELETE FROM exam_sessions_server WHERE status IN ('active', 'paused') AND COALESCE(updated_at, created_at) < ?")
        .bind(thirtyDaysAgo),
      db.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(twoHoursAgoMs),
      db.prepare('DELETE FROM password_resets WHERE expires_at < ? OR used = 1').bind(oneDayAgoMs),
    ])
    .catch(() => {})
}

function schedulePrune(c) {
  const task = pruneOldSystemRows(c.env.DB)
  if (c.executionCtx && typeof c.executionCtx.waitUntil === 'function') {
    c.executionCtx.waitUntil(task)
  }
}

function parseJsonSafe(str, fallback) {
  try {
    return JSON.parse(str)
  } catch {
    return fallback
  }
}

function hasActiveUnlimited(profile) {
  if (!profile?.unlimited_until) return false
  return new Date(profile.unlimited_until).getTime() > Date.now()
}

function mapAttemptSummary(row) {
  return {
    id: row.id,
    type: row.type,
    formasiId: row.formasi_id,
    formasiNama: row.formasi_nama,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    durationSec: row.duration_sec,
    scores: parseJsonSafe(row.scores_json, {}),
    total: row.total,
    maxSkor: row.max_skor,
    skala100: row.skala100,
    passed: Boolean(row.passed),
    answeredCount: row.answered_count,
    totalSoal: row.total_soal,
    correctCount: row.correct_count,
    perSub: parseJsonSafe(row.per_sub_json, {}),
  }
}

function mapFormasiRow(row) {
  return {
    id: row.id,
    nama: row.nama,
    jenjang: row.jenjang,
    rumpun: row.rumpun || 'Teknologi Informasi & Digital',
    rumpunId: row.rumpun_id || 'rumpun-it',
    deskripsi: row.deskripsi,
    status: row.status,
    durasiMenit: row.durasi_menit,
    totalSoal: row.total_soal,
    maxSkor: row.max_skor,
    kuota: parseJsonSafe(row.kuota_json, {}),
    createdAt: row.created_at,
  }
}

async function getDonationSetting(db) {
  const row = await db.prepare("SELECT value_json FROM site_settings WHERE key = 'donation'").first()
  const fallback = {
    enabled: false,
    title: 'Dukung Pengembangan Simulasi CAT CPNS',
    description: 'Dukungan sukarela membantu pengembangan bank soal dan pemeliharaan server.',
    qrisImage: '',
    ctaLabel: '',
    ctaUrl: '',
    accounts: [],
  }
  if (!row?.value_json) return fallback
  return { ...fallback, ...parseJsonSafe(row.value_json, {}) }
}

async function getPaymentSetting(db, secret = '') {
  const row = await db.prepare("SELECT value_json FROM site_settings WHERE key = 'payment'").first()
  if (!row?.value_json) return structuredClone(DEFAULT_PAYMENT_CONFIG)
  const parsed = parseJsonSafe(row.value_json, {})
  // Otomatis migrasi jika masih memakai skema lama yang punya unlimitedDays > 0
  const rawPkgs = Array.isArray(parsed.packages) ? parsed.packages : []
  const hasLegacyUnlimited = rawPkgs.some((p) => Number(p?.unlimitedDays || 0) > 0)
  const cleanPackages =
    rawPkgs.length && !hasLegacyUnlimited
      ? rawPkgs.map((p, idx) => ({
          id: String(p.id || `pack_${idx + 1}`),
          name: String(p.name || 'Paket Tiket'),
          price: Math.max(1000, Number(p.price || 2000)),
          tickets: Math.max(1, Number(p.tickets || 1)),
          badge: String(p.badge || ''),
        }))
      : structuredClone(DEFAULT_PAYMENT_CONFIG.packages)

  const mode = ['qris_dynamic', 'midtrans_sandbox', 'midtrans_live'].includes(parsed.mode)
    ? parsed.mode
    : 'midtrans_sandbox'

  const decryptedServerKey = secret
    ? await decryptSecret(parsed.midtransServerKey, secret)
    : String(parsed.midtransServerKey || '')
  const decryptedQrisToken = secret
    ? await decryptSecret(parsed.qrisWebhookToken, secret)
    : String(parsed.qrisWebhookToken || '')
  const qrisStaticPayload = String(parsed.qrisStaticPayload || '').trim()
  const qrisParsed = qrisStaticPayload ? parseQrisInfo(qrisStaticPayload) : null

  return {
    ...DEFAULT_PAYMENT_CONFIG,
    ...parsed,
    mode,
    packages: cleanPackages,
    midtransMerchantId: String(parsed.midtransMerchantId || ''),
    midtransClientKey: String(parsed.midtransClientKey || ''),
    midtransServerKey: decryptedServerKey,
    qrisStaticPayload,
    qrisMerchantName: String(parsed.qrisMerchantName || qrisParsed?.merchantName || '').trim(),
    qrisMerchantCity: String(parsed.qrisMerchantCity || qrisParsed?.merchantCity || '').trim(),
    qrisWebhookToken: decryptedQrisToken,
    whatsappConfirm: String(parsed.whatsappConfirm || ''),
  }
}

async function getQrisNotifyHistory(db) {
  const row = await db.prepare("SELECT value_json FROM site_settings WHERE key = 'qris_last_notify'").first()
  const parsed = parseJsonSafe(row?.value_json, null)
  if (!parsed) return { latest: null, logs: [] }
  if (Array.isArray(parsed.logs)) {
    return { latest: parsed.latest || parsed.logs[0] || null, logs: parsed.logs.slice(0, 15) }
  }
  return { latest: parsed, logs: [parsed] }
}

async function saveQrisLastNotify(db, info) {
  const prev = await getQrisNotifyHistory(db).catch(() => ({ latest: null, logs: [] }))
  const logs = [info, ...(prev.logs || [])].slice(0, 15)
  await db
    .prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('qris_last_notify', ?, ?)")
    .bind(JSON.stringify({ latest: info, logs }), new Date().toISOString())
    .run()
    .catch(() => {})
}

function getMidtransServerKey(c, payment) {
  return String(payment?.midtransServerKey || c.env.MIDTRANS_SERVER_KEY || '').trim()
}

function clampReferralPct(val, fallback = REFERRAL_PARTNER_PCT) {
  const num = Number(val)
  if (!Number.isFinite(num)) return fallback
  return Math.min(95, Math.max(1, Math.round(num * 10) / 10))
}

async function getReferralSettings(db, secret = '') {
  const row = await db.prepare("SELECT value_json FROM site_settings WHERE key = 'referral'").first()
  const parsed = parseJsonSafe(row?.value_json, {})
  const partnerPct = clampReferralPct(parsed?.partnerPct, REFERRAL_PARTNER_PCT)
  const platformPct = Math.round((100 - partnerPct) * 10) / 10
  const notifyEmail = String(parsed?.notifyEmail || DEFAULT_WITHDRAW_NOTIFY_EMAIL).trim() || DEFAULT_WITHDRAW_NOTIFY_EMAIL
  const emailProvider = parsed?.emailProvider === 'brevo' ? 'brevo' : 'resend'
  const emailApiKey = secret
    ? await decryptSecret(parsed?.emailApiKey, secret)
    : String(parsed?.emailApiKey || '').trim()
  const emailFrom = String(parsed?.emailFrom || '').trim()
  return { partnerPct, platformPct, notifyEmail, emailProvider, emailApiKey, emailFrom }
}

const QUESTION_COUNTS_CACHE_KEY = 'question_counts_cache'
let _memQuestionCounts = null // { data, exp }
let _memPublicMeta = null // { data, exp }
let _memSkdPool = null // { data: mappedQ[], exp }
const _memSkbPools = new Map() // formasiId -> { data: mappedQ[], exp }
const SKB_POOL_CACHE_MAX = 25

function clearPublicMetaMemoryCache() {
  _memPublicMeta = null
}

async function invalidateQuestionCountsCache(db) {
  _memQuestionCounts = null
  _memPublicMeta = null
  _memSkdPool = null
  _memSkbPools.clear()
  try {
    await db.prepare('DELETE FROM site_settings WHERE key = ?').bind(QUESTION_COUNTS_CACHE_KEY).run()
  } catch {
    // ignore cache clear error
  }
}

function mapPoolQuestionRow(r) {
  return {
    id: r.id,
    kategori: r.kategori,
    subkategori: r.subkategori,
    soal: r.soal,
    gambar: r.gambar,
    opsi: parseJsonSafe(r.opsi_json, []),
  }
}

async function getSkdQuestionPoolCached(db) {
  const now = Date.now()
  if (_memSkdPool && _memSkdPool.exp > now) return _memSkdPool.data
  const qRes = await db
    .prepare("SELECT id, kategori, subkategori, soal, gambar, opsi_json FROM questions WHERE kategori IN ('TWK','TIU','TKP') ORDER BY id ASC")
    .all()
  const mapped = (qRes.results || []).map(mapPoolQuestionRow)
  _memSkdPool = { data: mapped, exp: now + 10 * 60 * 1000 }
  return mapped
}

async function getSkbQuestionPoolCached(db, formasiId) {
  const now = Date.now()
  const hit = _memSkbPools.get(formasiId)
  if (hit && hit.exp > now) return hit.data
  const qRes = await db
    .prepare("SELECT id, kategori, subkategori, soal, gambar, opsi_json FROM questions WHERE kategori = 'SKB' AND formasi_id = ? ORDER BY id ASC")
    .bind(formasiId)
    .all()
  const mapped = (qRes.results || []).map(mapPoolQuestionRow)
  if (_memSkbPools.size >= SKB_POOL_CACHE_MAX) {
    const oldest = _memSkbPools.keys().next().value
    if (oldest !== undefined) _memSkbPools.delete(oldest)
  }
  _memSkbPools.set(formasiId, { data: mapped, exp: now + 10 * 60 * 1000 })
  return mapped
}

async function getQuestionCountsCached(db) {
  const now = Date.now()
  if (_memQuestionCounts && _memQuestionCounts.exp > now) {
    return _memQuestionCounts.data
  }
  const cachedRow = await db
    .prepare('SELECT value_json FROM site_settings WHERE key = ?')
    .bind(QUESTION_COUNTS_CACHE_KEY)
    .first()
  if (cachedRow?.value_json) {
    const parsed = parseJsonSafe(cachedRow.value_json, null)
    if (parsed && typeof parsed.totalQuestions === 'number' && parsed.perCategory && parsed.perFormasi) {
      _memQuestionCounts = { data: parsed, exp: now + 5 * 60 * 1000 }
      return parsed
    }
  }

  // Hitung sekali saat cache kosong/invalid lalu simpan di site_settings agar tidak full-scan 6.260+ baris per request
  const [catRows, formasiCounts] = await Promise.all([
    db.prepare('SELECT kategori, COUNT(*) AS cnt FROM questions GROUP BY kategori').all(),
    db.prepare("SELECT formasi_id, COUNT(*) AS cnt FROM questions WHERE kategori = 'SKB' GROUP BY formasi_id").all(),
  ])
  const perCategory = {}
  let totalQuestions = 0
  for (const r of catRows.results || []) {
    perCategory[r.kategori] = Number(r.cnt)
    totalQuestions += Number(r.cnt)
  }
  const perFormasi = {}
  for (const r of formasiCounts.results || []) {
    if (r.formasi_id) perFormasi[r.formasi_id] = Number(r.cnt)
  }
  const payload = { totalQuestions, perCategory, perFormasi, updatedAt: new Date().toISOString() }
  await db
    .prepare('INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?)')
    .bind(QUESTION_COUNTS_CACHE_KEY, JSON.stringify(payload), payload.updatedAt)
    .run()
    .catch(() => {})
  _memQuestionCounts = { data: payload, exp: now + 5 * 60 * 1000 }
  return payload
}

function normalizeDanaNumber(raw) {
  let digits = String(raw || '').replace(/[^0-9]/g, '')
  if (digits.startsWith('628')) digits = '0' + digits.slice(2)
  else if (digits.startsWith('8') && digits.length >= 9) digits = '0' + digits
  return digits
}

function isValidDanaNumber(digits) {
  return /^08[0-9]{8,13}$/.test(digits)
}

async function computePartnerBalance(db, profileKey) {
  const [commRow, wdRow] = await Promise.all([
    db
      .prepare('SELECT COALESCE(SUM(commission_amount), 0) AS total_comm FROM referral_commissions WHERE referrer_key = ?')
      .bind(profileKey)
      .first(),
    db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN status = 'sukses' THEN amount ELSE 0 END), 0) AS wd_sukses,
          COALESCE(SUM(CASE WHEN status = 'proses' THEN amount ELSE 0 END), 0) AS wd_proses
         FROM referral_withdrawals
         WHERE profile_key = ?`
      )
      .bind(profileKey)
      .first(),
  ])
  const totalCommission = Number(commRow?.total_comm || 0)
  const withdrawnSuccess = Number(wdRow?.wd_sukses || 0)
  const withdrawnPending = Number(wdRow?.wd_proses || 0)
  const currentBalance = Math.max(0, totalCommission - withdrawnSuccess)
  const availableToWithdraw = Math.max(0, totalCommission - withdrawnSuccess - withdrawnPending)
  return {
    totalCommission,
    withdrawnSuccess,
    withdrawnPending,
    currentBalance,
    availableToWithdraw,
  }
}

async function sendWithdrawEmailNotification(c, refSettings, payload) {
  const toEmail = String(refSettings?.notifyEmail || DEFAULT_WITHDRAW_NOTIFY_EMAIL).trim()
  const provider = refSettings?.emailProvider === 'brevo' ? 'brevo' : 'resend'
  const apiKey =
    String(refSettings?.emailApiKey || '').trim() ||
    (provider === 'brevo' ? String(c.env.BREVO_API_KEY || '').trim() : String(c.env.RESEND_API_KEY || '').trim())

  if (!apiKey) {
    return {
      sent: false,
      error: `API Key ${provider === 'brevo' ? 'Brevo' : 'Resend'} belum diisi di Panel Admin (permintaan tetap tersimpan di database).`,
    }
  }

  const origin = new URL(c.req.url).origin
  const adminPath = String(c.env.ADMIN_PATH || '').trim()
  const adminUrl = adminPath ? `${origin}/${adminPath}` : origin
  const rpAmount = `Rp ${Number(payload.amount || 0).toLocaleString('id-ID')}`
  const isTest = Boolean(payload.isTest)
  const subject = isTest
    ? `[Tes Notifikasi] Email Withdraw DANA SiapCAT Terhubung`
    : `[Withdraw DANA] ${payload.profileName} mengajukan penarikan ${rpAmount}`

  const textBody = isTest
    ? `Halo Admin,\n\nIni adalah email pengujian notifikasi Withdraw DANA dari SiapCAT.\nEmail tujuan: ${toEmail}\nStatus: Terhubung dengan baik!\n\nPanel Admin: ${adminUrl}`
    : [
        `Halo Admin,`,
        ``,
        `Ada permintaan penarikan (Withdraw) saldo referral baru:`,
        `- ID Pengajuan : ${payload.id}`,
        `- Nama Mitra   : ${payload.profileName} (${payload.profileEmail || payload.profileKey})`,
        `- Metode       : DANA`,
        `- Nomor DANA   : ${payload.danaNumber}`,
        `- Atas Nama    : ${payload.danaName}`,
        `- Nominal      : ${rpAmount}`,
        `- Status       : PROSES`,
        `- Waktu        : ${payload.createdAt}`,
        ``,
        `Silakan transfer ke nomor DANA di atas, lalu ubah status pengajuan menjadi SUKSES di Panel Admin agar saldo mitra otomatis berkurang:`,
        adminUrl,
      ].join('\n')

  const htmlBody = isTest
    ? `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:20px;background:#0f172a;color:#f8fafc;border-radius:12px;">
        <h2 style="color:#38bdf8;margin-top:0;">Tes Notifikasi Email Withdraw DANA</h2>
        <p style="color:#cbd5e1;">Konfigurasi email notifikasi ke <strong>${escapeHtml(toEmail)}</strong> sudah aktif dan berfungsi dengan baik.</p>
        <p style="margin-top:16px;"><a href="${escapeHtml(adminUrl)}" style="display:inline-block;padding:10px 18px;background:#10b981;color:#020617;font-weight:bold;text-decoration:none;border-radius:8px;">Buka Panel Admin</a></p>
      </div>`
    : `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0f172a;color:#f8fafc;border-radius:14px;border:1px solid #334155;">
        <div style="font-size:12px;color:#38bdf8;font-weight:bold;text-transform:uppercase;letter-spacing:1px;">Notifikasi Withdraw Referral · Khusus DANA</div>
        <h2 style="margin:8px 0 16px;color:#ffffff;">Permintaan Penarikan ${escapeHtml(rpAmount)}</h2>
        <table style="width:100%;border-collapse:collapse;font-size:14px;background:#1e293b;border-radius:10px;overflow:hidden;">
          <tr><td style="padding:10px 14px;color:#94a3b8;border-bottom:1px solid #334155;">Nama Mitra</td><td style="padding:10px 14px;font-weight:bold;color:#f8fafc;border-bottom:1px solid #334155;">${escapeHtml(payload.profileName)}</td></tr>
          <tr><td style="padding:10px 14px;color:#94a3b8;border-bottom:1px solid #334155;">Email Mitra</td><td style="padding:10px 14px;color:#e2e8f0;border-bottom:1px solid #334155;">${escapeHtml(payload.profileEmail || '-')}</td></tr>
          <tr><td style="padding:10px 14px;color:#94a3b8;border-bottom:1px solid #334155;">Metode</td><td style="padding:10px 14px;font-weight:bold;color:#38bdf8;border-bottom:1px solid #334155;">DANA</td></tr>
          <tr><td style="padding:10px 14px;color:#94a3b8;border-bottom:1px solid #334155;">Nomor DANA</td><td style="padding:10px 14px;font-weight:bold;font-size:16px;color:#34d399;border-bottom:1px solid #334155;">${escapeHtml(payload.danaNumber)}</td></tr>
          <tr><td style="padding:10px 14px;color:#94a3b8;border-bottom:1px solid #334155;">Atas Nama DANA</td><td style="padding:10px 14px;font-weight:bold;color:#f8fafc;border-bottom:1px solid #334155;">${escapeHtml(payload.danaName)}</td></tr>
          <tr><td style="padding:10px 14px;color:#94a3b8;border-bottom:1px solid #334155;">Nominal Tarik</td><td style="padding:10px 14px;font-weight:bold;font-size:16px;color:#fbbf24;border-bottom:1px solid #334155;">${escapeHtml(rpAmount)}</td></tr>
          <tr><td style="padding:10px 14px;color:#94a3b8;">ID Pengajuan</td><td style="padding:10px 14px;font-family:monospace;color:#cbd5e1;">${escapeHtml(payload.id)}</td></tr>
        </table>
        <p style="font-size:13px;color:#cbd5e1;line-height:1.6;margin-top:16px;">
          Setelah Anda transfer melalui <strong>DANA</strong>, ubah status pengajuan menjadi <strong>Sukses</strong> di Panel Admin agar saldo komisi di akun mitra otomatis berkurang.
        </p>
        <p style="margin-top:18px;">
          <a href="${escapeHtml(adminUrl)}" style="display:inline-block;padding:11px 20px;background:#10b981;color:#020617;font-weight:bold;text-decoration:none;border-radius:10px;">Kelola Withdraw di Panel Admin</a>
        </p>
      </div>`

  try {
    if (provider === 'brevo') {
      const fromEmail = refSettings.emailFrom || toEmail
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-key': apiKey,
        },
        body: JSON.stringify({
          sender: { name: 'SiapCAT', email: fromEmail },
          to: [{ email: toEmail }],
          subject,
          htmlContent: htmlBody,
          textContent: textBody,
        }),
      })
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '')
        return { sent: false, error: `Brevo HTTP ${resp.status}: ${errText.slice(0, 140)}` }
      }
      return { sent: true, error: '' }
    }

    // Default: Resend API (gratis 3.000/bln, bisa kirim ke email pemilik akun tanpa custom domain)
    const fromHeader = refSettings.emailFrom || 'SiapCAT <onboarding@resend.dev>'
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: fromHeader,
        to: [toEmail],
        subject,
        html: htmlBody,
        text: textBody,
      }),
    })
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '')
      return { sent: false, error: `Resend HTTP ${resp.status}: ${errText.slice(0, 140)}` }
    }
    return { sent: true, error: '' }
  } catch (err) {
    return { sent: false, error: String(err?.message || 'Gagal menghubungi layanan email.') }
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const SUPPORT_CATEGORIES = [
  'Bug Sistem',
  'Masalah Akun & Login',
  'Request Formasi SKB',
  'Pembayaran & Tiket',
  'Referral & Withdraw DANA',
  'Saran & Lainnya',
]

const MAX_SUPPORT_IMG_BYTES = 2 * 1024 * 1024 // 2 MB

/**
 * Validasi ketat lampiran gambar KHUSUS JPG / PNG berdasarkan MIME + Magic Bytes biner
 * (menolak SVG, HTML, WebP, GIF, PDF, atau file berbahaya yang diubah ekstensinya).
 */
function validateStrictJpgPngAttachment(att) {
  if (!att) return { ok: true, value: null }
  if (typeof att !== 'object') return { ok: false, error: 'Format lampiran tidak valid.' }

  const mime = String(att.mimeType || '').toLowerCase().trim()
  if (mime !== 'image/jpeg' && mime !== 'image/png') {
    return { ok: false, error: 'Lampiran hanya diperbolehkan berformat JPG atau PNG.' }
  }

  let rawBase64 = String(att.base64 || '').trim()
  const prefixMatch = rawBase64.match(/^data:image\/(jpeg|jpg|png);base64,(.+)$/i)
  if (prefixMatch) rawBase64 = prefixMatch[2]
  rawBase64 = rawBase64.replace(/\s+/g, '')

  if (!rawBase64 || !/^[A-Za-z0-9+/=]+$/.test(rawBase64)) {
    return { ok: false, error: 'Data gambar lampiran tidak valid.' }
  }

  // Cek estimasi ukuran sebelum decode
  const estimatedBytes = Math.floor((rawBase64.length * 3) / 4)
  if (estimatedBytes > MAX_SUPPORT_IMG_BYTES + 4096) {
    return { ok: false, error: 'Ukuran gambar maksimal 2 MB.' }
  }

  let binaryStr
  try {
    binaryStr = atob(rawBase64)
  } catch {
    return { ok: false, error: 'Gagal memproses data base64 gambar.' }
  }

  if (binaryStr.length < 12 || binaryStr.length > MAX_SUPPORT_IMG_BYTES) {
    return { ok: false, error: 'Ukuran gambar harus antara 12 byte hingga 2 MB.' }
  }

  const b = new Uint8Array(Math.min(16, binaryStr.length))
  for (let i = 0; i < b.length; i++) b[i] = binaryStr.charCodeAt(i)

  const isJpegMagic = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  const isPngMagic =
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a

  if (!isJpegMagic && !isPngMagic) {
    return {
      ok: false,
      error: 'File ditolak demi keamanan: isi biner bukan gambar JPG atau PNG asli.',
    }
  }

  const verifiedExt = isPngMagic ? 'png' : 'jpg'
  const verifiedMime = isPngMagic ? 'image/png' : 'image/jpeg'
  const baseName = String(att.filename || 'lampiran')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 40) || 'lampiran'

  return {
    ok: true,
    value: {
      filename: `${baseName}.${verifiedExt}`,
      mimeType: verifiedMime,
      base64: rawBase64,
      sizeBytes: binaryStr.length,
    },
  }
}

async function sendSupportEmailNotification(c, refSettings, ticket, attachment) {
  const toEmail = String(refSettings?.notifyEmail || DEFAULT_WITHDRAW_NOTIFY_EMAIL).trim()
  const provider = refSettings?.emailProvider === 'brevo' ? 'brevo' : 'resend'
  const apiKey =
    String(refSettings?.emailApiKey || '').trim() ||
    (provider === 'brevo' ? String(c.env.BREVO_API_KEY || '').trim() : String(c.env.RESEND_API_KEY || '').trim())

  if (!apiKey) {
    return {
      sent: false,
      error: `API Key ${provider === 'brevo' ? 'Brevo' : 'Resend'} belum diisi di Panel Admin.`,
    }
  }

  const subject = `[Dukungan · ${ticket.category}] ${ticket.subject}`
  const textBody = [
    `Pesan Dukungan / Kontak Baru — SiapCAT`,
    ``,
    `ID Tiket  : ${ticket.id}`,
    `Kategori  : ${ticket.category}`,
    `Pengirim  : ${ticket.senderName} (${ticket.senderEmail})`,
    `Akun Login: ${ticket.profileKey || 'Tamu (Belum Login)'}`,
    `Subjek    : ${ticket.subject}`,
    `Lampiran  : ${attachment ? `${attachment.filename} (${Math.round(attachment.sizeBytes / 1024)} KB)` : 'Tidak ada'}`,
    `Waktu     : ${ticket.createdAt}`,
    ``,
    `--- ISI PESAN ---`,
    ticket.message,
  ].join('\n')

  const htmlBody = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#0f172a;color:#f8fafc;border-radius:14px;border:1px solid #334155;">
    <div style="font-size:12px;color:#38bdf8;font-weight:bold;text-transform:uppercase;letter-spacing:1px;">Form Dukungan &amp; Kontak · ${escapeHtml(ticket.category)}</div>
    <h2 style="margin:8px 0 16px;color:#ffffff;">${escapeHtml(ticket.subject)}</h2>
    <table style="width:100%;border-collapse:collapse;font-size:13px;background:#1e293b;border-radius:10px;overflow:hidden;">
      <tr><td style="padding:9px 14px;color:#94a3b8;border-bottom:1px solid #334155;width:130px;">ID Tiket</td><td style="padding:9px 14px;font-family:monospace;color:#cbd5e1;border-bottom:1px solid #334155;">${escapeHtml(ticket.id)}</td></tr>
      <tr><td style="padding:9px 14px;color:#94a3b8;border-bottom:1px solid #334155;">Pengirim</td><td style="padding:9px 14px;font-weight:bold;color:#f8fafc;border-bottom:1px solid #334155;">${escapeHtml(ticket.senderName)}</td></tr>
      <tr><td style="padding:9px 14px;color:#94a3b8;border-bottom:1px solid #334155;">Email Balasan</td><td style="padding:9px 14px;color:#38bdf8;border-bottom:1px solid #334155;">${escapeHtml(ticket.senderEmail)}</td></tr>
      <tr><td style="padding:9px 14px;color:#94a3b8;border-bottom:1px solid #334155;">Akun Login</td><td style="padding:9px 14px;color:#e2e8f0;border-bottom:1px solid #334155;">${escapeHtml(ticket.profileKey || 'Tamu (Belum Login)')}</td></tr>
      <tr><td style="padding:9px 14px;color:#94a3b8;">Lampiran</td><td style="padding:9px 14px;color:#34d399;">${attachment ? `${escapeHtml(attachment.filename)} (${Math.round(attachment.sizeBytes / 1024)} KB)` : 'Tidak ada'}</td></tr>
    </table>
    <div style="margin-top:16px;padding:16px;background:#1e293b;border-radius:10px;border:1px solid #334155;font-size:14px;line-height:1.65;color:#f1f5f9;white-space:pre-line;">${escapeHtml(ticket.message)}</div>
    <p style="margin-top:14px;font-size:12px;color:#94a3b8;">Anda dapat langsung membalas email ini (Reply) untuk menghubungi <strong>${escapeHtml(ticket.senderEmail)}</strong>.</p>
  </div>`

  try {
    if (provider === 'brevo') {
      const fromEmail = refSettings.emailFrom || toEmail
      const bodyPayload = {
        sender: { name: 'SiapCAT', email: fromEmail },
        to: [{ email: toEmail }],
        replyTo: { email: ticket.senderEmail, name: ticket.senderName },
        subject,
        htmlContent: htmlBody,
        textContent: textBody,
      }
      if (attachment) {
        bodyPayload.attachment = [{ name: attachment.filename, content: attachment.base64 }]
      }
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'api-key': apiKey },
        body: JSON.stringify(bodyPayload),
      })
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '')
        return { sent: false, error: `Brevo HTTP ${resp.status}: ${errText.slice(0, 140)}` }
      }
      return { sent: true, error: '' }
    }

    const fromHeader = refSettings.emailFrom || 'SiapCAT <onboarding@resend.dev>'
    const bodyPayload = {
      from: fromHeader,
      to: [toEmail],
      reply_to: ticket.senderEmail,
      subject,
      html: htmlBody,
      text: textBody,
    }
    if (attachment) {
      bodyPayload.attachments = [{ filename: attachment.filename, content: attachment.base64 }]
    }
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(bodyPayload),
    })
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '')
      return { sent: false, error: `Resend HTTP ${resp.status}: ${errText.slice(0, 140)}` }
    }
    return { sent: true, error: '' }
  } catch (err) {
    return { sent: false, error: String(err?.message || 'Gagal menghubungi layanan email.') }
  }
}

function maskSecret(str) {
  const s = String(str || '').trim()
  if (!s) return ''
  if (s.length <= 10) return '••••' + s.slice(-3)
  return s.slice(0, 8) + '••••' + s.slice(-4)
}

function generateReferralCode(nameKey) {
  const prefix = String(nameKey || 'CPNS')
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase()
    .slice(0, 5)
    .padEnd(4, 'X')
  return `${prefix}${randomHex(2).toUpperCase()}`
}

/**
 * Pengurangan tiket secara ATOMIK di D1 + pencatatan audit ledger (anti double-spend & anti curang).
 */
async function consumeTicketsAtomic(db, profileKey, cost, reason, refId = null) {
  const safeCost = Math.max(1, Math.floor(Number(cost || 1)))
  const upd = await db
    .prepare('UPDATE profiles SET tickets = tickets - ? WHERE name_key = ? AND tickets >= ?')
    .bind(safeCost, profileKey, safeCost)
    .run()

  if (!upd.meta || Number(upd.meta.changes || 0) !== 1) {
    return { ok: false, balance: null }
  }

  const row = await db.prepare('SELECT tickets FROM profiles WHERE name_key = ?').bind(profileKey).first()
  const balance = Number(row?.tickets || 0)
  await db
    .prepare(
      'INSERT INTO ticket_ledger (id, profile_key, delta, balance_after, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(
      `ldg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      profileKey,
      -safeCost,
      balance,
      String(reason || 'Pemakaian tiket'),
      refId,
      new Date().toISOString()
    )
    .run()

  return { ok: true, balance }
}

/**
 * Penambahan tiket ke D1 + pencatatan audit ledger.
 */
async function addTicketsLedger(db, profileKey, amount, reason, refId = null) {
  const safeAmt = Math.max(1, Math.floor(Number(amount || 1)))
  await db
    .prepare('UPDATE profiles SET tickets = tickets + ? WHERE name_key = ?')
    .bind(safeAmt, profileKey)
    .run()

  const row = await db.prepare('SELECT tickets FROM profiles WHERE name_key = ?').bind(profileKey).first()
  const balance = Number(row?.tickets || 0)
  await db
    .prepare(
      'INSERT INTO ticket_ledger (id, profile_key, delta, balance_after, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(
      `ldg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      profileKey,
      safeAmt,
      balance,
      String(reason || 'Penambahan tiket'),
      refId,
      new Date().toISOString()
    )
    .run()

  return { balance }
}

async function buildProfilePayload(db, profileRow) {
  const nowMs = Date.now()
  const [attemptsRes, pendingRes] = await Promise.all([
    db
      .prepare(
        'SELECT id, type, formasi_id, formasi_nama, started_at, finished_at, duration_sec, scores_json, total, max_skor, skala100, passed, answered_count, total_soal, correct_count, per_sub_json FROM attempts WHERE profile_key = ? ORDER BY finished_at ASC'
      )
      .bind(profileRow.name_key)
      .all(),
    db
      .prepare(
        `SELECT id, type, formasi_id, formasi_nama, full_items_json, free_count, unlocked, ticket_cost, is_timed, duration_sec, remaining_sec, elapsed_sec, ends_at, answers_json, current_idx, status, started_at, created_at, updated_at
         FROM exam_sessions_server
         WHERE profile_key = ? AND status IN ('active', 'paused')
         ORDER BY CASE WHEN ticket_cost > 0 THEN 0 ELSE 1 END ASC, COALESCE(updated_at, created_at) DESC
         LIMIT 20`
      )
      .bind(profileRow.name_key)
      .all(),
  ])

  const pendingSessions = (pendingRes.results || []).map((r) => {
    const items = parseJsonSafe(r.full_items_json, [])
    const answers = parseJsonSafe(r.answers_json, {})
    const isTimed = Boolean(r.is_timed)
    const storedRemaining = Number(r.remaining_sec ?? r.duration_sec ?? 0)
    const remainingSec =
      isTimed && r.status === 'active' && Number(r.ends_at || 0) > 0
        ? Math.max(0, Math.min(storedRemaining, Math.ceil((Number(r.ends_at) - nowMs) / 1000)))
        : storedRemaining
    return {
      id: r.id,
      type: r.type,
      formasiId: r.formasi_id || null,
      formasiNama: r.formasi_nama || null,
      isTimed,
      durationSec: Number(r.duration_sec || 0),
      remainingSec,
      expired: Boolean(isTimed && remainingSec <= 0),
      elapsedSec: Number(r.elapsed_sec || 0),
      answeredCount: Object.keys(answers || {}).length,
      totalSoal: items.length,
      current: Number(r.current_idx || 0),
      unlocked: Number(r.unlocked) === 1,
      freeCount: Number(r.free_count || 10),
      ticketCost: Number(r.ticket_cost || getTicketCost(r.type)),
      status: r.status || 'paused',
      startedAt: r.started_at,
      updatedAt: r.updated_at || r.created_at,
    }
  })

  const isUnlimited = hasActiveUnlimited(profileRow)
  const isPremium = Boolean(profileRow.is_vip_buyer) || isUnlimited || Number(profileRow.tickets || 0) > 0
  const refSettings = await getReferralSettings(db)
  const customRefPct =
    profileRow.referral_pct !== null && profileRow.referral_pct !== undefined
      ? clampReferralPct(profileRow.referral_pct, refSettings.partnerPct)
      : null
  const effectiveRefPct = customRefPct ?? refSettings.partnerPct

  return {
    key: profileRow.name_key,
    name: profileRow.display_name,
    email: profileRow.email || null,
    tickets: Number(profileRow.tickets || 0),
    isVipBuyer: Boolean(profileRow.is_vip_buyer),
    isUnlimited,
    unlimitedUntil: profileRow.unlimited_until || null,
    isPremium,
    referralEnabled: Boolean(profileRow.referral_enabled),
    referralCode: profileRow.referral_code || null,
    referralPct: customRefPct,
    effectiveReferralPct: effectiveRefPct,
    referredBy: profileRow.referred_by || null,
    createdAt: profileRow.created_at,
    attempts: (attemptsRes.results || []).map(mapAttemptSummary),
    pendingSessions,
  }
}

/**
 * Pelunasan order + penambahan tiket + audit ledger + komisi referral secara 100% ATOMIK dalam 1 transaksi db.batch().
 * Dilindungi pengecekan status pada setiap statement serta partial unique index idx_ticket_ledger_order_credit
 * agar mustahil terjadi double-credit maupun partial-commit (status paid tanpa tiket masuk).
 * Opsi allowCancelledRecovery HANYA digunakan oleh konfirmasi resmi Midtrans (webhook SHA-512 / Status API)
 * agar uang user yang terlanjur terbayar setelah cancel/auto-expire tidak hangus.
 */
async function settleOrderAtomic(db, order, { allowCancelledRecovery = false } = {}) {
  const buyer = await db
    .prepare('SELECT name_key, display_name, tickets, referred_by FROM profiles WHERE name_key = ?')
    .bind(order.profile_key)
    .first()
  if (!buyer) return { settled: false, reason: 'buyer_not_found' }

  const grantTickets = Math.max(0, Math.floor(Number(order.tickets_grant || 0)))
  const now = new Date().toISOString()
  const statusCond = allowCancelledRecovery ? "status IN ('pending', 'cancelled')" : "status = 'pending'"
  const orderAliasStatusCond = allowCancelledRecovery ? "o.status IN ('pending', 'cancelled')" : "o.status = 'pending'"
  const stmts = []

  // 1. Catat ledger kredit tiket (dilindungi UNIQUE index per order_id & syarat status order belum paid)
  if (grantTickets > 0) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO ticket_ledger (id, profile_key, delta, balance_after, reason, ref_id, created_at)
           SELECT ?, o.profile_key, ?, p.tickets + ?, ?, o.id, ?
           FROM orders o
           JOIN profiles p ON p.name_key = o.profile_key
           WHERE o.id = ? AND ${orderAliasStatusCond}`
        )
        .bind(
          `ldg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          grantTickets,
          grantTickets,
          `Pembelian ${order.package_name}`,
          now,
          order.id
        )
    )
  }

  // 2. Tambah saldo tiket & tandai pembeli VIP hanya jika order masih berstatus layak dilunasi
  stmts.push(
    db
      .prepare(
        `UPDATE profiles
         SET tickets = tickets + ?, is_vip_buyer = 1
         WHERE name_key = ?
           AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND ${statusCond})`
      )
      .bind(grantTickets, order.profile_key, order.id)
  )

  // 3. Catat bagi hasil referral fleksibel hanya jika mitra aktif, tidak diblokir, dan bukan akun sendiri
  if (buyer.referred_by && buyer.referred_by !== buyer.name_key) {
    const [referrer, refSettings] = await Promise.all([
      db
        .prepare('SELECT name_key, referral_enabled, referral_pct, is_blocked FROM profiles WHERE name_key = ?')
        .bind(buyer.referred_by)
        .first(),
      getReferralSettings(db),
    ])

    if (
      referrer &&
      Boolean(referrer.referral_enabled) &&
      !Boolean(referrer.is_blocked) &&
      referrer.name_key !== buyer.name_key
    ) {
      const partnerPct =
        referrer.referral_pct !== null && referrer.referral_pct !== undefined
          ? clampReferralPct(referrer.referral_pct, refSettings.partnerPct)
          : refSettings.partnerPct
      const orderAmt = Math.max(0, Number(order.amount || order.total_pay || 0))
      const commissionAmount = Math.round((orderAmt * partnerPct) / 100)
      const platformAmount = Math.max(0, orderAmt - commissionAmount)

      stmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO referral_commissions (
              id, referrer_key, referred_key, referred_name, order_id, package_name,
              order_amount, commission_pct, commission_amount, platform_amount,
              payout_status, created_at
            )
            SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', ?
            WHERE EXISTS (SELECT 1 FROM orders WHERE id = ? AND ${statusCond})`
          )
          .bind(
            `com_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
            referrer.name_key,
            buyer.name_key,
            buyer.display_name,
            order.id,
            order.package_name,
            orderAmt,
            partnerPct,
            commissionAmount,
            platformAmount,
            now,
            order.id
          )
      )
    }
  }

  // 4. Ubah status order menjadi paid di akhir transaksi atomik
  stmts.push(
    db
      .prepare(`UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ? AND ${statusCond}`)
      .bind(now, order.id)
  )

  try {
    const results = await db.batch(stmts)
    const orderUpd = results[results.length - 1]
    const settled = Boolean(orderUpd?.meta && Number(orderUpd.meta.changes || 0) === 1)
    return { settled, paidAt: settled ? now : order.paid_at || null }
  } catch (err) {
    if (String(err?.message || '').toLowerCase().includes('unique')) {
      return { settled: false, duplicate: true }
    }
    throw err
  }
}

function isSafeHttpUrl(val) {
  const s = String(val || '').trim()
  if (!s) return true
  try {
    const u = new URL(s)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

function hasUnsafeSvgPayload(raw) {
  const s = String(raw || '')
  return /<\s*(script|foreignobject|iframe|object|embed)\b|javascript\s*:|\bon[a-z]+\s*=/i.test(s)
}

function isValidImageField(val) {
  if (val === null || val === undefined || val === '') return true
  if (typeof val !== 'string') return false
  if (val.length > 450_000) return false
  const trimmed = val.trim()
  if (trimmed.startsWith('<svg')) {
    return !hasUnsafeSvgPayload(trimmed)
  }
  if (trimmed.startsWith('data:image/svg+xml')) {
    try {
      const decoded = decodeURIComponent(trimmed)
      if (hasUnsafeSvgPayload(decoded)) return false
    } catch {
      return false
    }
    return !hasUnsafeSvgPayload(trimmed)
  }
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  )
}

async function sendPasswordResetEmail(c, refSettings, { email, name, resetUrl }) {
  const provider = refSettings?.emailProvider === 'brevo' ? 'brevo' : 'resend'
  const apiKey =
    String(refSettings?.emailApiKey || '').trim() ||
    (provider === 'brevo' ? String(c.env.BREVO_API_KEY || '').trim() : String(c.env.RESEND_API_KEY || '').trim())

  if (!apiKey) {
    return { sent: false, error: 'Layanan email belum dikonfigurasi oleh Admin.' }
  }

  const subject = 'Reset Password Akun — SiapCAT'
  const textBody = [
    `Halo ${name},`,
    '',
    'Kami menerima permintaan reset password untuk akun SiapCAT Anda.',
    'Klik tautan berikut dalam 15 menit untuk membuat password baru:',
    resetUrl,
    '',
    'Jika Anda tidak meminta reset password, abaikan email ini.',
  ].join('\n')

  const htmlBody = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0f172a;color:#f8fafc;border-radius:14px;border:1px solid #334155;">
    <div style="font-size:12px;color:#38bdf8;font-weight:bold;text-transform:uppercase;letter-spacing:1px;">Keamanan Akun · SiapCAT</div>
    <h2 style="margin:8px 0 14px;color:#ffffff;">Reset Password Akun Anda</h2>
    <p style="font-size:14px;color:#cbd5e1;line-height:1.6;">Halo <strong>${escapeHtml(name)}</strong>, klik tombol di bawah ini untuk mengatur password baru Anda. Tautan ini hanya berlaku selama <strong>15 menit</strong> dan hanya bisa digunakan 1 kali.</p>
    <p style="margin:22px 0;">
      <a href="${escapeHtml(resetUrl)}" style="display:inline-block;padding:12px 22px;background:#6366f1;color:#ffffff;font-weight:bold;text-decoration:none;border-radius:10px;">Atur Password Baru</a>
    </p>
    <p style="font-size:12px;color:#94a3b8;word-break:break-all;">Atau salin tautan: ${escapeHtml(resetUrl)}</p>
    <p style="font-size:12px;color:#64748b;margin-top:16px;">Jika Anda tidak meminta reset password, abaikan email ini.</p>
  </div>`

  try {
    if (provider === 'brevo') {
      const fromEmail = refSettings.emailFrom || refSettings.notifyEmail || DEFAULT_WITHDRAW_NOTIFY_EMAIL
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'api-key': apiKey },
        body: JSON.stringify({
          sender: { name: 'SiapCAT', email: fromEmail },
          to: [{ email }],
          subject,
          htmlContent: htmlBody,
          textContent: textBody,
        }),
      })
      if (!resp.ok) return { sent: false, error: `Brevo HTTP ${resp.status}` }
      return { sent: true, error: '' }
    }

    const fromHeader = refSettings.emailFrom || 'SiapCAT <onboarding@resend.dev>'
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        from: fromHeader,
        to: [email],
        subject,
        html: htmlBody,
        text: textBody,
      }),
    })
    if (!resp.ok) return { sent: false, error: `Resend HTTP ${resp.status}` }
    return { sent: true, error: '' }
  } catch (err) {
    return { sent: false, error: String(err?.message || 'Gagal mengirim email reset.') }
  }
}

/* ============================================================================
 * Security Headers, CSRF Origin Check & Error Handler Global (SEC-14)
 * ========================================================================== */

app.use('*', async (c, next) => {
  await next()
  c.header('X-Frame-Options', 'DENY')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  if (String(c.req.url || '').startsWith('https://')) {
    c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  if (c.req.path.startsWith('/api/')) {
    c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
  }
})

app.use('/api/*', async (c, next) => {
  const method = c.req.method.toUpperCase()
  const path = c.req.path
  if (['POST', 'PUT', 'PATCH'].includes(method)) {
    const contentLen = Number(c.req.header('content-length') || 0)
    const isAdminImport =
      path === '/api/admin/import' ||
      path === '/api/admin/cek-formasi/import/start' ||
      path === '/api/admin/cek-formasi/import/chunk' ||
      path === '/api/admin/cek-formasi/pelamar/bulk'
    const isAdminQuestion = path === '/api/admin/questions' || path.startsWith('/api/admin/questions/')
    const maxBytes = isAdminImport
      ? 12 * 1024 * 1024
      : isAdminQuestion
        ? 4 * 1024 * 1024
        : path === '/api/support'
          ? 3.5 * 1024 * 1024
          : 1024 * 1024
    if (Number.isFinite(contentLen) && contentLen > maxBytes) {
      return c.json({ error: 'Ukuran data permintaan terlalu besar.' }, 413)
    }
  }
  if (
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) &&
    path !== '/api/payments/webhook' &&
    path !== '/api/payments/qris-notify'
  ) {
    const reqOrigin = new URL(c.req.url).origin
    const originHeader = c.req.header('origin')
    const refererHeader = c.req.header('referer')
    if (originHeader) {
      let parsedOrigin = ''
      try {
        parsedOrigin = new URL(originHeader).origin
      } catch {
        parsedOrigin = ''
      }
      if (parsedOrigin !== reqOrigin) {
        return c.json({ error: 'Permintaan lintas-origin (CSRF) ditolak.' }, 403)
      }
    } else if (refererHeader) {
      let parsedRef = ''
      try {
        parsedRef = new URL(refererHeader).origin
      } catch {
        parsedRef = ''
      }
      if (!parsedRef || parsedRef !== reqOrigin) {
        return c.json({ error: 'Permintaan lintas-origin (CSRF) ditolak.' }, 403)
      }
    } else if (c.req.header('x-requested-with') !== 'SiapCAT') {
      return c.json({ error: 'Header asal permintaan tidak valid (CSRF).' }, 403)
    }
  }
  await next()
})

app.onError((err, c) => {
  if (err?.message === 'MISSING_SESSION_SECRET') {
    return c.json({ error: 'Konfigurasi SESSION_SECRET belum disetel di server produksi.' }, 500)
  }
  console.error(JSON.stringify({ level: 'error', message: err.message, path: c.req.path }))
  return c.json({ error: 'Terjadi kesalahan pada server.' }, 500)
})

/* ============================================================================
 * PUBLIC META
 * ========================================================================== */

app.get('/api/meta', async (c) => {
  const now = Date.now()
  if (_memPublicMeta && _memPublicMeta.exp > now) {
    c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
    return c.json(_memPublicMeta.data)
  }

  const db = c.env.DB
  const secret = getSessionSecret(c)
  const [qCounts, formasiRows, donation, payment, referralSettings, statsRow, pelamarRow] = await Promise.all([
    getQuestionCountsCached(db),
    db.prepare('SELECT * FROM formasi ORDER BY created_at ASC').all(),
    getDonationSetting(db),
    getPaymentSetting(db, secret),
    getReferralSettings(db, secret),
    db.prepare('SELECT (SELECT COUNT(*) FROM profiles) AS users, (SELECT COUNT(*) FROM attempts) AS attempts').first(),
    db
      .prepare(
        `SELECT
          COALESCE(SUM(pelamar), 0) AS total_pelamar,
          COALESCE(SUM(submit), 0) AS total_submit,
          MAX(tanggal) AS latest_date,
          COUNT(*) AS instansi_count
         FROM (
           SELECT instansi, pelamar, submit, tanggal,
                  ROW_NUMBER() OVER (PARTITION BY instansi ORDER BY tanggal DESC, jam DESC, updated_at DESC) AS rn
           FROM sscasn_pelamar
         )
         WHERE rn = 1`
      )
      .first()
      .catch(() => null),
  ])

  const { totalQuestions, perCategory, perFormasi } = qCounts

  const formasi = (formasiRows.results || []).map((row) => {
    const mapped = mapFormasiRow(row)
    const isComingSoon = mapped.status !== 'active'
    const ownCount = perFormasi[row.id] || 0
    const rumpunCount = mapped.rumpunId ? perFormasi[mapped.rumpunId] || 0 : 0
    return {
      ...mapped,
      ownQuestionCount: isComingSoon ? 0 : ownCount,
      rumpunQuestionCount: isComingSoon ? 0 : rumpunCount,
      questionCount: isComingSoon
        ? 0
        : ownCount >= mapped.totalSoal
          ? ownCount
          : ownCount + rumpunCount,
    }
  })

  const payload = {
    publicAuthEnabled: PUBLIC_AUTH_ENABLED,
    publicAuthNotice: PUBLIC_AUTH_DISABLED_MESSAGE,
    totalQuestions,
    perCategory,
    perFormasi,
    formasi,
    rumpunList: RUMPUN_LIST.map((r) => ({
      id: r.id,
      nama: r.nama,
      singkat: r.singkat,
      deskripsi: r.deskripsi,
      questionCount: perFormasi[r.id] || 0,
    })),
    totalUsers: Number(statsRow?.users || 0),
    totalAttempts: Number(statsRow?.attempts || 0),
    nationalApplicants:
      pelamarRow && Number(pelamarRow.total_pelamar || 0) > 0
        ? {
            totalPelamar: Number(pelamarRow.total_pelamar || 0),
            totalSubmit: Number(pelamarRow.total_submit || 0),
            latestDate: pelamarRow.latest_date || null,
            instansiCount: Number(pelamarRow.instansi_count || 0),
          }
        : null,
    referral: {
      partnerPct: referralSettings.partnerPct,
      platformPct: referralSettings.platformPct,
    },
    donation: donation.enabled
      ? { ...donation, qrisImage: '', hasQrisImage: Boolean(donation.qrisImage) }
      : { enabled: false },
    payment: {
      enabled: Boolean(payment.enabled),
      mode: payment.mode,
      freeQuestions: Number(payment.freeQuestions || 10),
      freeDrillLimit: FREE_DRILL_LIMIT,
      packages: payment.packages,
      ticketCosts: TICKET_COSTS,
      midtransClientKey: payment.midtransClientKey || '',
      hasMidtransReady: Boolean(getMidtransServerKey(c, payment)),
      qrisReady: Boolean(payment.qrisStaticPayload),
      qrisMerchantName: payment.qrisMerchantName || '',
      whatsappConfirm: payment.whatsappConfirm || '',
    },
  }

  _memPublicMeta = { data: payload, exp: now + 60 * 1000 }
  c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
  return c.json(payload)
})

app.get('/api/donation/qris', async (c) => {
  const donation = await getDonationSetting(c.env.DB)
  if (!donation.enabled || !donation.qrisImage) {
    return c.json({ qrisImage: '' })
  }
  c.header('Cache-Control', 'public, max-age=300, stale-while-revalidate=600')
  return c.json({ qrisImage: donation.qrisImage })
})

/* ============================================================================
 * AUTH PESERTA (EMAIL + PASSWORD + REFERRAL)
 * ========================================================================== */

app.post('/api/auth/register', async (c) => {
  if (!PUBLIC_AUTH_ENABLED) {
    return c.json({ error: PUBLIC_AUTH_DISABLED_MESSAGE, maintenance: true }, 503)
  }
  const signals = await getClientSignals(c, true)
  const db = c.env.DB

  const blocked = await findDeviceBlock(db, signals)
  if (blocked) {
    return c.json(
      { error: `Akses perangkat Anda telah diblokir oleh admin${blocked.reason ? ` (${blocked.reason})` : ''}.` },
      403
    )
  }

  // Cek rate limit registrasi tanpa langsung memotong kuota (hanya kurangi kuota jika pendaftaran benar-benar berhasil)
  const regBucket = `reg:${signals.rawIpHashForGuard}`
  const rl = await checkRateLimit(db, regBucket, 5, 60 * 60 * 1000, false)
  if (!rl.allowed) {
    return c.json(
      { error: `Terlalu banyak pendaftaran dari jaringan ini. Coba lagi dalam ${rl.retryAfterMin} menit.` },
      429
    )
  }

  const body = await c.req.json().catch(() => ({}))
  const name = String(body.name || '').trim().replace(/\s+/g, ' ')
  const email = normalizeEmail(body.email)
  const password = String(body.password || '')
  const refCode = String(body.refCode || '').trim().toUpperCase()

  if (name.length < 2 || name.length > 60) {
    return c.json({ error: 'Nama lengkap harus 2 hingga 60 karakter.' }, 400)
  }
  if (!isValidEmail(email)) {
    return c.json({ error: 'Format email tidak valid.' }, 400)
  }
  if (password.length < 6 || password.length > 128) {
    return c.json({ error: 'Password harus 6 hingga 128 karakter.' }, 400)
  }

  const emailTaken = await db.prepare('SELECT name_key FROM profiles WHERE LOWER(email) = ?').bind(email).first()
  if (emailTaken) {
    return c.json({ error: 'Email ini sudah terdaftar. Silakan gunakan tab Masuk.' }, 409)
  }

  // Cek kode referral jika mendaftar dari link mitra (blokir self-referral dari perangkat / jaringan yang sama)
  let referredByKey = null
  if (refCode) {
    const referrer = await db
      .prepare('SELECT name_key, last_device_id, last_device_fp, last_ip_hash FROM profiles WHERE UPPER(referral_code) = ? AND referral_enabled = 1 AND is_blocked = 0')
      .bind(refCode)
      .first()
    if (referrer) {
      const hasDeviceSignal = Boolean((signals.deviceId && referrer.last_device_id) || (signals.deviceFp && referrer.last_device_fp))
      const sameDevice =
        (signals.deviceId && referrer.last_device_id && signals.deviceId === referrer.last_device_id) ||
        (signals.deviceFp && referrer.last_device_fp && signals.deviceFp === referrer.last_device_fp) ||
        (!hasDeviceSignal && signals.ipHash && referrer.last_ip_hash && signals.ipHash === referrer.last_ip_hash)
      if (!sameDevice) {
        referredByKey = referrer.name_key
      }
    }
  }

  const { hash, salt } = await hashPassword(password)
  const now = new Date().toISOString()

  // Selalu buat akun baru terpisah dengan key unik (tahan race condition klik ganda & cegah 500 UNIQUE error)
  const normName = normalizeName(name)
  const takenKey = await db.prepare('SELECT name_key FROM profiles WHERE name_key = ?').bind(normName).first()
  let profileKey = takenKey ? `${normName}_${randomHex(3)}` : normName
  const safeRef = referredByKey && referredByKey !== profileKey ? referredByKey : null

  const insertProfile = (pKey) =>
    db
      .prepare(
        'INSERT INTO profiles (name_key, display_name, email, password_hash, password_salt, tickets, is_blocked, referred_by, token_version, created_at, last_seen_at, last_ip_hash, last_device_id, last_device_fp) VALUES (?, ?, ?, ?, ?, 0, 0, ?, 1, ?, ?, ?, ?, ?)'
      )
      .bind(pKey, name, email, hash, salt, safeRef, now, now, signals.ipHash, signals.deviceId, signals.deviceFp)
      .run()

  try {
    await insertProfile(profileKey)
  } catch (err) {
    const msg = String(err?.message || '').toLowerCase()
    if (msg.includes('unique') && msg.includes('email')) {
      return c.json({ error: 'Email ini sudah terdaftar. Silakan gunakan tab Masuk.' }, 409)
    }
    if (msg.includes('unique')) {
      profileKey = `${normName}_${randomHex(4)}`
      try {
        await insertProfile(profileKey)
      } catch (err2) {
        if (String(err2?.message || '').toLowerCase().includes('unique')) {
          return c.json({ error: 'Email ini sudah terdaftar. Silakan gunakan tab Masuk.' }, 409)
        }
        throw err2
      }
    } else {
      throw err
    }
  }

  await checkRateLimit(db, regBucket, 5, 60 * 60 * 1000, true)

  const token = await createSignedToken(profileKey, USER_TTL_SEC, getSessionSecret(c), 1)
  setCookie(c, USER_COOKIE, token, {
    httpOnly: true,
    secure: c.req.url.startsWith('https://'),
    sameSite: 'Lax',
    path: '/',
    maxAge: USER_TTL_SEC,
  })

  const row = await db.prepare('SELECT * FROM profiles WHERE name_key = ?').bind(profileKey).first()
  return c.json({ profile: await buildProfilePayload(db, row) })
})

app.post('/api/auth/login', async (c) => {
  if (!PUBLIC_AUTH_ENABLED) {
    return c.json({ error: PUBLIC_AUTH_DISABLED_MESSAGE, maintenance: true }, 503)
  }
  const signals = await getClientSignals(c, true)
  const db = c.env.DB

  const blocked = await findDeviceBlock(db, signals)
  if (blocked) {
    return c.json(
      { error: `Akses perangkat Anda telah diblokir oleh admin${blocked.reason ? ` (${blocked.reason})` : ''}.` },
      403
    )
  }

  // Rate limit gagal login peserta: maks 10 gagal / 15 menit per IP (SEC-10)
  const loginBucket = `login:${signals.rawIpHashForGuard}`
  const rlCheck = await checkRateLimit(db, loginBucket, 10, 15 * 60 * 1000, false)
  if (!rlCheck.allowed) {
    return c.json(
      { error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${rlCheck.retryAfterMin} menit.` },
      429
    )
  }

  const body = await c.req.json().catch(() => ({}))
  const email = normalizeEmail(body.email)
  const password = String(body.password || '')

  if (!isValidEmail(email) || !password || password.length > 128) {
    return c.json({ error: 'Masukkan email dan password yang valid.' }, 400)
  }

  // Rate limit gagal login per-akun (email) agar kebal rotating IP / proxy brute-force
  const emailBucket = `login_em:${await sha256Hex(`${getSessionSecret(c)}:${email}`)}`
  const rlEmail = await checkRateLimit(db, emailBucket, 10, 15 * 60 * 1000, false)
  if (!rlEmail.allowed) {
    return c.json(
      { error: `Terlalu banyak percobaan login gagal pada akun ini. Coba lagi dalam ${rlEmail.retryAfterMin} menit.` },
      429
    )
  }

  const row = await db.prepare('SELECT * FROM profiles WHERE email = ?').bind(email).first()
  if (!row) {
    await Promise.all([
      checkRateLimit(db, loginBucket, 10, 15 * 60 * 1000, true),
      checkRateLimit(db, emailBucket, 10, 15 * 60 * 1000, true),
    ])
    return c.json({ error: 'Email atau password salah.' }, 401)
  }

  // Verifikasi password TERLEBIH DAHULU sebelum cek is_blocked agar tidak membocorkan status akun
  const ok = await verifyPassword(password, row.password_hash, row.password_salt)
  if (!ok) {
    await Promise.all([
      checkRateLimit(db, loginBucket, 10, 15 * 60 * 1000, true),
      checkRateLimit(db, emailBucket, 10, 15 * 60 * 1000, true),
    ])
    return c.json({ error: 'Email atau password salah.' }, 401)
  }
  if (row.is_blocked) {
    return c.json({ error: 'Akun Anda sedang diblokir oleh admin.' }, 403)
  }

  await Promise.all([clearRateLimit(db, loginBucket), clearRateLimit(db, emailBucket)])

  const now = new Date().toISOString()
  await db
    .prepare(
      'UPDATE profiles SET last_seen_at = ?, last_ip_hash = COALESCE(?, last_ip_hash), last_device_id = COALESCE(?, last_device_id), last_device_fp = COALESCE(?, last_device_fp) WHERE name_key = ?'
    )
    .bind(now, signals.ipHash, signals.deviceId, signals.deviceFp, row.name_key)
    .run()

  const tokenVer = Math.max(1, Number(row.token_version || 1))
  const token = await createSignedToken(row.name_key, USER_TTL_SEC, getSessionSecret(c), tokenVer)
  setCookie(c, USER_COOKIE, token, {
    httpOnly: true,
    secure: c.req.url.startsWith('https://'),
    sameSite: 'Lax',
    path: '/',
    maxAge: USER_TTL_SEC,
  })

  return c.json({ profile: await buildProfilePayload(db, row) })
})

app.post('/api/auth/forgot-password', async (c) => {
  if (!PUBLIC_AUTH_ENABLED) {
    return c.json({ error: PUBLIC_AUTH_DISABLED_MESSAGE, maintenance: true }, 503)
  }
  const db = c.env.DB
  const signals = await getClientSignals(c, false)
  const rl = await checkRateLimit(db, `fpwd:${signals.rawIpHashForGuard}`, 5, 15 * 60 * 1000, true)
  if (!rl.allowed) {
    return c.json(
      { error: `Terlalu banyak permintaan reset password. Coba lagi dalam ${rl.retryAfterMin} menit.` },
      429
    )
  }

  const body = await c.req.json().catch(() => ({}))
  const email = normalizeEmail(body.email)
  if (!isValidEmail(email)) {
    return c.json({ error: 'Masukkan alamat email yang valid.' }, 400)
  }

  // Rate limit tambahan per-email (maks 3× / 60 menit) untuk mencegah email bombing & pengurasan kuota Brevo/Resend
  const fpwdEmailBucket = `fpwd_em:${await sha256Hex(`${getSessionSecret(c)}:${email}`)}`
  const rlEmail = await checkRateLimit(db, fpwdEmailBucket, 3, 60 * 60 * 1000, true)

  if (rlEmail.allowed) {
    const row = await db
      .prepare('SELECT name_key, display_name, email, is_blocked FROM profiles WHERE email = ?')
      .bind(email)
      .first()

    if (row && !row.is_blocked) {
      const rawToken = randomHex(32)
      const tokenHash = await sha256Hex(rawToken)
      const expiresAt = Date.now() + 15 * 60 * 1000 // 15 menit
      const nowIso = new Date().toISOString()

      // Cabut token reset lama yang belum terpakai milik akun ini sebelum menerbitkan token baru
      await db.batch([
        db.prepare('UPDATE password_resets SET used = 1 WHERE profile_key = ? AND used = 0').bind(row.name_key),
        db
          .prepare('INSERT INTO password_resets (token_hash, profile_key, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)')
          .bind(tokenHash, row.name_key, expiresAt, nowIso),
      ])

      const origin = new URL(c.req.url).origin
      const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(rawToken)}`
      const refSettings = await getReferralSettings(db, getSessionSecret(c))
      await sendPasswordResetEmail(c, refSettings, {
        email: row.email,
        name: row.display_name,
        resetUrl,
      })
    }
  }

  // Respons selalu generik untuk mencegah enumerasi email
  return c.json({
    ok: true,
    message: 'Jika email tersebut terdaftar, tautan reset password (berlaku 15 menit) telah dikirim ke kotak masuk Anda.',
  })
})

app.post('/api/auth/reset-password', async (c) => {
  if (!PUBLIC_AUTH_ENABLED) {
    return c.json({ error: PUBLIC_AUTH_DISABLED_MESSAGE, maintenance: true }, 503)
  }
  const db = c.env.DB
  const signals = await getClientSignals(c, false)
  const rl = await checkRateLimit(db, `rpwd:${signals.rawIpHashForGuard}`, 10, 15 * 60 * 1000, true)
  if (!rl.allowed) {
    return c.json({ error: `Terlalu banyak percobaan reset. Coba lagi dalam ${rl.retryAfterMin} menit.` }, 429)
  }

  const body = await c.req.json().catch(() => ({}))
  const rawToken = String(body.token || '').trim()
  const newPassword = String(body.newPassword || '')

  if (rawToken.length < 32 || rawToken.length > 128) {
    return c.json({ error: 'Token reset password tidak valid.' }, 400)
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return c.json({ error: 'Password baru harus 6 hingga 128 karakter.' }, 400)
  }

  const tokenHash = await sha256Hex(rawToken)
  const nowMs = Date.now()
  const resetRow = await db
    .prepare('SELECT token_hash, profile_key, expires_at, used FROM password_resets WHERE token_hash = ?')
    .bind(tokenHash)
    .first()

  if (!resetRow || resetRow.used || Number(resetRow.expires_at) < nowMs) {
    return c.json({ error: 'Tautan reset password sudah kedaluwarsa atau pernah digunakan.' }, 400)
  }

  const claim = await db
    .prepare('UPDATE password_resets SET used = 1 WHERE token_hash = ? AND used = 0 AND expires_at >= ?')
    .bind(tokenHash, nowMs)
    .run()
  if (!claim.meta || Number(claim.meta.changes || 0) !== 1) {
    return c.json({ error: 'Tautan reset password sudah tidak berlaku.' }, 400)
  }

  const { hash, salt } = await hashPassword(newPassword)
  await db
    .prepare(
      'UPDATE profiles SET password_hash = ?, password_salt = ?, token_version = COALESCE(token_version, 1) + 1, last_seen_at = ? WHERE name_key = ?'
    )
    .bind(hash, salt, new Date(nowMs).toISOString(), resetRow.profile_key)
    .run()

  return c.json({ ok: true, message: 'Password berhasil diperbarui. Silakan masuk dengan password baru Anda.' })
})

app.get('/api/auth/me', async (c) => {
  if (!PUBLIC_AUTH_ENABLED) {
    if (getCookie(c, USER_COOKIE)) {
      deleteCookie(c, USER_COOKIE, { path: '/' })
    }
    return c.json({ profile: null, maintenance: true, notice: PUBLIC_AUTH_DISABLED_MESSAGE })
  }
  const res = await resolveActiveUser(c)
  if (!res.profile) {
    if (res.status === 403) {
      return c.json({ profile: null, error: res.error }, 403)
    }
    return c.json({ profile: null })
  }

  const db = c.env.DB
  await db
    .prepare('UPDATE profiles SET last_seen_at = ? WHERE name_key = ?')
    .bind(new Date().toISOString(), res.profile.name_key)
    .run()

  return c.json({ profile: await buildProfilePayload(db, res.profile) })
})

app.post('/api/auth/logout', async (c) => {
  // Cabut cookie token lama di server dengan menaikkan token_version (SEC-08)
  const res = await resolveActiveUser(c).catch(() => ({ profile: null }))
  if (res?.profile?.name_key) {
    await c.env.DB.prepare('UPDATE profiles SET token_version = COALESCE(token_version, 1) + 1 WHERE name_key = ?')
      .bind(res.profile.name_key)
      .run()
      .catch(() => {})
  }
  deleteCookie(c, USER_COOKIE, { path: '/' })
  return c.json({ ok: true })
})

app.patch('/api/auth/profile', requireActiveUser, async (c) => {
  const key = c.get('authKey')

  const body = await c.req.json().catch(() => ({}))
  const name = String(body.name || '').trim().replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 60) {
    return c.json({ error: 'Nama lengkap harus 2 hingga 60 karakter.' }, 400)
  }

  const db = c.env.DB
  await db
    .prepare('UPDATE profiles SET display_name = ?, last_seen_at = ? WHERE name_key = ?')
    .bind(name, new Date().toISOString(), key)
    .run()

  const row = await db.prepare('SELECT * FROM profiles WHERE name_key = ?').bind(key).first()
  if (!row) return c.json({ error: 'Akun tidak ditemukan.' }, 404)
  return c.json({ profile: await buildProfilePayload(db, row) })
})

app.post('/api/auth/change-password', requireActiveUser, async (c) => {
  const row = c.get('authProfile')
  const key = c.get('authKey')
  const db = c.env.DB

  const chpwdBucket = `chpwd:${key}`
  const rlCheck = await checkRateLimit(db, chpwdBucket, 5, 15 * 60 * 1000, false)
  if (!rlCheck.allowed) {
    return c.json(
      { error: `Terlalu banyak percobaan gagal ganti password. Coba lagi dalam ${rlCheck.retryAfterMin} menit.` },
      429
    )
  }

  const body = await c.req.json().catch(() => ({}))
  const currentPassword = String(body.currentPassword || '')
  const newPassword = String(body.newPassword || '')

  if (!currentPassword || currentPassword.length > 128) {
    return c.json({ error: 'Masukkan password saat ini.' }, 400)
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return c.json({ error: 'Password baru harus 6 hingga 128 karakter.' }, 400)
  }

  const valid = await verifyPassword(currentPassword, row.password_hash, row.password_salt)
  if (!valid) {
    await checkRateLimit(db, chpwdBucket, 5, 15 * 60 * 1000, true)
    return c.json({ error: 'Password saat ini salah.' }, 401)
  }

  await clearRateLimit(db, chpwdBucket)
  const { hash, salt } = await hashPassword(newPassword)
  const nextVer = Math.max(1, Number(row.token_version || 1)) + 1
  await db
    .prepare('UPDATE profiles SET password_hash = ?, password_salt = ?, token_version = ?, last_seen_at = ? WHERE name_key = ?')
    .bind(hash, salt, nextVer, new Date().toISOString(), key)
    .run()

  // Terbitkan ulang cookie sesi untuk perangkat aktif ini; semua perangkat lama otomatis dicabut (SEC-08)
  const freshToken = await createSignedToken(key, USER_TTL_SEC, getSessionSecret(c), nextVer)
  setCookie(c, USER_COOKIE, freshToken, {
    httpOnly: true,
    secure: c.req.url.startsWith('https://'),
    sameSite: 'Lax',
    path: '/',
    maxAge: USER_TTL_SEC,
  })

  return c.json({ ok: true })
})

const _memHeartbeatAt = new Map()
const _memPauseSyncAt = new Map()

app.post('/api/heartbeat', async (c) => {
  const res = await resolveActiveUser(c)
  if (!res.profile) return c.json({ ok: false })

  // Throttle write D1 maks 1× per 45 detik per akun (cegah spam write tanpa ganggu indikator online 3 menit)
  const nowMs = Date.now()
  const lastBeat = _memHeartbeatAt.get(res.profile.name_key) || 0
  if (nowMs - lastBeat < 45_000) {
    return c.json({ ok: true, throttled: true })
  }
  if (_memHeartbeatAt.size > 4000) _memHeartbeatAt.clear()
  _memHeartbeatAt.set(res.profile.name_key, nowMs)

  const signals = res.signals
  const now = new Date(nowMs).toISOString()
  await c.env.DB.prepare(
    'UPDATE profiles SET last_seen_at = ?, last_ip_hash = COALESCE(?, last_ip_hash), last_device_id = COALESCE(?, last_device_id), last_device_fp = COALESCE(?, last_device_fp) WHERE name_key = ?'
  )
    .bind(now, signals.ipHash, signals.deviceId, signals.deviceFp, res.profile.name_key)
    .run()
  return c.json({ ok: true })
})

/* ============================================================================
 * UJIAN CAT (SERVER-AUTHORITATIVE SCORING & ANTI-BYPASS)
 * ========================================================================== */

app.get('/api/attempts/:id', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB

  // Verifikasi kepemilikan peserta aktif ATAU Admin (SEC-02 anti-IDOR)
  const [userRes, isAdmin] = await Promise.all([resolveActiveUser(c), isValidAdminRequest(c)])
  if (!userRes.profile && !isAdmin) {
    return c.json({ error: userRes.error || 'Silakan masuk terlebih dahulu.' }, userRes.status || 401)
  }

  const row = await db.prepare('SELECT * FROM attempts WHERE id = ?').bind(id).first()
  if (!row) return c.json({ error: 'Riwayat ujian tidak ditemukan.' }, 404)

  if (!isAdmin && row.profile_key !== userRes.profile.name_key) {
    return c.json({ error: 'Anda tidak memiliki izin mengakses hasil ujian ini.' }, 403)
  }

  const items = parseJsonSafe(row.items_json, [])
  const ids = [...new Set(items.map((it) => it.id).filter(Boolean))]

  const qMap = new Map()
  const CHUNK = 80
  for (let i = 0; i < ids.length; i += CHUNK) {
    const slice = ids.slice(i, i + CHUNK)
    const placeholders = slice.map(() => '?').join(',')
    const qRes = await db
      .prepare(`SELECT id, kategori, subkategori, soal, gambar, opsi_json, pembahasan FROM questions WHERE id IN (${placeholders})`)
      .bind(...slice)
      .all()
    for (const q of qRes.results || []) {
      qMap.set(q.id, {
        id: q.id,
        kategori: q.kategori,
        subkategori: q.subkategori,
        soal: q.soal,
        gambar: q.gambar,
        opsi: parseJsonSafe(q.opsi_json, []),
        pembahasan: q.pembahasan,
      })
    }
  }

  return c.json({
    attempt: {
      ...mapAttemptSummary(row),
      items: items.map((it) => ({ ...it, question: qMap.get(it.id) || null })),
    },
  })
})

app.post('/api/exams/start', requireActiveUser, async (c) => {
  const db = c.env.DB
  const key = c.get('authKey')
  const profile = c.get('authProfile')
  schedulePrune(c)

  // Rate limit mulai sesi ujian: maks 20 sesi / 15 menit per akun (cegah spam write D1 via latihan 0 tiket)
  const rlStart = await checkRateLimit(db, `exstart:${key}`, 20, 15 * 60 * 1000, true)
  if (!rlStart.allowed) {
    return c.json(
      { error: `Terlalu banyak sesi ujian dimulai dalam waktu singkat. Coba lagi dalam ${rlStart.retryAfterMin} menit.` },
      429
    )
  }

  const body = await c.req.json().catch(() => ({}))
  const type = String(body.type || '').toUpperCase()
  if (!VALID_EXAM_TYPES.includes(type)) return c.json({ error: 'Jenis ujian tidak valid.' }, 400)

  const rawFormasiId = String(body.formasiId || '').trim()
  let formasiId = null
  if (type === 'SKB') {
    formasiId = rawFormasiId || DEFAULT_SKB_FORMASI_ID
  } else if (type === 'LATIHAN_SKD') {
    if (rawFormasiId && !SKD_DRILLS.some((d) => d.id === rawFormasiId)) {
      return c.json({ error: 'Paket Latihan Cepat SKD tidak valid.' }, 400)
    }
    formasiId = getSkdDrill(rawFormasiId || DEFAULT_SKD_DRILL_ID).id
  } else {
    const validPacks = getExamPacks(type)
    if (rawFormasiId && validPacks.length > 0 && !validPacks.some((p) => p.id === rawFormasiId)) {
      return c.json({ error: `Paket ${type} tidak valid.` }, 400)
    }
    formasiId = getExamPack(type, rawFormasiId || getDefaultPackId(type))?.id || getDefaultPackId(type) || null
  }
  const isTimed = body.isTimed !== false

  const payment = await getPaymentSetting(db, getSessionSecret(c))
  const ticketCost = getTicketCost(type)
  const isUnlimited = hasActiveUnlimited(profile)
  const isPremium = Boolean(profile.is_vip_buyer) || isUnlimited || Number(profile.tickets || 0) > 0
  const currentTickets = Number(profile.tickets || 0)
  const sessionId = `ses_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`

  // Penegakan gembok ketat di server (anti-bypass):
  // - Akun Free (belum premium) HANYA bisa akses Latihan SKD #1..#5
  // - Latihan SKD #6..#20 butuh akun Premium (beli paket tiket apapun -> unlimited percobaan 0 tiket)
  // - TWK/TIU/TKP (1 tiket) dan SKD/SKB (3 tiket) wajib punya tiket cukup setiap percobaan (kecuali akun Unlimited)
  if (payment.enabled) {
    if (type === 'LATIHAN_SKD') {
      const drillCheck = getSkdDrill(formasiId)
      if (drillCheck.number > FREE_DRILL_LIMIT && !isPremium) {
        return c.json(
          {
            error: `Latihan SKD #${drillCheck.number} terkunci untuk Akun Free. Beli paket tiket apa saja (mulai Rp 2.000) untuk membuka seluruh Latihan #1–#20 dengan percobaan tanpa batas!`,
          },
          402
        )
      }
    } else if (ticketCost > 0 && !isUnlimited && currentTickets < ticketCost) {
      return c.json(
        {
          error: `Akses terkunci. Dibutuhkan ${ticketCost} tiket untuk mengerjakan ${type} (saldo Anda: ${currentTickets} tiket). Silakan beli tiket terlebih dahulu.`,
        },
        402
      )
    }
  }

  let sections = []
  let durasiMenit = SKD.durasiMenit
  let formasiNama = null
  const fullItems = []

  if (type === 'LATIHAN_SKD') {
    const drill = getSkdDrill(formasiId)
    durasiMenit = drill.durasiMenit
    formasiNama = drill.nama

    // Ambil dari cache memori pool SKD 2026 (740 soal: 210 TWK + 260 TIU + 270 TKP)
    const skdPool = await getSkdQuestionPoolCached(db)
    const byCatSub = new Map()
    for (const q of skdPool) {
      const key = `${q.kategori}::${q.subkategori}`
      if (!byCatSub.has(key)) byCatSub.set(key, [])
      byCatSub.get(key).push(q)
    }

    // Tiap slot drill mengambil 1 soal acak dari irisan modulo non-tumpang-tindih (0 duplikat antar #1-#20,
    // sekaligus menyebar penuh ke seluruh 740 bank soal 2026 dan selalu segar saat tombol Ulangi diklik)
    const pickedRaw = []
    const usedIds = new Set()
    for (const cat of ['TWK', 'TIU', 'TKP']) {
      const catSlots = drill.slots?.[cat] || []
      const catFallbackPool = skdPool.filter((q) => q.kategori === cat)
      for (const { sub, slotIdx, totalSlots } of catSlots) {
        const subPool = byCatSub.get(`${cat}::${sub}`) || catFallbackPool
        const bucket = subPool.filter((_, idx) => idx % totalSlots === slotIdx && !usedIds.has(subPool[idx].id))
        const candidates = bucket.length ? bucket : subPool.filter((q) => !usedIds.has(q.id))
        const chosen = cryptoShuffle(candidates)[0]
        if (chosen) {
          usedIds.add(chosen.id)
          pickedRaw.push(chosen)
        }
      }
    }

    for (const r of cryptoShuffle(pickedRaw)) {
      const opsi = r.opsi || []
      const order = cryptoShuffle([0, 1, 2, 3, 4])
      fullItems.push({
        id: r.id,
        kategori: r.kategori,
        subkategori: r.subkategori,
        soal: r.soal,
        gambar: r.gambar || null,
        order,
        opsi: order.map((origIdx) => ({
          teks: opsi[origIdx]?.teks || '',
          gambar: opsi[origIdx]?.gambar || null,
        })),
      })
    }
  } else {
    let packNumber = null
    let skbRumpunId = null
    if (type === 'SKD') {
      const pack = getExamPack('SKD', formasiId)
      sections = SKD.bagian
      durasiMenit = SKD.durasiMenit
      formasiNama = pack?.nama || 'SKD Full #1'
      packNumber = pack?.number || 1
    } else if (SUBTEST_EXAMS[type]) {
      const subCfg = SUBTEST_EXAMS[type]
      const pack = getExamPack(type, formasiId)
      sections = subCfg.bagian
      durasiMenit = subCfg.durasiMenit
      formasiNama = pack?.nama || `${type} #1`
      packNumber = pack?.number || 1
    } else {
      const fRow = await db.prepare('SELECT * FROM formasi WHERE id = ?').bind(formasiId).first()
      if (!fRow) return c.json({ error: 'Formasi SKB tidak ditemukan.' }, 404)
      const f = mapFormasiRow(fRow)
      if (f.status !== 'active') {
        return c.json(
          {
            error: `Bank soal SKB ${f.nama} sedang disiapkan (Segera Hadir / Coming Soon). Silakan pilih formasi lain yang sudah aktif.`,
          },
          400
        )
      }
      durasiMenit = f.durasiMenit
      formasiNama = f.nama
      skbRumpunId = f.rumpunId || null
      sections = [{ kategori: 'SKB', jumlah: f.totalSoal, kuota: f.kuota }]
    }

    let allPool = []
    let skbRumpunPool = []

    if (type === 'SKD') {
      allPool = await getSkdQuestionPoolCached(db)
    } else if (SUBTEST_EXAMS[type]) {
      const skdPool = await getSkdQuestionPoolCached(db)
      allPool = skdPool.filter((q) => q.kategori === type)
    } else {
      allPool = await getSkbQuestionPoolCached(db, formasiId)

      // Bila soal khusus jabatan < totalSoal (mis. 50 khusus + 50 umum rumpun), gabungkan dengan bank soal rumpunnya
      const targetNeed = sections[0]?.jumlah || 100
      if (allPool.length < targetNeed && skbRumpunId && skbRumpunId !== formasiId) {
        skbRumpunPool = await getSkbQuestionPoolCached(db, skbRumpunId)
      }
    }

    // Pilih himpunan soal sesuai versi paket (#1, #2, #3) bila ada, lalu ACAK penuh urutan soal & opsinya
    const pickForPack = (pool, count, usedSet) => {
      const avail = pool.filter((q) => !usedSet.has(q.id))
      if (!packNumber || avail.length <= count) {
        const chosen = cryptoShuffle(avail).slice(0, count)
        for (const q of chosen) usedSet.add(q.id)
        return chosen
      }
      const packIdx = (packNumber - 1) % 3
      const primary = avail.filter((_, i) => i % 3 === packIdx)
      let chosen
      if (primary.length >= count) {
        chosen = cryptoShuffle(primary).slice(0, count)
      } else {
        const stride = Math.max(1, Math.floor((avail.length - count) / 2))
        const start = Math.min(avail.length - count, packIdx * stride)
        const rotated = [...avail.slice(start), ...avail.slice(0, start)]
        chosen = cryptoShuffle(rotated.slice(0, count))
      }
      for (const q of chosen) usedSet.add(q.id)
      return chosen
    }

    const usedSet = new Set()
    for (const bag of sections) {
      const bagPool = allPool.filter((q) => q.kategori === bag.kategori)
      const sectionPicked = []

      for (const [sub, need] of Object.entries(bag.kuota || {})) {
        const subPool = bagPool.filter((q) => q.subkategori === sub)
        sectionPicked.push(...pickForPack(subPool, Number(need), usedSet))
      }
      if (sectionPicked.length < bag.jumlah) {
        sectionPicked.push(...pickForPack(bagPool, bag.jumlah - sectionPicked.length, usedSet))
      }
      if (type === 'SKB' && sectionPicked.length < bag.jumlah && skbRumpunPool.length > 0) {
        sectionPicked.push(...pickForPack(skbRumpunPool, bag.jumlah - sectionPicked.length, usedSet))
      }

      // Acak urutan soal setiap kali dikerjakan
      const shuffled = cryptoShuffle(sectionPicked)
      for (const q of shuffled) {
        const order = cryptoShuffle([0, 1, 2, 3, 4])
        fullItems.push({
          id: q.id,
          kategori: q.kategori,
          subkategori: q.subkategori,
          soal: q.soal,
          gambar: q.gambar || null,
          order,
          opsi: order.map((origIdx) => ({
            teks: q.opsi[origIdx]?.teks || '',
            gambar: q.opsi[origIdx]?.gambar || null,
          })),
        })
      }
    }
  }

  if (fullItems.length === 0) {
    return c.json({ error: 'Bank soal untuk ujian ini masih kosong.' }, 400)
  }

  const now = Date.now()
  const nowIso = new Date(now).toISOString()
  const durationSec = durasiMenit * 60
  const endsAt = isTimed ? now + durationSec * 1000 : null
  const freeCount = Math.max(1, Math.min(fullItems.length, Number(payment.freeQuestions || 10)))

  // Potong tiket + catat ledger + buat sesi ujian dalam 1 transaksi db.batch() ATOMIK
  // agar mustahil tiket berkurang jika INSERT sesi gagal (0% risiko tiket hangus).
  let unlocked = !payment.enabled || ticketCost === 0 || isUnlimited
  let usedTicket = false
  let remainingTickets = currentTickets
  const compactServerItems = fullItems.map((it) => ({ id: it.id, order: it.order }))

  if (!unlocked && ticketCost > 0) {
    const safeCost = Math.max(1, Math.floor(Number(ticketCost || 1)))
    const ledgerId = `ldg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
    const startBatch = await db.batch([
      db
        .prepare(
          `INSERT INTO ticket_ledger (id, profile_key, delta, balance_after, reason, ref_id, created_at)
           SELECT ?, name_key, ?, tickets - ?, ?, ?, ?
           FROM profiles
           WHERE name_key = ? AND tickets >= ?`
        )
        .bind(ledgerId, -safeCost, safeCost, `Mulai ${formasiNama || type}`, sessionId, nowIso, key, safeCost),
      db
        .prepare(
          `INSERT INTO exam_sessions_server (
            id, profile_key, type, formasi_id, formasi_nama,
            full_items_json, free_count, unlocked, ticket_cost,
            started_at, ends_at, created_at,
            is_timed, duration_sec, remaining_sec, elapsed_sec,
            answers_json, flags_json, current_idx, status, updated_at
          )
          SELECT ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, 0, '{}', '{}', 0, 'active', ?
          FROM profiles
          WHERE name_key = ? AND tickets >= ?`
        )
        .bind(
          sessionId,
          key,
          type,
          formasiId,
          formasiNama,
          JSON.stringify(compactServerItems),
          freeCount,
          safeCost,
          now,
          endsAt || 0,
          nowIso,
          isTimed ? 1 : 0,
          durationSec,
          durationSec,
          nowIso,
          key,
          safeCost
        ),
      db
        .prepare('UPDATE profiles SET tickets = tickets - ?, last_seen_at = ? WHERE name_key = ? AND tickets >= ?')
        .bind(safeCost, nowIso, key, safeCost),
    ])

    const deductedOk = Boolean(startBatch[2]?.meta && Number(startBatch[2].meta.changes || 0) === 1)
    if (!deductedOk) {
      return c.json(
        { error: `Saldo tiket tidak cukup. Dibutuhkan ${safeCost} tiket untuk memulai ${formasiNama || type}.` },
        402
      )
    }

    const latestProf = await db.prepare('SELECT tickets FROM profiles WHERE name_key = ?').bind(key).first()
    unlocked = true
    usedTicket = true
    remainingTickets = Number(latestProf?.tickets ?? Math.max(0, currentTickets - safeCost))
  } else {
    await db.batch([
      db
        .prepare(
          `INSERT INTO exam_sessions_server (
            id, profile_key, type, formasi_id, formasi_nama,
            full_items_json, free_count, unlocked, ticket_cost,
            started_at, ends_at, created_at,
            is_timed, duration_sec, remaining_sec, elapsed_sec,
            answers_json, flags_json, current_idx, status, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '{}', '{}', 0, 'active', ?)`
        )
        .bind(
          sessionId,
          key,
          type,
          formasiId,
          formasiNama,
          JSON.stringify(compactServerItems),
          freeCount,
          unlocked ? 1 : 0,
          ticketCost,
          now,
          endsAt || 0,
          nowIso,
          isTimed ? 1 : 0,
          durationSec,
          durationSec,
          nowIso
        ),
      db.prepare('UPDATE profiles SET last_seen_at = ? WHERE name_key = ?').bind(nowIso, key),
    ])
  }

  // Jika terkunci: hanya kirim 10 soal pertama ke browser, sisanya slot terkunci
  const clientItems = unlocked
    ? fullItems
    : fullItems.map((it, idx) =>
        idx < freeCount
          ? it
          : {
              id: `locked_${idx}`,
              kategori: it.kategori,
              subkategori: it.subkategori,
              locked: true,
            }
      )

  return c.json({
    ticketsRemaining: remainingTickets,
    usedTicket,
    ticketCost,
    session: {
      id: sessionId,
      user: key,
      type,
      formasiId,
      formasiNama,
      startedAt: now,
      endsAt,
      isTimed,
      durationSec,
      remainingSec: durationSec,
      elapsedSec: 0,
      unlocked,
      freeCount,
      ticketCost,
      items: clientItems,
      answers: {},
      flags: {},
      current: 0,
    },
  })
})

async function hydrateSessionItems(db, srvSession, respectLock = false) {
  const compactItems = parseJsonSafe(srvSession.full_items_json, [])
  const ids = [...new Set(compactItems.map((it) => it.id))]
  const qMap = new Map()
  const CHUNK = 80
  for (let i = 0; i < ids.length; i += CHUNK) {
    const slice = ids.slice(i, i + CHUNK)
    const ph = slice.map(() => '?').join(',')
    const res = await db
      .prepare(`SELECT id, kategori, subkategori, soal, gambar, opsi_json FROM questions WHERE id IN (${ph})`)
      .bind(...slice)
      .all()
    for (const q of res.results || []) {
      qMap.set(q.id, {
        ...q,
        opsi: parseJsonSafe(q.opsi_json, []),
      })
    }
  }

  // Self-heal: bila ada ID soal lama yang sudah dihapus saat upgrade bank soal, ganti otomatis dengan soal aktif di kategori yang sama
  const missingIndices = []
  for (let i = 0; i < compactItems.length; i++) {
    if (!qMap.has(compactItems[i].id)) missingIndices.push(i)
  }
  if (missingIndices.length > 0) {
    const usedIds = new Set(compactItems.map((it) => it.id).filter((id) => qMap.has(id)))
    const inferCat = (oldId) => {
      const s = String(oldId || '').toLowerCase()
      if (s.startsWith('tiu-')) return 'TIU'
      if (s.startsWith('twk-')) return 'TWK'
      if (s.startsWith('tkp-')) return 'TKP'
      if (s.startsWith('skb-') || srvSession.type === 'SKB') return 'SKB'
      if (['TWK', 'TIU', 'TKP'].includes(srvSession.type)) return srvSession.type
      return 'TIU'
    }

    let skdPool = null
    let skbPool = null
    let skbRumpunPool = null
    const healedCompact = compactItems.map((it) => ({ ...it }))
    const replacedIdxSet = new Set()

    for (const idx of missingIndices) {
      const cat = inferCat(healedCompact[idx].id)
      let candidates = []
      if (cat === 'SKB') {
        if (!skbPool) {
          const fId = srvSession.formasi_id || DEFAULT_SKB_FORMASI_ID
          skbPool = await getSkbQuestionPoolCached(db, fId)
          const fRow = await db.prepare('SELECT rumpun_id FROM formasi WHERE id = ?').bind(fId).first().catch(() => null)
          if (fRow?.rumpun_id && fRow.rumpun_id !== fId) {
            skbRumpunPool = await getSkbQuestionPoolCached(db, fRow.rumpun_id)
          } else {
            skbRumpunPool = []
          }
        }
        candidates = [...skbPool, ...(skbRumpunPool || [])]
      } else {
        if (!skdPool) skdPool = await getSkdQuestionPoolCached(db)
        candidates = skdPool.filter((q) => q.kategori === cat)
      }
      const replacement = candidates.find((q) => !usedIds.has(q.id)) || candidates[0]
      if (replacement) {
        usedIds.add(replacement.id)
        qMap.set(replacement.id, replacement)
        healedCompact[idx] = {
          id: replacement.id,
          order: cryptoShuffle([0, 1, 2, 3, 4]),
        }
        replacedIdxSet.add(idx)
      }
    }

    if (replacedIdxSet.size > 0 && srvSession.id) {
      for (const idx of replacedIdxSet) {
        compactItems[idx] = healedCompact[idx]
      }
      // Bersihkan jawaban lama khusus nomor yang diganti agar tidak salah petakan opsi saat submit
      const curAnswers = parseJsonSafe(srvSession.answers_json, {})
      let answersChanged = false
      for (const idx of replacedIdxSet) {
        if (idx in curAnswers) {
          delete curAnswers[idx]
          answersChanged = true
        }
      }
      const nextAnswersJson = answersChanged ? JSON.stringify(curAnswers) : srvSession.answers_json
      srvSession.full_items_json = JSON.stringify(compactItems)
      if (answersChanged) srvSession.answers_json = nextAnswersJson
      await db
        .prepare('UPDATE exam_sessions_server SET full_items_json = ?, answers_json = ? WHERE id = ?')
        .bind(srvSession.full_items_json, nextAnswersJson || '{}', srvSession.id)
        .run()
        .catch(() => {})
    }
  }

  const isUnlocked = Number(srvSession.unlocked) === 1
  const freeCount = Number(srvSession.free_count || 10)

  return compactItems.map((it, idx) => {
    const q = qMap.get(it.id)
    if (respectLock && !isUnlocked && idx >= freeCount) {
      return {
        id: `locked_${idx}`,
        kategori: q?.kategori || srvSession.type,
        subkategori: q?.subkategori || '',
        locked: true,
      }
    }
    const order = it.order || [0, 1, 2, 3, 4]
    return {
      id: it.id,
      kategori: q?.kategori || srvSession.type,
      subkategori: q?.subkategori || '',
      soal: q?.soal || '',
      gambar: q?.gambar || null,
      order,
      opsi: order.map((origIdx) => ({
        teks: q?.opsi?.[origIdx]?.teks || '',
        gambar: q?.opsi?.[origIdx]?.gambar || null,
      })),
    }
  })
}

/**
 * Menyimpan progres / menunda ujian ("Selesaikan Nanti") ke database D1 agar aman lintas browser/perangkat.
 * Sisa waktu dihitung secara otoritatif di server (SEC-06 anti timer cheat).
 */
app.post('/api/exams/pause', requireActiveUser, async (c) => {
  const key = c.get('authKey')

  const body = await c.req.json().catch(() => ({}))
  const sessionId = String(body.sessionId || '')
  if (!sessionId) return c.json({ error: 'ID sesi tidak valid.' }, 400)

  // Throttle auto-sync (pause: false) maks 1×/5 detik per sesi agar tidak jadi vektor spam write D1
  const syncKey = `${key}:${sessionId}`
  const isPauseReq = body.pause !== false
  if (!isPauseReq) {
    const nowSync = Date.now()
    const cachedSync = _memPauseSyncAt.get(syncKey)
    if (cachedSync && nowSync - cachedSync.at < 5_000) {
      if (cachedSync.status === 'paused') {
        return c.json(
          { error: 'Sesi ujian sudah dalam status jeda. Lanjutkan sesi terlebih dahulu sebelum mengubah jawaban.', status: 'paused' },
          409
        )
      }
      return c.json({ ok: true, status: 'active', throttled: true })
    }
  }

  const db = c.env.DB
  const srv = await db
    .prepare("SELECT * FROM exam_sessions_server WHERE id = ? AND profile_key = ? AND status IN ('active', 'paused')")
    .bind(sessionId, key)
    .first()
  if (!srv) return c.json({ error: 'Sesi ujian tidak ditemukan atau sudah selesai.' }, 404)

  // Sesi berstatus 'paused' bersifat beku: tolak auto-sync yang telat maupun upaya menulis jawaban saat jeda
  if (srv.status === 'paused') {
    if (_memPauseSyncAt.size > 4000) _memPauseSyncAt.clear()
    _memPauseSyncAt.set(syncKey, { at: Date.now(), status: 'paused' })
    return c.json(
      { error: 'Sesi ujian sudah dalam status jeda. Lanjutkan sesi terlebih dahulu sebelum mengubah jawaban.', status: 'paused' },
      409
    )
  }

  const rawAnswers = body.answers && typeof body.answers === 'object' ? body.answers : {}
  const cleanAnswers = {}
  for (const [k, v] of Object.entries(rawAnswers)) {
    const idx = Number(k)
    const val = Number(v)
    if (Number.isInteger(idx) && idx >= 0 && idx < 500 && Number.isInteger(val) && val >= 0 && val <= 4) {
      cleanAnswers[idx] = val
    }
  }

  const rawFlags = body.flags && typeof body.flags === 'object' ? body.flags : {}
  const cleanFlags = {}
  for (const [k, v] of Object.entries(rawFlags)) {
    const idx = Number(k)
    if (Number.isInteger(idx) && idx >= 0 && idx < 500 && v) {
      cleanFlags[idx] = true
    }
  }

  const currentIdx = Math.max(0, Math.min(499, Math.floor(Number(body.current || 0))))
  const maxDur = Number(srv.duration_sec || 6000)
  const isTimed = Boolean(srv.is_timed)
  const isPause = body.pause !== false
  const now = Date.now()
  const nowIso = new Date(now).toISOString()

  // Cegah penyelundupan jawaban baru setelah batas waktu sesi bertimer lewat > 60 detik
  if (isTimed && Number(srv.ends_at || 0) > 0 && now > Number(srv.ends_at) + 60_000) {
    return c.json({ error: 'Batas waktu sesi ujian ini telah habis.', expired: true }, 400)
  }

  // Hitung sisa waktu sebenarnya di server (SEC-06) pakai Math.ceil agar sub-detik tidak tergerus tiap sync
  let remainingSec = maxDur
  if (isTimed) {
    const storedRemaining = Math.max(0, Math.min(maxDur, Number(srv.remaining_sec ?? maxDur)))
    remainingSec =
      Number(srv.ends_at || 0) > 0
        ? Math.max(0, Math.min(storedRemaining, Math.ceil((Number(srv.ends_at) - now) / 1000)))
        : storedRemaining
  }

  // Tolak pause bila waktu sesi bertimer sudah habis agar sesi tidak hilang diam-diam (arahkan ke submit/finish)
  if (isTimed && isPause && remainingSec <= 0) {
    return c.json(
      { error: 'Waktu ujian telah habis sehingga tidak dapat dijeda. Silakan kumpulkan ujian untuk melihat hasil.', expired: true },
      400
    )
  }

  const storedElapsed = Math.max(0, Number(srv.elapsed_sec || 0))
  const clientElapsed = Number.isFinite(Number(body.elapsedSec))
    ? Math.max(storedElapsed, Math.min(86400 * 7, Math.floor(Number(body.elapsedSec))))
    : storedElapsed
  const elapsedSec = isTimed ? Math.max(clientElapsed, maxDur - remainingSec) : clientElapsed

  const nextStatus = isPause ? 'paused' : 'active'
  // KRITIS: saat auto-sync (pause: false), pertahankan ends_at asli tetap permanen (cegah drift kumulatif 2.5-5 menit!)
  const nextEndsAt = isTimed ? (isPause ? 0 : Number(srv.ends_at || now + remainingSec * 1000)) : 0

  const upd = await db
    .prepare(
      `UPDATE exam_sessions_server
       SET answers_json = ?, flags_json = ?, current_idx = ?, remaining_sec = ?, elapsed_sec = ?, ends_at = ?, status = ?, updated_at = ?
       WHERE id = ? AND profile_key = ? AND status = 'active'`
    )
    .bind(
      JSON.stringify(cleanAnswers),
      JSON.stringify(cleanFlags),
      currentIdx,
      remainingSec,
      elapsedSec,
      nextEndsAt,
      nextStatus,
      nowIso,
      sessionId,
      key
    )
    .run()

  if (Number(upd?.meta?.changes || 0) === 0) {
    return c.json({ error: 'Status sesi ujian berubah bersamaan (sudah dijeda atau selesai).', status: 'conflict' }, 409)
  }

  if (_memPauseSyncAt.size > 4000) _memPauseSyncAt.clear()
  _memPauseSyncAt.set(syncKey, { at: now, status: nextStatus })

  return c.json({ ok: true, status: nextStatus, remainingSec, elapsedSec, updatedAt: nowIso })
})

/**
 * Melanjutkan sesi ujian yang tersimpan di database D1 (bisa dari browser/perangkat berbeda).
 */
app.post('/api/exams/resume', requireActiveUser, async (c) => {
  const db = c.env.DB
  const key = c.get('authKey')

  const body = await c.req.json().catch(() => ({}))
  const sessionId = String(body.sessionId || '')
  if (!sessionId) return c.json({ error: 'ID sesi tidak valid.' }, 400)

  const srv = await db
    .prepare("SELECT * FROM exam_sessions_server WHERE id = ? AND profile_key = ? AND status IN ('active', 'paused')")
    .bind(sessionId, key)
    .first()
  if (!srv) return c.json({ error: 'Sesi ujian tidak ditemukan atau sudah selesai.' }, 404)

  const isTimed = Boolean(srv.is_timed)
  const now = Date.now()
  const storedRemaining = Number(srv.remaining_sec ?? srv.duration_sec ?? 0)
  const remainingSec =
    isTimed && srv.status === 'active' && Number(srv.ends_at || 0) > 0
      ? Math.max(0, Math.min(storedRemaining, Math.ceil((Number(srv.ends_at) - now) / 1000)))
      : storedRemaining
  if (isTimed && remainingSec <= 0) {
    return c.json(
      { error: 'Sisa waktu untuk sesi ujian ini sudah habis. Silakan klik Kumpulkan & Nilai untuk melihat hasil Anda.', expired: true },
      400
    )
  }

  const items = await hydrateSessionItems(db, srv, true)
  const answers = parseJsonSafe(srv.answers_json, {})
  const flags = parseJsonSafe(srv.flags_json, {})
  const nowIso = new Date(now).toISOString()
  // Pertahankan ends_at asli bila sesi memang masih active (hanya buat ends_at baru saat bangkit dari paused)
  const endsAt = isTimed
    ? srv.status === 'active' && Number(srv.ends_at || 0) > now
      ? Number(srv.ends_at)
      : now + remainingSec * 1000
    : null

  await db
    .prepare("UPDATE exam_sessions_server SET status = 'active', remaining_sec = ?, ends_at = ?, updated_at = ? WHERE id = ? AND profile_key = ?")
    .bind(remainingSec, endsAt || 0, nowIso, sessionId, key)
    .run()
  _memPauseSyncAt.delete(`${key}:${sessionId}`)

  return c.json({
    session: {
      id: srv.id,
      user: key,
      type: srv.type,
      formasiId: srv.formasi_id || null,
      formasiNama: srv.formasi_nama || null,
      startedAt: srv.started_at,
      endsAt,
      isTimed,
      durationSec: Number(srv.duration_sec || 0),
      remainingSec,
      elapsedSec: Number(srv.elapsed_sec || 0),
      unlocked: Number(srv.unlocked) === 1,
      freeCount: Number(srv.free_count || 10),
      ticketCost: Number(srv.ticket_cost || getTicketCost(srv.type)),
      items,
      answers,
      flags,
      current: Number(srv.current_idx || 0),
    },
  })
})

/**
 * Menghapus / membatalkan sesi ujian tertunda dari database D1.
 */
app.delete('/api/exams/session/:id', requireActiveUser, async (c) => {
  const key = c.get('authKey')
  const id = c.req.param('id')
  await c.env.DB.prepare(
    "DELETE FROM exam_sessions_server WHERE id = ? AND profile_key = ? AND status IN ('active', 'paused')"
  )
    .bind(id, key)
    .run()
  _memPauseSyncAt.delete(`${key}:${id}`)
  return c.json({ ok: true })
})

/**
 * Membuka soal 11..110 (atau 11..100) dari server dengan klaim atomik anti double-deduct (SEC-09).
 */
app.post('/api/exams/unlock', requireActiveUser, async (c) => {
  const key = c.get('authKey')
  const profile = c.get('authProfile')

  const body = await c.req.json().catch(() => ({}))
  const sessionId = String(body.sessionId || '')
  if (!sessionId) return c.json({ error: 'ID sesi tidak valid.' }, 400)

  const db = c.env.DB
  const [srvSession, payment] = await Promise.all([
    db.prepare('SELECT * FROM exam_sessions_server WHERE id = ? AND profile_key = ?').bind(sessionId, key).first(),
    getPaymentSetting(db, getSessionSecret(c)),
  ])

  if (!srvSession) return c.json({ error: 'Sesi ujian tidak ditemukan di server.' }, 404)
  if (!['active', 'paused'].includes(srvSession.status)) {
    return c.json({ error: 'Sesi ujian ini sudah selesai dan tidak dapat dibuka lagi.' }, 409)
  }
  if (
    Boolean(srvSession.is_timed) &&
    srvSession.status === 'active' &&
    Number(srvSession.ends_at || 0) > 0 &&
    Date.now() > Number(srvSession.ends_at) + 30_000
  ) {
    return c.json({ error: 'Batas waktu untuk sesi ujian ini sudah habis.' }, 400)
  }

  const ticketCost = Number(srvSession.ticket_cost || getTicketCost(srvSession.type))
  let ticketsRemaining = Number(profile.tickets || 0)

  if (Number(srvSession.unlocked) === 1) {
    // Sudah terbuka — tidak perlu potong tiket lagi
  } else if (!payment.enabled || ticketCost <= 0 || hasActiveUnlimited(profile)) {
    await db.prepare('UPDATE exam_sessions_server SET unlocked = 1 WHERE id = ? AND profile_key = ?').bind(sessionId, key).run()
  } else {
    // Potong tiket + catat ledger + buka sesi dalam 1 transaksi db.batch() ATOMIK (anti double-deduct & anti tiket hangus)
    const safeCost = Math.max(1, Math.floor(Number(ticketCost || 1)))
    const ledgerId = `ldg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
    const nowIso = new Date().toISOString()
    const reason = `Buka Penuh ${srvSession.type}${srvSession.formasi_nama ? ` (${srvSession.formasi_nama})` : ''}`

    const unlockBatch = await db.batch([
      db
        .prepare(
          `INSERT INTO ticket_ledger (id, profile_key, delta, balance_after, reason, ref_id, created_at)
           SELECT ?, p.name_key, ?, p.tickets - ?, ?, s.id, ?
           FROM profiles p
           JOIN exam_sessions_server s ON s.profile_key = p.name_key
           WHERE p.name_key = ? AND p.tickets >= ? AND s.id = ? AND s.unlocked = 0 AND s.status IN ('active', 'paused')`
        )
        .bind(ledgerId, -safeCost, safeCost, reason, nowIso, key, safeCost, sessionId),
      db
        .prepare(
          `UPDATE profiles
           SET tickets = tickets - ?
           WHERE name_key = ? AND tickets >= ?
             AND EXISTS (SELECT 1 FROM exam_sessions_server WHERE id = ? AND profile_key = ? AND unlocked = 0 AND status IN ('active', 'paused'))`
        )
        .bind(safeCost, key, safeCost, sessionId, key),
      db
        .prepare(
          `UPDATE exam_sessions_server
           SET unlocked = 1, updated_at = ?
           WHERE id = ? AND profile_key = ? AND unlocked = 0 AND status IN ('active', 'paused')
             AND EXISTS (SELECT 1 FROM ticket_ledger WHERE id = ?)`
        )
        .bind(nowIso, sessionId, key, ledgerId),
    ])

    const unlockedOk = Boolean(unlockBatch[2]?.meta && Number(unlockBatch[2].meta.changes || 0) === 1)
    if (!unlockedOk) {
      const [latestSess, latestProf] = await Promise.all([
        db.prepare('SELECT unlocked, status FROM exam_sessions_server WHERE id = ? AND profile_key = ?').bind(sessionId, key).first(),
        db.prepare('SELECT tickets FROM profiles WHERE name_key = ?').bind(key).first(),
      ])
      if (Number(latestSess?.unlocked) === 1) {
        ticketsRemaining = Number(latestProf?.tickets ?? ticketsRemaining)
      } else if (!['active', 'paused'].includes(latestSess?.status)) {
        return c.json({ error: 'Sesi ujian ini sudah selesai dan tidak dapat dibuka lagi.' }, 409)
      } else {
        const curT = Number(latestProf?.tickets ?? ticketsRemaining)
        return c.json(
          {
            error: `Saldo tiket Anda (${curT} tiket) belum cukup. Butuh ${safeCost} tiket untuk membuka penuh ujian ${srvSession.type}.`,
          },
          402
        )
      }
    } else {
      const latestProf = await db.prepare('SELECT tickets FROM profiles WHERE name_key = ?').bind(key).first()
      ticketsRemaining = Number(latestProf?.tickets ?? Math.max(0, ticketsRemaining - safeCost))
    }
  }

  const unlockedSess = { ...srvSession, unlocked: 1 }
  const fullItems = await hydrateSessionItems(db, unlockedSess, false)

  return c.json({
    unlocked: true,
    items: fullItems,
    answers: parseJsonSafe(unlockedSess.answers_json, {}),
    ticketsRemaining,
  })
})

/**
 * Pengumpulan & Penilaian Ujian Server-Authoritative (SEC-01):
 * Daftar soal, urutan opsi, tipe, formasi & status unlock diambil 100% dari exam_sessions_server di D1,
 * diklaim secara atomik menjadi 'finished' (anti-bypass, anti-spoof, anti double-submit).
 */
app.post('/api/exams/finish', requireActiveUser, async (c) => {
  const key = c.get('authKey')
  const db = c.env.DB

  const body = await c.req.json().catch(() => ({}))
  const sessionId = String(body.sessionId || '').trim()
  if (!sessionId) {
    return c.json({ error: 'ID sesi ujian wajib disertakan.' }, 400)
  }

  const srvSession = await db
    .prepare('SELECT * FROM exam_sessions_server WHERE id = ? AND profile_key = ?')
    .bind(sessionId, key)
    .first()
  if (!srvSession) {
    return c.json({ error: 'Sesi ujian tidak ditemukan atau bukan milik akun Anda.' }, 404)
  }
  const findExistingAttempt = async () => {
    const startedIsoLookup = new Date(Number(srvSession.started_at || 0)).toISOString()
    return db
      .prepare(
        'SELECT id, type, formasi_id, formasi_nama, started_at, finished_at, duration_sec, scores_json, total, max_skor, skala100, passed, answered_count, total_soal, correct_count, per_sub_json FROM attempts WHERE profile_key = ? AND type = ? AND started_at = ? ORDER BY finished_at DESC LIMIT 1'
      )
      .bind(key, String(srvSession.type || '').toUpperCase(), startedIsoLookup)
      .first()
  }

  if (!['active', 'paused'].includes(srvSession.status)) {
    const existing = await findExistingAttempt()
    if (existing) {
      return c.json({ attemptId: existing.id, attempt: mapAttemptSummary(existing), recovered: true })
    }
    return c.json({ error: 'Sesi ujian ini sudah pernah dikumpulkan sebelumnya.' }, 409)
  }

  const finishedMs = Date.now()
  const finishedIso = new Date(finishedMs).toISOString()
  _memPauseSyncAt.delete(`${key}:${sessionId}`)

  const type = String(srvSession.type || '').toUpperCase()
  const formasiId = srvSession.formasi_id || null
  const isUnlocked = Number(srvSession.unlocked) === 1
  const freeCount = Math.max(1, Number(srvSession.free_count || 10))
  const allServerItems = parseJsonSafe(srvSession.full_items_json, [])
  const authoritativeItems = isUnlocked ? allServerItems : allServerItems.slice(0, freeCount)

  if (!VALID_EXAM_TYPES.includes(type) || authoritativeItems.length === 0) {
    return c.json({ error: 'Data sesi ujian di server tidak valid.' }, 400)
  }

  // Tegakkan batas waktu sesi bertimer di server (toleransi jaringan 2 menit setelah ends_at).
  // Bila dikirim jauh melewati deadline ATAU sesi bertimer sedang berstatus 'paused' (anti-bypass timer offline),
  // abaikan body.answers baru dan nilai murni dari jawaban tersimpan di server.
  const isTimedSession = Boolean(srvSession.is_timed)
  const isPausedTimed = isTimedSession && srvSession.status === 'paused'
  const pastHardDeadline =
    isTimedSession &&
    srvSession.status === 'active' &&
    Number(srvSession.ends_at || 0) > 0 &&
    finishedMs > Number(srvSession.ends_at) + 120_000
  const useServerSavedOnly = pastHardDeadline || isPausedTimed

  // Ambil peta jawaban (dari client selama sesi aktif dalam batas waktu, atau dari answers_json server bila lewat deadline/jeda)
  const answerMap = {}
  if (!useServerSavedOnly && body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers)) {
    for (const [k, v] of Object.entries(body.answers)) {
      const idx = Number(k)
      if (Number.isInteger(idx) && idx >= 0 && v !== null && v !== undefined) {
        const val = Number(v)
        if (Number.isInteger(val) && val >= 0 && val <= 4) answerMap[idx] = val
      }
    }
  } else if (!useServerSavedOnly && Array.isArray(body.items)) {
    body.items.forEach((it, idx) => {
      if (it && it.answer !== null && it.answer !== undefined) {
        const val = Number(it.answer)
        if (Number.isInteger(val) && val >= 0 && val <= 4) answerMap[idx] = val
      }
    })
  } else {
    // Fallback terakhir / mode lewat deadline atau sesi paused: jawaban tersimpan di server saat pause/sync
    const saved = parseJsonSafe(srvSession.answers_json, {})
    for (const [k, v] of Object.entries(saved || {})) {
      const idx = Number(k)
      const val = Number(v)
      if (Number.isInteger(idx) && Number.isInteger(val) && val >= 0 && val <= 4) answerMap[idx] = val
    }
  }

  const ids = [...new Set(authoritativeItems.map((it) => it.id).filter(Boolean))]
  const qMap = new Map()
  const CHUNK = 80
  for (let i = 0; i < ids.length; i += CHUNK) {
    const slice = ids.slice(i, i + CHUNK)
    const placeholders = slice.map(() => '?').join(',')
    const qRes = await db
      .prepare(`SELECT id, kategori, subkategori, opsi_json FROM questions WHERE id IN (${placeholders})`)
      .bind(...slice)
      .all()
    for (const q of qRes.results || []) {
      qMap.set(q.id, {
        kategori: q.kategori,
        subkategori: q.subkategori,
        opsi: parseJsonSafe(q.opsi_json, []),
      })
    }
  }

  let durasiMenit = Math.max(1, Math.round(Number(srvSession.duration_sec || 6000) / 60))
  let maxSkor = SKD.maxSkor
  let formasiNama = srvSession.formasi_nama || null
  const scores =
    type === 'SKD' || type === 'LATIHAN_SKD'
      ? { TWK: 0, TIU: 0, TKP: 0 }
      : SUBTEST_EXAMS[type]
        ? { [type]: 0 }
        : { SKB: 0 }

  if (type === 'LATIHAN_SKD') {
    const drill = getSkdDrill(formasiId)
    durasiMenit = drill.durasiMenit
    maxSkor = drill.maxSkor
    formasiNama = formasiNama || drill.nama
  } else if (type === 'SKD') {
    const pack = getExamPack('SKD', formasiId)
    durasiMenit = SKD.durasiMenit
    maxSkor = SKD.maxSkor
    formasiNama = formasiNama || pack?.nama || 'SKD Full #1'
  } else if (SUBTEST_EXAMS[type]) {
    const pack = getExamPack(type, formasiId)
    durasiMenit = SUBTEST_EXAMS[type].durasiMenit
    maxSkor = SUBTEST_EXAMS[type].maxSkor
    formasiNama = formasiNama || pack?.nama || `${type} #1`
  } else if (type === 'SKB') {
    const fRow = await db.prepare('SELECT * FROM formasi WHERE id = ?').bind(formasiId).first()
    if (fRow) {
      durasiMenit = fRow.durasi_menit
      maxSkor = fRow.max_skor
      formasiNama = formasiNama || fRow.nama
    } else {
      durasiMenit = 90
      maxSkor = 500
      formasiNama = formasiNama || 'Pranata Komputer'
    }
  }

  const perSub = {}
  let answeredCount = 0
  let correctCount = 0

  const scoredItems = authoritativeItems.map((it, idx) => {
    const q = qMap.get(it.id)
    const order = Array.isArray(it.order) && it.order.length === 5 ? it.order : [0, 1, 2, 3, 4]
    const answer = answerMap[idx] !== undefined ? answerMap[idx] : null
    let skor = 0

    if (q) {
      const subKey = q.subkategori
      if (!perSub[subKey]) {
        perSub[subKey] = { kategori: q.kategori, benar: 0, total: 0, skor: 0, max: 0 }
      }
      perSub[subKey].total += 1
      perSub[subKey].max += 5

      if (answer !== null && answer >= 0 && answer < order.length) {
        answeredCount += 1
        const origIdx = order[answer]
        skor = Number(q.opsi[origIdx]?.skor || 0)
        scores[q.kategori] = (scores[q.kategori] || 0) + skor
        perSub[subKey].skor += skor
        if (skor === 5) {
          perSub[subKey].benar += 1
          correctCount += 1
        }
      }
    }

    return { id: it.id, order, answer, skor }
  })

  const actualMaxSkor = authoritativeItems.length * 5
  const effectiveMaxSkor = actualMaxSkor > 0 ? actualMaxSkor : maxSkor
  const total = Object.values(scores).reduce((s, v) => s + v, 0)
  const skala100 = Number(((total / effectiveMaxSkor) * 100).toFixed(2))
  const passed =
    type === 'SKD'
      ? isUnlocked && SKD.bagian.every((bag) => (scores[bag.kategori] || 0) >= bag.passingGrade)
      : type === 'LATIHAN_SKD'
        ? skala100 >= 70
        : SUBTEST_EXAMS[type]
          ? isUnlocked && (scores[type] || 0) >= SUBTEST_EXAMS[type].passingGrade
          : isUnlocked && skala100 >= 60

  const startedAtMs = Number(srvSession.started_at || finishedMs)
  const isTimed = Boolean(srvSession.is_timed)
  const maxDurSec = Number(srvSession.duration_sec || durasiMenit * 60)
  const rawElapsed = Number(body.elapsedSec)
  const clientElapsed = Number.isFinite(rawElapsed) && rawElapsed > 0 ? rawElapsed : 0
  const storedRem = Math.max(0, Math.min(maxDurSec, Number(srvSession.remaining_sec ?? maxDurSec)))
  const serverElapsed = isTimed
    ? srvSession.status === 'active' && Number(srvSession.ends_at || 0) > 0
      ? Math.max(0, maxDurSec - Math.max(0, Math.floor((Number(srvSession.ends_at) - finishedMs) / 1000)))
      : Math.max(0, maxDurSec - storedRem)
    : Math.max(Number(srvSession.elapsed_sec || 0), Math.round((finishedMs - startedAtMs) / 1000))
  const durationSec = isTimed
    ? Math.min(maxDurSec, Math.max(1, Math.round(Math.max(serverElapsed, Number(srvSession.elapsed_sec || 0), clientElapsed))))
    : Math.min(86400, Math.max(1, Math.round(Math.max(clientElapsed, Number(srvSession.elapsed_sec || 0)))))

  const attemptId = `att_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`
  const startedIso = new Date(startedAtMs).toISOString()

  // Simpan hasil + kunci sesi menjadi 'finished' secara 100% ATOMIK dalam 1 transaksi db.batch().
  // Jika gagal di tengah jalan, status tetap aktif agar user bisa retry tanpa kehilangan ujian;
  // jika 2 request submit bersamaan, hanya 1 yang tercatat dan request kedua otomatis memulihkan attempt pertama.
  const finishBatch = await db.batch([
    db
      .prepare(
        `INSERT INTO attempts (
          id, profile_key, type, formasi_id, formasi_nama,
          started_at, finished_at, duration_sec,
          scores_json, total, max_skor, skala100, passed,
          answered_count, total_soal, correct_count,
          per_sub_json, items_json
        )
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        FROM exam_sessions_server
        WHERE id = ? AND profile_key = ? AND status IN ('active', 'paused')`
      )
      .bind(
        attemptId,
        key,
        type,
        formasiId,
        formasiNama,
        startedIso,
        finishedIso,
        durationSec,
        JSON.stringify(scores),
        total,
        effectiveMaxSkor,
        skala100,
        passed ? 1 : 0,
        answeredCount,
        authoritativeItems.length,
        correctCount,
        JSON.stringify(perSub),
        JSON.stringify(scoredItems),
        sessionId,
        key
      ),
    db
      .prepare(
        "UPDATE exam_sessions_server SET status = 'finished', updated_at = ? WHERE id = ? AND profile_key = ? AND status IN ('active', 'paused')"
      )
      .bind(finishedIso, sessionId, key),
    db.prepare('UPDATE profiles SET last_seen_at = ? WHERE name_key = ?').bind(finishedIso, key),
  ])

  const committed = Boolean(finishBatch[1]?.meta && Number(finishBatch[1].meta.changes || 0) === 1)
  if (!committed) {
    const existing = await findExistingAttempt()
    if (existing) {
      return c.json({ attemptId: existing.id, attempt: mapAttemptSummary(existing), recovered: true })
    }
    return c.json({ error: 'Sesi ujian ini sudah selesai diproses.' }, 409)
  }

  return c.json({
    attemptId,
    attempt: {
      id: attemptId,
      type,
      formasiId,
      formasiNama,
      startedAt: startedIso,
      finishedAt: finishedIso,
      durationSec,
      scores,
      total,
      maxSkor: effectiveMaxSkor,
      skala100,
      passed,
      answeredCount,
      totalSoal: authoritativeItems.length,
      correctCount,
      perSub,
    },
  })
})

/* ============================================================================
 * PEMBAYARAN MIDTRANS, RIWAYAT TIKET & SISTEM REFERRAL (40% / 60%)
 * ========================================================================== */

function computeQrisExpiresAt(method, createdAt) {
  if (method !== 'qris_dynamic' || !createdAt) return null
  const ms = new Date(createdAt).getTime()
  if (!Number.isFinite(ms)) return null
  return new Date(ms + QRIS_ORDER_TTL_MS).toISOString()
}

function computeQrisRemainingSec(method, createdAt) {
  if (method !== 'qris_dynamic' || !createdAt) return null
  const ms = new Date(createdAt).getTime()
  if (!Number.isFinite(ms)) return null
  return Math.max(0, Math.floor((ms + QRIS_ORDER_TTL_MS - Date.now()) / 1000))
}

async function expireStalePendingOrders(db, profileKey = null) {
  const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  // Order QRIS kode unik kadaluarsa otomatis setelah 2 jam agar slot kode unik tetap segar
  const cutoffQris2h = new Date(Date.now() - QRIS_ORDER_TTL_MS).toISOString()
  const stmts = profileKey
    ? [
        db
          .prepare("UPDATE orders SET status = 'cancelled' WHERE profile_key = ? AND status = 'pending' AND method = 'qris_dynamic' AND created_at < ?")
          .bind(profileKey, cutoffQris2h),
        db
          .prepare("UPDATE orders SET status = 'cancelled' WHERE profile_key = ? AND status = 'pending' AND created_at < ?")
          .bind(profileKey, cutoff24h),
      ]
    : [
        db
          .prepare("UPDATE orders SET status = 'cancelled' WHERE status = 'pending' AND method = 'qris_dynamic' AND created_at < ?")
          .bind(cutoffQris2h),
        db
          .prepare("UPDATE orders SET status = 'cancelled' WHERE status = 'pending' AND created_at < ?")
          .bind(cutoff24h),
      ]
  const res = await db.batch(stmts).catch(() => [])
  return res.some((r) => Number(r?.meta?.changes || 0) > 0)
}

app.get('/api/tickets/history', requireActiveUser, async (c) => {
  const key = c.get('authKey')
  const db = c.env.DB

  const fetchHistory = () =>
    Promise.all([
      db.prepare('SELECT tickets, is_vip_buyer FROM profiles WHERE name_key = ?').bind(key).first(),
      db
        .prepare(
          'SELECT id, profile_key, package_name, tickets_grant, amount, unique_code, total_pay, method, status, payment_url, qris_payload, created_at, paid_at FROM orders WHERE profile_key = ? ORDER BY created_at DESC LIMIT 50'
        )
        .bind(key)
        .all(),
      db
        .prepare(
          'SELECT id, delta, balance_after, reason, ref_id, created_at FROM ticket_ledger WHERE profile_key = ? ORDER BY created_at DESC LIMIT 50'
        )
        .bind(key)
        .all(),
    ])

  let [profile, ordersRes, ledgerRes] = await fetchHistory()

  // Sinkronisasi Midtrans lebih dulu SEBELUM auto-expire lokal agar VA yang dibayar mepet 24 jam tetap terdeteksi lunas
  const pendingMidtrans = (ordersRes.results || [])
    .filter((o) => o.status === 'pending' && (o.method === 'midtrans_live' || o.method === 'midtrans_sandbox'))
    .slice(0, 3)
  let changedAny = false
  if (pendingMidtrans.length > 0) {
    const changedList = await Promise.all(
      pendingMidtrans.map((o) => syncPendingOrderWithMidtrans(c, db, o, false))
    )
    changedAny = changedList.some(Boolean)
  }

  const expiredAny = await expireStalePendingOrders(db, key)
  if (changedAny || expiredAny) {
    ;[profile, ordersRes, ledgerRes] = await fetchHistory()
  }

  return c.json({
    tickets: Number(profile?.tickets || 0),
    isVipBuyer: Boolean(profile?.is_vip_buyer),
    orders: (ordersRes.results || []).map((o) => ({
      id: o.id,
      packageName: o.package_name,
      ticketsGrant: Number(o.tickets_grant || 0),
      amount: Number(o.amount || 0),
      uniqueCode: Number(o.unique_code || 0),
      totalPay: Number(o.total_pay || 0),
      method: o.method,
      status: o.status,
      paymentUrl: o.payment_url || null,
      qrisPayload: o.method === 'qris_dynamic' && o.status === 'pending' ? (o.qris_payload || null) : null,
      expiresAt: computeQrisExpiresAt(o.method, o.created_at),
      remainingSec: computeQrisRemainingSec(o.method, o.created_at),
      createdAt: o.created_at,
      paidAt: o.paid_at,
    })),
    ledger: (ledgerRes.results || []).map((l) => ({
      id: l.id,
      delta: Number(l.delta || 0),
      balanceAfter: Number(l.balance_after || 0),
      reason: l.reason,
      refId: l.ref_id,
      createdAt: l.created_at,
    })),
  })
})

app.get('/api/referrals/me', requireActiveUser, async (c) => {
  const key = c.get('authKey')
  const db = c.env.DB

  const [profile, refSettings] = await Promise.all([
    db
      .prepare('SELECT name_key, display_name, referral_enabled, referral_code, referral_pct FROM profiles WHERE name_key = ?')
      .bind(key)
      .first(),
    getReferralSettings(db, getSessionSecret(c)),
  ])
  if (!profile) return c.json({ error: 'Akun tidak ditemukan.' }, 404)

  const enabled = Boolean(profile.referral_enabled)
  const code = profile.referral_code || null
  const partnerPct =
    profile.referral_pct !== null && profile.referral_pct !== undefined
      ? clampReferralPct(profile.referral_pct, refSettings.partnerPct)
      : refSettings.partnerPct
  const platformPct = Math.round((100 - partnerPct) * 10) / 10

  const [refUsersRes, commRes, wdRes, balance, refCountRow, commAggRow] = await Promise.all([
    db
      .prepare(
        `SELECT
          p.name_key, p.display_name, p.created_at, p.is_vip_buyer,
          COALESCE(SUM(CASE WHEN rc.id IS NOT NULL THEN rc.order_amount ELSE 0 END), 0) AS total_spent,
          COALESCE(SUM(CASE WHEN rc.id IS NOT NULL THEN rc.commission_amount ELSE 0 END), 0) AS total_commission,
          COUNT(rc.id) AS paid_orders
        FROM profiles p
        LEFT JOIN referral_commissions rc ON rc.referred_key = p.name_key AND rc.referrer_key = ?
        WHERE p.referred_by = ?
        GROUP BY p.name_key
        ORDER BY p.created_at DESC
        LIMIT 200`
      )
      .bind(key, key)
      .all(),
    db
      .prepare(
        'SELECT id, order_id, referred_name, package_name, order_amount, commission_pct, commission_amount, platform_amount, payout_status, paid_at, note, created_at FROM referral_commissions WHERE referrer_key = ? ORDER BY created_at DESC LIMIT 200'
      )
      .bind(key)
      .all(),
    db
      .prepare(
        'SELECT id, method, dana_number, dana_name, amount, status, admin_note, email_sent, created_at, processed_at FROM referral_withdrawals WHERE profile_key = ? ORDER BY created_at DESC LIMIT 100'
      )
      .bind(key)
      .all(),
    computePartnerBalance(db, key),
    db
      .prepare(
        `SELECT
          COUNT(*) AS total_referred,
          SUM(CASE WHEN is_vip_buyer = 1 OR EXISTS (SELECT 1 FROM referral_commissions rc WHERE rc.referred_key = profiles.name_key AND rc.referrer_key = ?) THEN 1 ELSE 0 END) AS vip_referred
         FROM profiles
         WHERE referred_by = ?`
      )
      .bind(key, key)
      .first(),
    db
      .prepare(
        `SELECT
          COALESCE(SUM(order_amount), 0) AS total_sales,
          COALESCE(SUM(commission_amount), 0) AS total_commission,
          COALESCE(SUM(CASE WHEN payout_status = 'paid' THEN commission_amount ELSE 0 END), 0) AS paid_commission
         FROM referral_commissions
         WHERE referrer_key = ?`
      )
      .bind(key)
      .first(),
  ])

  const referredUsers = (refUsersRes.results || []).map((r) => ({
    key: r.name_key,
    name: r.display_name,
    joinedAt: r.created_at,
    isVip: Boolean(r.is_vip_buyer) || Number(r.paid_orders || 0) > 0,
    paidOrders: Number(r.paid_orders || 0),
    totalSpent: Number(r.total_spent || 0),
    commissionEarned: Number(r.total_commission || 0),
  }))

  const commissions = (commRes.results || []).map((r) => ({
    id: r.id,
    orderId: r.order_id,
    referredName: r.referred_name,
    packageName: r.package_name,
    orderAmount: Number(r.order_amount || 0),
    commissionPct: Number(r.commission_pct || REFERRAL_PARTNER_PCT),
    commissionAmount: Number(r.commission_amount || 0),
    platformAmount: Number(r.platform_amount || 0),
    payoutStatus: r.payout_status === 'paid' ? 'paid' : 'unpaid',
    paidAt: r.paid_at || null,
    note: r.note || '',
    createdAt: r.created_at,
  }))

  const withdrawals = (wdRes.results || []).map((w) => ({
    id: w.id,
    method: w.method || 'DANA',
    danaNumber: w.dana_number,
    danaName: w.dana_name,
    amount: Number(w.amount || 0),
    status: ['proses', 'sukses', 'ditolak'].includes(w.status) ? w.status : 'proses',
    adminNote: w.admin_note || '',
    emailSent: Boolean(w.email_sent),
    createdAt: w.created_at,
    processedAt: w.processed_at || null,
  }))

  const totalSales = Number(commAggRow?.total_sales || 0)
  const totalCommission40 = Number(commAggRow?.total_commission || 0)
  const paidCommission = Number(commAggRow?.paid_commission || 0)
  const unpaidCommission = Math.max(0, totalCommission40 - paidCommission)
  const totalReferred = Number(refCountRow?.total_referred || 0)
  const vipReferred = Number(refCountRow?.vip_referred || 0)

  return c.json({
    enabled,
    code,
    partnerPct,
    platformPct,
    isCustomPct: profile.referral_pct !== null && profile.referral_pct !== undefined,
    balance,
    stats: {
      totalReferred,
      vipReferred,
      totalSales,
      totalCommission40,
      totalCommission: totalCommission40,
      paidCommission,
      unpaidCommission,
      currentBalance: balance.currentBalance,
      availableToWithdraw: balance.availableToWithdraw,
      withdrawnSuccess: balance.withdrawnSuccess,
      withdrawnPending: balance.withdrawnPending,
    },
    referredUsers,
    commissions,
    withdrawals,
  })
})

/**
 * Mitra mengajukan penarikan (Withdraw) saldo referral khusus melalui DANA.
 * Dilindungi partial unique index idx_wd_one_pending + INSERT...SELECT atomik (SEC-05 anti double-withdraw).
 */
app.post('/api/referrals/withdraw', requireActiveUser, async (c) => {
  const key = c.get('authKey')
  const profile = c.get('authProfile')

  if (!profile.referral_enabled) {
    return c.json({ error: 'Fitur referral belum diaktifkan pada akun Anda.' }, 403)
  }

  const db = c.env.DB
  const wdBucket = `wd:${key}`
  const rlWd = await checkRateLimit(db, wdBucket, 5, 15 * 60 * 1000, false)
  if (!rlWd.allowed) {
    return c.json(
      { error: `Terlalu banyak percobaan pengajuan withdraw. Coba lagi dalam ${rlWd.retryAfterMin} menit.` },
      429
    )
  }

  const body = await c.req.json().catch(() => ({}))
  const danaNumber = normalizeDanaNumber(body.danaNumber)
  const danaName = String(body.danaName || '').trim().replace(/\s+/g, ' ')
  const amount = Math.floor(Number(body.amount || 0))

  if (!isValidDanaNumber(danaNumber)) {
    return c.json({ error: 'Masukkan nomor HP DANA yang valid (diawali 08, 10–15 digit angka).' }, 400)
  }
  if (danaName.length < 2 || danaName.length > 60) {
    return c.json({ error: 'Masukkan nama pemilik akun DANA (2–60 karakter).' }, 400)
  }
  if (!Number.isFinite(amount) || amount < 1000) {
    return c.json({ error: 'Nominal penarikan minimal Rp 1.000.' }, 400)
  }

  await checkRateLimit(db, wdBucket, 5, 15 * 60 * 1000, true)

  const [refSettings, pendingExists] = await Promise.all([
    getReferralSettings(db, getSessionSecret(c)),
    db
      .prepare("SELECT id FROM referral_withdrawals WHERE profile_key = ? AND status = 'proses' LIMIT 1")
      .bind(key)
      .first(),
  ])

  if (pendingExists) {
    return c.json(
      { error: 'Anda masih memiliki pengajuan withdraw berstatus PROSES. Tunggu selesai diproses Admin sebelum mengajukan lagi.' },
      409
    )
  }

  const wdId = `wd_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
  const now = new Date().toISOString()

  // Insert atomik dengan verifikasi saldo langsung di SQL + partial unique index (SEC-05)
  let insRes
  try {
    insRes = await db
      .prepare(
        `INSERT INTO referral_withdrawals (
          id, profile_key, profile_name, profile_email, method,
          dana_number, dana_name, amount, status, admin_note,
          email_sent, email_error, created_at
        )
        SELECT ?, ?, ?, ?, 'DANA', ?, ?, ?, 'proses', '', 0, '', ?
        WHERE (
          COALESCE((SELECT SUM(commission_amount) FROM referral_commissions WHERE referrer_key = ?), 0)
          - COALESCE((SELECT SUM(amount) FROM referral_withdrawals WHERE profile_key = ? AND status IN ('sukses', 'proses')), 0)
        ) >= ?`
      )
      .bind(
        wdId,
        key,
        profile.display_name,
        profile.email || null,
        danaNumber,
        danaName,
        amount,
        now,
        key,
        key,
        amount
      )
      .run()
  } catch (err) {
    if (String(err?.message || '').toLowerCase().includes('unique')) {
      return c.json(
        { error: 'Pengajuan withdraw lain sedang dalam proses. Tunggu selesai sebelum mengajukan lagi.' },
        409
      )
    }
    throw err
  }

  if (!insRes.meta || Number(insRes.meta.changes || 0) !== 1) {
    const balance = await computePartnerBalance(db, key)
    return c.json(
      {
        error: `Nominal penarikan (Rp ${amount.toLocaleString('id-ID')}) melebihi saldo yang dapat ditarik (Rp ${balance.availableToWithdraw.toLocaleString('id-ID')}).`,
      },
      400
    )
  }

  const emailRes = await sendWithdrawEmailNotification(c, refSettings, {
    id: wdId,
    profileKey: key,
    profileName: profile.display_name,
    profileEmail: profile.email || null,
    danaNumber,
    danaName,
    amount,
    createdAt: now,
  })

  await db
    .prepare('UPDATE referral_withdrawals SET email_sent = ?, email_error = ? WHERE id = ?')
    .bind(emailRes.sent ? 1 : 0, String(emailRes.error || '').slice(0, 200), wdId)
    .run()

  const nextBalance = await computePartnerBalance(db, key)

  return c.json({
    ok: true,
    withdrawal: {
      id: wdId,
      method: 'DANA',
      danaNumber,
      danaName,
      amount,
      status: 'proses',
      adminNote: '',
      emailSent: emailRes.sent,
      createdAt: now,
      processedAt: null,
    },
    balance: nextBalance,
    emailSent: emailRes.sent,
    notifyEmail: refSettings.notifyEmail,
  })
})

/**
 * Form Dukungan / Kontak Kami: kategori (Bug Sistem, Akun, Request Formasi, dll) + lampiran khusus JPG/PNG aman.
 * Mengirim langsung ke email Admin dengan Reply-To ke pengirim.
 */
app.post('/api/support', async (c) => {
  const db = c.env.DB
  const signals = await getClientSignals(c, false)
  const ipKey = signals.rawIpHashForGuard || signals.ipHash || 'unknown'

  // Rate limit anti-spam: maks 5 pesan per 15 menit per IP
  const sinceIso = new Date(Date.now() - 15 * 60 * 1000).toISOString()
  const recentRow = await db
    .prepare('SELECT COUNT(*) AS cnt FROM support_tickets WHERE ip_hash = ? AND created_at >= ?')
    .bind(ipKey, sinceIso)
    .first()
  if (Number(recentRow?.cnt || 0) >= 5) {
    return c.json({ error: 'Terlalu banyak pengiriman pesan dalam 15 menit terakhir. Silakan coba lagi sebentar.' }, 429)
  }

  const body = await c.req.json().catch(() => ({}))
  const senderName = String(body.name || '').trim().replace(/\s+/g, ' ')
  const senderEmail = normalizeEmail(body.email)
  const category = SUPPORT_CATEGORIES.includes(String(body.category || ''))
    ? String(body.category)
    : 'Saran & Lainnya'
  const subject = String(body.subject || '').trim().replace(/\s+/g, ' ')
  const message = String(body.message || '').trim()

  if (senderName.length < 2 || senderName.length > 60) {
    return c.json({ error: 'Nama pengirim harus 2–60 karakter.' }, 400)
  }
  if (!isValidEmail(senderEmail)) {
    return c.json({ error: 'Masukkan alamat email aktif yang valid agar kami bisa membalas.' }, 400)
  }
  if (subject.length < 4 || subject.length > 120) {
    return c.json({ error: 'Subjek pesan harus 4–120 karakter.' }, 400)
  }
  if (message.length < 10 || message.length > 3000) {
    return c.json({ error: 'Isi pesan harus 10–3.000 karakter.' }, 400)
  }

  const attCheck = validateStrictJpgPngAttachment(body.attachment || null)
  if (!attCheck.ok) {
    return c.json({ error: attCheck.error }, 400)
  }
  const verifiedAttachment = attCheck.value

  const userRes = await resolveActiveUser(c)
  const profileKey = userRes.profile?.name_key || null
  const ticketId = `sup_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
  const now = new Date().toISOString()
  const refSettings = await getReferralSettings(db, getSessionSecret(c))

  const ticket = {
    id: ticketId,
    profileKey,
    senderName,
    senderEmail,
    category,
    subject,
    message,
    createdAt: now,
  }

  const emailRes = await sendSupportEmailNotification(c, refSettings, ticket, verifiedAttachment)

  await db
    .prepare(
      `INSERT INTO support_tickets (
        id, profile_key, sender_name, sender_email, category, subject, message,
        has_attachment, attachment_name, email_sent, email_error, ip_hash, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      ticketId,
      profileKey,
      senderName,
      senderEmail,
      category,
      subject,
      message,
      verifiedAttachment ? 1 : 0,
      verifiedAttachment?.filename || null,
      emailRes.sent ? 1 : 0,
      String(emailRes.error || '').slice(0, 200),
      ipKey,
      now
    )
    .run()

  return c.json({
    ok: true,
    ticketId,
    emailSent: emailRes.sent,
    attachmentName: verifiedAttachment?.filename || null,
  })
})

app.post('/api/payments/orders', requireActiveUser, async (c) => {
  const key = c.get('authKey')
  const profile = c.get('authProfile')

  const body = await c.req.json().catch(() => ({}))
  const packageId = String(body.packageId || '').trim()
  if (!packageId) return c.json({ error: 'ID paket tiket wajib dipilih.' }, 400)
  const sessionId = body.sessionId ? String(body.sessionId) : null

  const db = c.env.DB
  const ordBucket = `ord:${key}`
  const rlOrd = await checkRateLimit(db, ordBucket, 6, 10 * 60 * 1000, false)
  if (!rlOrd.allowed) {
    return c.json(
      { error: `Terlalu banyak pembuatan pesanan dalam waktu singkat. Coba lagi dalam ${rlOrd.retryAfterMin} menit.` },
      429
    )
  }

  await expireStalePendingOrders(db, key)
  const [payment, pendingCountRow] = await Promise.all([
    getPaymentSetting(db, getSessionSecret(c)),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE profile_key = ? AND status = 'pending'")
      .bind(key)
      .first(),
  ])

  if (!payment.enabled) {
    return c.json(
      { error: 'Pembelian tiket sedang dinonaktifkan karena seluruh simulasi saat ini dapat diakses gratis.' },
      400
    )
  }

  // Batasi maksimal 3 order pending aktif per akun (SEC-10 anti-spam Snap)
  if (Number(pendingCountRow?.cnt || 0) >= 3) {
    return c.json(
      { error: 'Anda masih memiliki 3 pesanan tertunda. Selesaikan atau batalkan salah satu pesanan di Riwayat Pembelian sebelum membuat pesanan baru.' },
      429
    )
  }

  const pkg = (payment.packages || []).find((p) => p.id === packageId)
  if (!pkg) return c.json({ error: 'Paket tiket tidak valid atau tidak ditemukan.' }, 400)

  await checkRateLimit(db, ordBucket, 6, 10 * 60 * 1000, true)

  const orderId = `ORD-${Date.now().toString(36).toUpperCase()}-${randomHex(2).toUpperCase()}`
  const amount = Math.max(1000, Number(pkg.price || 2000))
  const ticketsGrant = Math.max(1, Number(pkg.tickets || 1))
  const isQrisMode = payment.mode === 'qris_dynamic'
  const serverKey = getMidtransServerKey(c, payment)
  const useMidtrans = !isQrisMode && Boolean(serverKey)

  let uniqueCode = 0
  let totalPay = amount
  let paymentUrl = null
  let qrisPayload = null
  let method = isQrisMode ? 'qris_dynamic' : useMidtrans ? payment.mode : 'midtrans_pending_key'
  let midtransWarning = ''
  const now = new Date().toISOString()

  if (isQrisMode) {
    if (!payment.qrisStaticPayload) {
      return c.json(
        { error: 'QRIS Mandiri belum dikonfigurasi oleh Admin. Silakan hubungi Admin atau coba lagi sebentar.' },
        400
      )
    }
    await expireStalePendingOrders(db, null)
    const cooldownIso = new Date(Date.now() - QRIS_CODE_COOLDOWN_MS).toISOString()
    const recentTotalsRes = await db
      .prepare(
        `SELECT total_pay FROM orders
         WHERE method = 'qris_dynamic'
           AND (status = 'pending' OR created_at >= ? OR (paid_at IS NOT NULL AND paid_at >= ?))`
      )
      .bind(cooldownIso, cooldownIso)
      .all()
    const usedTotals = new Set((recentTotalsRes.results || []).map((r) => Number(r.total_pay || 0)))

    const pickUnusedCode = () => {
      const randBuf = new Uint16Array(16)
      crypto.getRandomValues(randBuf)
      for (let i = 0; i < randBuf.length; i++) {
        const candidate = 11 + (randBuf[i] % 489) // kode unik 11..499
        if (!usedTotals.has(amount + candidate)) return candidate
      }
      for (let cCode = 11; cCode <= 999; cCode++) {
        if (!usedTotals.has(amount + cCode)) return cCode
      }
      return 0
    }

    let inserted = false
    for (let attempt = 0; attempt < 6; attempt++) {
      uniqueCode = pickUnusedCode()
      if (!uniqueCode) {
        return c.json({ error: 'Antrean pembayaran sedang penuh. Silakan coba beberapa menit lagi.' }, 503)
      }
      totalPay = amount + uniqueCode
      try {
        qrisPayload = buildDynamicQris(payment.qrisStaticPayload, totalPay)
      } catch (err) {
        return c.json({ error: err.message || 'Gagal membuat QRIS Dinamis. Periksa konfigurasi QRIS di Panel Admin.' }, 500)
      }
      try {
        await db
          .prepare(
            `INSERT INTO orders (
              id, profile_key, profile_name, package_id, package_name,
              tickets_grant, unlimited_days, amount, unique_code, total_pay,
              method, status, session_id, payment_url, qris_payload, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
          )
          .bind(
            orderId,
            key,
            profile.display_name,
            pkg.id,
            pkg.name,
            ticketsGrant,
            amount,
            uniqueCode,
            totalPay,
            method,
            sessionId,
            paymentUrl,
            qrisPayload,
            now
          )
          .run()
        inserted = true
        break
      } catch (err) {
        if (String(err?.message || '').toLowerCase().includes('unique')) {
          usedTotals.add(totalPay)
          continue
        }
        throw err
      }
    }
    if (!inserted) {
      return c.json({ error: 'Terjadi bentrok antrean pembayaran. Silakan klik beli sekali lagi.' }, 409)
    }
  } else {
    if (useMidtrans) {
      const endpoint =
        payment.mode === 'midtrans_live'
          ? 'https://app.midtrans.com/snap/v1/transactions'
          : 'https://app.sandbox.midtrans.com/snap/v1/transactions'
      const authHeader = 'Basic ' + btoa(`${serverKey}:`)
      const mtRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          transaction_details: { order_id: orderId, gross_amount: totalPay },
          customer_details: { first_name: profile.display_name, email: profile.email || undefined },
          item_details: [{ id: pkg.id, price: totalPay, quantity: 1, name: String(pkg.name || 'Paket Tiket').slice(0, 50) }],
        }),
      })
      if (mtRes.ok) {
        const mtData = await mtRes.json()
        paymentUrl = mtData.redirect_url || null
        qrisPayload = mtData.token || null
      } else {
        const errData = await mtRes.json().catch(() => ({}))
        midtransWarning =
          (Array.isArray(errData.error_messages) ? errData.error_messages.join(', ') : '') ||
          'Gagal menghubungi Midtrans Snap. Periksa Server Key & mode Sandbox/Live di Panel Admin.'
        return c.json({ error: midtransWarning }, 502)
      }
    }

    await db
      .prepare(
        `INSERT INTO orders (
          id, profile_key, profile_name, package_id, package_name,
          tickets_grant, unlimited_days, amount, unique_code, total_pay,
          method, status, session_id, payment_url, qris_payload, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
      )
      .bind(
        orderId,
        key,
        profile.display_name,
        pkg.id,
        pkg.name,
        ticketsGrant,
        amount,
        uniqueCode,
        totalPay,
        method,
        sessionId,
        paymentUrl,
        qrisPayload,
        now
      )
      .run()
  }

  return c.json({
    order: {
      id: orderId,
      packageId: pkg.id,
      packageName: pkg.name,
      ticketsGrant,
      amount,
      uniqueCode,
      totalPay,
      method,
      status: 'pending',
      paymentUrl,
      qrisPayload: isQrisMode ? qrisPayload : null,
      qrisMerchantName: isQrisMode ? payment.qrisMerchantName || '' : '',
      expiresAt: computeQrisExpiresAt(method, now),
      remainingSec: computeQrisRemainingSec(method, now),
      snapToken: isQrisMode ? null : qrisPayload,
      createdAt: now,
    },
    midtransReady: useMidtrans,
    qrisReady: isQrisMode && Boolean(qrisPayload),
    whatsappConfirm: payment.whatsappConfirm || '',
  })
})

const _midtransStatusCheckAt = new Map()

function resolveMidtransBaseUrlForOrder(order, serverKey, activeMode) {
  if (!order || !serverKey) return null
  if (order.method !== 'midtrans_live' && order.method !== 'midtrans_sandbox') return null
  const keyIsSandbox = String(serverKey).startsWith('SB-')
  const orderIsSandbox = order.method === 'midtrans_sandbox'
  if (orderIsSandbox && (!keyIsSandbox || activeMode === 'midtrans_live')) return null
  if (!orderIsSandbox && keyIsSandbox) return null
  return orderIsSandbox ? 'https://api.sandbox.midtrans.com/v2' : 'https://api.midtrans.com/v2'
}

async function syncPendingOrderWithMidtrans(c, db, order, force = false) {
  if (!order || order.status !== 'pending') return false
  const payment = await getPaymentSetting(db, getSessionSecret(c))
  const serverKey = getMidtransServerKey(c, payment)
  const baseUrl = resolveMidtransBaseUrlForOrder(order, serverKey, payment.mode)
  if (!baseUrl) return false

  // Throttle cek Status API: 5 dtk untuk auto-poll, 1.5 dtk untuk klik manual (?force=1)
  const nowMs = Date.now()
  const lastCheck = _midtransStatusCheckAt.get(order.id) || 0
  const minGap = force ? 1500 : 5000
  if (nowMs - lastCheck < minGap) return false
  if (_midtransStatusCheckAt.size > 500) _midtransStatusCheckAt.clear()
  _midtransStatusCheckAt.set(order.id, nowMs)

  try {
    const res = await fetch(`${baseUrl}/${encodeURIComponent(order.id)}/status`, {
      method: 'GET',
      headers: {
        Authorization: 'Basic ' + btoa(`${serverKey}:`),
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(3500),
    })
    if (!res.ok) return false
    const mt = await res.json().catch(() => null)
    if (!mt || mt.order_id !== order.id) return false

    const currency = String(mt.currency || 'IDR').toUpperCase()
    const rawGross = Number(mt.gross_amount)
    const expectedTotal = Math.round(Number(order.total_pay || order.amount || 0))
    const statusCode = String(mt.status_code || '')
    const txStatus = String(mt.transaction_status || '')
    const fraudStatus = String(mt.fraud_status || '')

    const isSettled =
      statusCode === '200' &&
      currency === 'IDR' &&
      Number.isFinite(rawGross) &&
      expectedTotal > 0 &&
      Math.abs(rawGross - expectedTotal) < 0.01 &&
      (txStatus === 'settlement' || (txStatus === 'capture' && (!fraudStatus || fraudStatus === 'accept')))

    if (isSettled) {
      const resSettle = await settleOrderAtomic(db, order, { allowCancelledRecovery: true })
      return Boolean(resSettle.settled)
    }
    if (['expire', 'cancel', 'deny', 'failure'].includes(txStatus)) {
      await db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'pending'").bind(order.id).run()
      return true
    }
  } catch {
    // Jika Midtrans lambat / timeout, tetap kembalikan status dari DB
  }
  return false
}

async function cancelOrderAtMidtrans(c, db, order) {
  if (!order) return { settledInstead: false }
  const payment = await getPaymentSetting(db, getSessionSecret(c))
  const serverKey = getMidtransServerKey(c, payment)
  const baseUrl = resolveMidtransBaseUrlForOrder(order, serverKey, payment.mode)
  if (!baseUrl) return { settledInstead: false }

  try {
    const res = await fetch(`${baseUrl}/${encodeURIComponent(order.id)}/cancel`, {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + btoa(`${serverKey}:`),
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(3500),
    })
    const mt = await res.json().catch(() => null)
    // Status 412 di Midtrans berarti transaksi sudah final (mis. baru saja lunas) dan tidak bisa di-cancel
    if (String(mt?.status_code || '') === '412' || String(mt?.transaction_status || '') === 'settlement') {
      const changed = await syncPendingOrderWithMidtrans(c, db, order, true)
      if (changed) return { settledInstead: true }
      const latest = await db.prepare('SELECT status FROM orders WHERE id = ?').bind(order.id).first()
      return { settledInstead: latest?.status === 'paid' }
    }
  } catch {
    // Jika Midtrans timeout/belum ada QRIS aktif, tetap lanjutkan cancel di DB lokal
  }
  return { settledInstead: false }
}

app.get('/api/payments/orders/:id', requireActiveUser, async (c) => {
  const key = c.get('authKey')
  const id = c.req.param('id')
  const forceSync = c.req.query('force') === '1'
  const db = c.env.DB
  let [order, profile] = await Promise.all([
    db.prepare('SELECT * FROM orders WHERE id = ? AND profile_key = ?').bind(id, key).first(),
    db.prepare('SELECT tickets, is_vip_buyer FROM profiles WHERE name_key = ?').bind(key).first(),
  ])
  if (!order) return c.json({ error: 'Pesanan tidak ditemukan.' }, 404)

  // Sinkronisasi Midtrans lebih dulu SEBELUM auto-expire lokal agar pembayaran mepet 24 jam tetap terdeteksi
  let changed = false
  if (order.status === 'pending' && (order.method === 'midtrans_live' || order.method === 'midtrans_sandbox')) {
    changed = await syncPendingOrderWithMidtrans(c, db, order, forceSync)
  }
  const expiredAny = await expireStalePendingOrders(db, key)
  if (changed || expiredAny) {
    ;[order, profile] = await Promise.all([
      db.prepare('SELECT * FROM orders WHERE id = ? AND profile_key = ?').bind(id, key).first(),
      db.prepare('SELECT tickets, is_vip_buyer FROM profiles WHERE name_key = ?').bind(key).first(),
    ])
  }

  return c.json({
    order: {
      id: order.id,
      status: order.status,
      amount: Number(order.amount || 0),
      uniqueCode: Number(order.unique_code || 0),
      totalPay: Number(order.total_pay || 0),
      method: order.method,
      packageName: order.package_name,
      ticketsGrant: Number(order.tickets_grant || 0),
      paymentUrl: order.payment_url || null,
      qrisPayload: order.method === 'qris_dynamic' && order.status === 'pending' ? (order.qris_payload || null) : null,
      expiresAt: computeQrisExpiresAt(order.method, order.created_at),
      remainingSec: computeQrisRemainingSec(order.method, order.created_at),
      createdAt: order.created_at,
      paidAt: order.paid_at,
    },
    tickets: Number(profile?.tickets || 0),
    isVipBuyer: Boolean(profile?.is_vip_buyer),
  })
})

/**
 * Peserta membatalkan pesanan miliknya sendiri yang masih berstatus pending (mencegah terkunci batas 3 pending).
 * Sebelum membatalkan, verifikasi singkat ke Midtrans agar tidak membatalkan transaksi yang baru saja dibayar.
 */
app.post('/api/payments/orders/:id/cancel', requireActiveUser, async (c) => {
  const key = c.get('authKey')
  const id = c.req.param('id')
  const db = c.env.DB

  let order = await db.prepare('SELECT * FROM orders WHERE id = ? AND profile_key = ?').bind(id, key).first()
  if (!order) return c.json({ error: 'Pesanan tidak ditemukan.' }, 404)
  if (order.status === 'cancelled') return c.json({ ok: true, status: 'cancelled' })
  if (order.status === 'paid') {
    return c.json({ error: 'Pesanan ini sudah lunas dan tidak dapat dibatalkan.', status: 'paid' }, 409)
  }

  // Cek ke Midtrans terlebih dahulu jika sudah lunas sesaat sebelum tombol batal diklik
  const synced = await syncPendingOrderWithMidtrans(c, db, order, true)
  if (synced) {
    order = await db.prepare('SELECT * FROM orders WHERE id = ? AND profile_key = ?').bind(id, key).first()
    if (order?.status === 'paid') {
      return c.json({ error: 'Pembayaran Anda ternyata sudah lunas! Tiket sudah otomatis masuk ke akun.', status: 'paid' }, 409)
    }
    if (order?.status === 'cancelled') {
      return c.json({ ok: true, status: 'cancelled' })
    }
  }

  // Batalkan juga QRIS/VA aktif di sisi Midtrans agar tidak terlanjur dibayar setelah dibatalkan
  const mtCancel = await cancelOrderAtMidtrans(c, db, order)
  if (mtCancel.settledInstead) {
    const latest = await db.prepare('SELECT status FROM orders WHERE id = ? AND profile_key = ?').bind(id, key).first()
    if (latest?.status === 'paid') {
      return c.json({ error: 'Pembayaran Anda ternyata sudah lunas! Tiket sudah otomatis masuk ke akun.', status: 'paid' }, 409)
    }
  }

  const cancelUpd = await db
    .prepare("UPDATE orders SET status = 'cancelled' WHERE id = ? AND profile_key = ? AND status = 'pending'")
    .bind(id, key)
    .run()

  if (Number(cancelUpd?.meta?.changes || 0) === 0) {
    const latest = await db.prepare('SELECT status FROM orders WHERE id = ? AND profile_key = ?').bind(id, key).first()
    if (latest?.status === 'paid') {
      return c.json({ error: 'Pembayaran Anda ternyata sudah lunas! Tiket sudah otomatis masuk ke akun.', status: 'paid' }, 409)
    }
  }

  return c.json({ ok: true, status: 'cancelled' })
})

/**
 * Webhook Midtrans (verifikasi SHA-512 otomatis + validasi mode, status_code, currency & nominal)
 * -> pelunasan order, tambah tiket & catat bagi hasil referral secara atomik dalam 1 transaksi D1.
 */
app.post('/api/payments/webhook', async (c) => {
  // Anti-spam webhook palsu persisten di D1 (maks 15 signature gagal / 5 menit per IP)
  const db = c.env.DB
  const signals = await getClientSignals(c, false)
  const failBucket = `mtwhfail:${signals.rawIpHashForGuard}`
  const rlCheck = await checkRateLimit(db, failBucket, 15, 5 * 60 * 1000, false)
  if (!rlCheck.allowed) {
    return c.json({ error: 'Terlalu banyak permintaan webhook tidak valid.' }, 429)
  }

  const payment = await getPaymentSetting(db, getSessionSecret(c))
  const serverKey = getMidtransServerKey(c, payment)
  if (!serverKey) return c.json({ error: 'Midtrans Server Key belum dikonfigurasi.' }, 400)

  const body = await c.req.json().catch(() => ({}))
  const order_id = String(body.order_id || '').trim()
  const status_code = String(body.status_code ?? '').trim()
  const gross_amount = String(body.gross_amount ?? '').trim()
  const signature_key = String(body.signature_key || '').trim().toLowerCase()
  const transaction_status = String(body.transaction_status || '').trim()
  const fraud_status = String(body.fraud_status || '').trim()
  const currency = String(body.currency || 'IDR').trim().toUpperCase()

  if (!order_id || !status_code || !gross_amount || !signature_key || !transaction_status) {
    return c.json({ error: 'Payload webhook tidak lengkap.' }, 400)
  }

  const expectedSig = await sha512Hex(`${order_id}${status_code}${gross_amount}${serverKey}`)
  const valid = await safeEqual(signature_key, expectedSig)
  if (!valid) {
    await checkRateLimit(db, failBucket, 15, 5 * 60 * 1000, true)
    return c.json({ error: 'Signature tidak valid.' }, 403)
  }

  const order = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(order_id).first()
  if (!order) return c.json({ ok: true })

  // Pastikan lingkungan Midtrans order cocok dengan serverKey aktif (cegah sandbox dilunaskan di live,
  // namun tetap mengizinkan pelunasan order midtrans_live yang sedang berjalan walau mode beralih ke qris_dynamic)
  if (!resolveMidtransBaseUrlForOrder(order, serverKey, payment.mode)) {
    return c.json({ error: 'Mode pembayaran pesanan tidak cocok dengan konfigurasi aktif.' }, 400)
  }

  // Validasi mata uang & kesesuaian nominal gross_amount tepat (< 0.01 selisih) (SEC-12)
  if (currency !== 'IDR') {
    return c.json({ error: 'Mata uang pembayaran tidak didukung.' }, 400)
  }
  const rawGross = Number(gross_amount)
  const expectedTotal = Math.round(Number(order.total_pay || order.amount || 0))
  if (!Number.isFinite(rawGross) || expectedTotal <= 0 || Math.abs(rawGross - expectedTotal) >= 0.01) {
    return c.json({ error: 'Nominal pembayaran tidak sesuai dengan pesanan.' }, 400)
  }

  const isSettled =
    status_code === '200' &&
    (transaction_status === 'settlement' ||
      (transaction_status === 'capture' && (!fraud_status || fraud_status === 'accept')))

  // Terima juga pemulihan bila order sempat di-cancel lokal namun uang benar-benar sudah settle di Midtrans
  if (isSettled && (order.status === 'pending' || order.status === 'cancelled')) {
    await settleOrderAtomic(db, order, { allowCancelledRecovery: true })
  } else if (['expire', 'cancel', 'deny', 'failure'].includes(transaction_status) && order.status === 'pending') {
    await db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'pending'").bind(order_id).run()
  }

  return c.json({ ok: true })
})

/**
 * Webhook Notifikasi HP Android (MacroDroid) untuk pelunasan otomatis QRIS Mandiri berbasis nominal unik.
 * Dilindungi token rahasia (Header X-Webhook-Token / Bearer / body, constant-time safeEqual),
 * rate-limit brute-force persisten di D1, deduplikasi notif 60 detik, filter ketat uang masuk (anti promo/saldo),
 * pencocokan berurutan, dan pemulihan aman order baru kadaluarsa/batal.
 */
app.post('/api/payments/qris-notify', async (c) => {
  const db = c.env.DB
  const signals = await getClientSignals(c, false)
  const failBucket = `qwhfail:${signals.rawIpHashForGuard}`
  const rlCheck = await checkRateLimit(db, failBucket, 15, 5 * 60 * 1000, false)
  if (!rlCheck.allowed) {
    return c.json({ error: 'Terlalu banyak percobaan token webhook tidak valid.' }, 429)
  }

  const payment = await getPaymentSetting(db, getSessionSecret(c))
  const expectedToken = String(payment.qrisWebhookToken || '').trim()
  if (!expectedToken) {
    return c.json({ error: 'Webhook Token QRIS belum dikonfigurasi di Panel Admin.' }, 400)
  }

  // Baca body sebagai teks mentah lebih dulu agar tahan baris baru (\n) & tanda kutip (") dari MacroDroid
  const contentType = String(c.req.header('content-type') || '').toLowerCase()
  const rawBody = await c.req.text().catch(() => '')
  const parsedBody = parseMacroDroidPayload(rawBody, contentType)

  const authHeader = String(c.req.header('authorization') || '').trim()
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : ''
  const providedToken = String(
    c.req.header('x-webhook-token') ||
      bearerToken ||
      parsedBody.token ||
      ''
  ).trim()

  const tokenOk = providedToken.length >= 8 && (await safeEqual(providedToken, expectedToken))
  if (!tokenOk) {
    await checkRateLimit(db, failBucket, 15, 5 * 60 * 1000, true)
    return c.json({ error: 'Token webhook tidak valid.' }, 403)
  }

  const combinedText = [parsedBody.title, parsedBody.text]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(' · ')
  const appName = String(parsedBody.app || '').trim().slice(0, 60)

  // Cek deduplikasi (tanpa konsumsi dulu — baru dikonsumsi setelah pelunasan sukses agar retry saat error tidak diblokir)
  const dedupKey = combinedText ? `qndup:${(await sha256Hex(`${appName}|${combinedText}`)).slice(0, 32)}` : null
  if (dedupKey) {
    const dedupCheck = await checkRateLimit(db, dedupKey, 1, 60 * 1000, false)
    if (!dedupCheck.allowed) {
      return c.json({ ok: true, matched: false, duplicate: true })
    }
  }

  const parsed = extractRupiahAmountsFromText(combinedText)
  const explicitAmt = parsedBody.amount !== null ? Math.round(Number(parsedBody.amount)) : NaN
  const primaryAmt =
    !parsed.rejectedReason && parsed.amounts.length > 0
      ? parsed.amounts[0]
      : !parsed.rejectedReason && Number.isFinite(explicitAmt) && explicitAmt >= 500 && explicitAmt <= 100_000_000
        ? explicitAmt
        : null
  const candidates = primaryAmt !== null ? [primaryAmt] : []

  const nowIso = new Date().toISOString()
  if (parsed.rejectedReason || candidates.length === 0) {
    const statusLabel = parsed.rejectedReason ? `ignored_${parsed.rejectedReason}` : 'no_amount'
    await saveQrisLastNotify(db, {
      at: nowIso,
      app: appName,
      status: statusLabel,
      matchedOrderId: null,
      extractedAmounts: [],
      rawSnippet: combinedText.slice(0, 160),
    })
    return c.json({
      ok: true,
      matched: false,
      reason: statusLabel,
    })
  }

  await expireStalePendingOrders(db, null)

  // Cocokkan HANYA nominal transaksi utama (anti-fallback ke nominal sekunder/catatan pengirim)
  const amt = candidates[0]
  let matchedOrder = await db
    .prepare(
      `SELECT * FROM orders
       WHERE status = 'pending' AND method = 'qris_dynamic' AND total_pay = ?
       ORDER BY created_at ASC LIMIT 1`
    )
    .bind(amt)
    .first()
  let recoveredFromCancelled = false

  // Abaikan notifikasi duplikat Android yang tiba dalam <= 15 detik setelah order berjumlah sama baru saja lunas
  if (!matchedOrder) {
    const burstCutoff = new Date(Date.now() - 15 * 1000).toISOString()
    const recentBurstPaid = await db
      .prepare(
        `SELECT id FROM orders
         WHERE status = 'paid' AND method = 'qris_dynamic' AND total_pay = ? AND paid_at >= ?
         LIMIT 1`
      )
      .bind(amt, burstCutoff)
      .first()
    if (recentBurstPaid) {
      return c.json({ ok: true, matched: false, duplicate: true })
    }
  }

  // Pemulihan aman: hanya pulihkan order batal/kadaluarsa bila TEPAT 1 order pernah memakai nominal tersebut
  // dalam jendela recovery (tidak ada pending/paid/cancelled lain yang bentrok, cegah salah kredit antar-user)
  if (!matchedOrder) {
    const recoveryCutoff = new Date(Date.now() - QRIS_RECOVERY_WINDOW_MS).toISOString()
    const recentSameTotal = await db
      .prepare(
        `SELECT * FROM orders
         WHERE method = 'qris_dynamic' AND total_pay = ?
           AND (created_at >= ? OR (paid_at IS NOT NULL AND paid_at >= ?))
         ORDER BY created_at DESC LIMIT 2`
      )
      .bind(amt, recoveryCutoff, recoveryCutoff)
      .all()
    const rowsSame = recentSameTotal.results || []
    if (rowsSame.length === 1 && rowsSame[0].status === 'cancelled') {
      matchedOrder = rowsSame[0]
      recoveredFromCancelled = true
    }
  }

  if (!matchedOrder) {
    // Deteksi bila pembeli terlanjur scan ulang gambar QRIS dari transaksi lama yang sudah lunas (24 jam terakhir)
    const paidCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const duplicatePaidOrder = await db
      .prepare(
        `SELECT id, profile_name, total_pay, paid_at FROM orders
         WHERE status = 'paid' AND method = 'qris_dynamic' AND total_pay = ? AND paid_at >= ?
         ORDER BY paid_at DESC LIMIT 1`
      )
      .bind(amt, paidCutoff)
      .first()

    if (duplicatePaidOrder) {
      await saveQrisLastNotify(db, {
        at: nowIso,
        app: appName,
        status: 'duplicate_paid_qris',
        matchedOrderId: duplicatePaidOrder.id,
        matchedProfileName: duplicatePaidOrder.profile_name,
        matchedAmount: Number(duplicatePaidOrder.total_pay || 0),
        extractedAmounts: candidates,
        rawSnippet: combinedText.slice(0, 160),
      })
      return c.json({
        ok: true,
        matched: false,
        reason: 'duplicate_paid_qris',
        previousOrderId: duplicatePaidOrder.id,
        previousProfileName: duplicatePaidOrder.profile_name,
        extractedAmounts: candidates,
      })
    }

    await saveQrisLastNotify(db, {
      at: nowIso,
      app: appName,
      status: 'no_matching_order',
      matchedOrderId: null,
      extractedAmounts: candidates,
      rawSnippet: combinedText.slice(0, 160),
    })
    return c.json({ ok: true, matched: false, extractedAmounts: candidates })
  }

  const settleRes = await settleOrderAtomic(db, matchedOrder, {
    allowCancelledRecovery: recoveredFromCancelled,
  })
  if (settleRes.settled && dedupKey) {
    await checkRateLimit(db, dedupKey, 1, 60 * 1000, true).catch(() => {})
  }
  await saveQrisLastNotify(db, {
    at: nowIso,
    app: appName,
    status: settleRes.settled ? (recoveredFromCancelled ? 'recovered_settled' : 'settled') : 'already_settled',
    matchedOrderId: matchedOrder.id,
    matchedProfileName: matchedOrder.profile_name,
    matchedAmount: Number(matchedOrder.total_pay || 0),
    extractedAmounts: candidates,
    rawSnippet: combinedText.slice(0, 160),
  })

  return c.json({
    ok: true,
    matched: true,
    settled: Boolean(settleRes.settled),
    recovered: recoveredFromCancelled,
    orderId: matchedOrder.id,
    totalPay: Number(matchedOrder.total_pay || 0),
  })
})

/* ============================================================================
 * ADMIN HIDDEN GATE, AUTH & CATCH-ALL PROTECTION (SEC-08, SEC-10, SEC-11)
 * ========================================================================== */

app.get('/api/admin/gate', async (c) => {
  const db = c.env.DB
  const signals = await getClientSignals(c, false)
  const rl = await checkRateLimit(db, `admgate:${signals.rawIpHashForGuard}`, 15, 15 * 60 * 1000, true)
  if (!rl.allowed) {
    return c.json({ valid: false, error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, 429)
  }

  const expectedPath = String(c.env.ADMIN_PATH || '').trim()
  const provided = String(c.req.query('slug') || '').trim()
  if (!expectedPath || !provided) return c.json({ valid: false })
  const valid = await safeEqual(provided, expectedPath)
  if (!valid) return c.json({ valid: false })

  await clearRateLimit(db, `admgate:${signals.rawIpHashForGuard}`)
  const authenticated = await isValidAdminRequest(c)
  return c.json({ valid: true, authenticated })
})

app.post('/api/admin/login', async (c) => {
  const adminPassword = c.env.ADMIN_PASSWORD
  const expectedPath = String(c.env.ADMIN_PATH || '').trim()
  if (!adminPassword || !expectedPath) {
    return c.json({ error: 'ADMIN_PASSWORD / ADMIN_PATH belum disetel di Worker.' }, 500)
  }

  const db = c.env.DB
  const signals = await getClientSignals(c, false)
  const guardKey = signals.rawIpHashForGuard

  // Rate limit percobaan slug & login admin SEBELUM mengecek ADMIN_PATH (tutup bypass brute-force slug)
  const gateRl = await checkRateLimit(db, `admgate:${guardKey}`, 15, 15 * 60 * 1000, false)
  if (!gateRl.allowed) {
    return c.json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, 429)
  }

  const body = await c.req.json().catch(() => ({}))
  const providedSlug = String(body.slug || '').trim()
  if (!(await safeEqual(providedSlug, expectedPath))) {
    await checkRateLimit(db, `admgate:${guardKey}`, 15, 15 * 60 * 1000, true)
    return c.json({ error: 'Tidak ditemukan.' }, 404)
  }

  const nowMs = Date.now()
  const guard = await db
    .prepare('SELECT fail_count, locked_until FROM admin_login_guard WHERE ip_hash = ?')
    .bind(guardKey)
    .first()

  if (guard && Number(guard.locked_until) > nowMs) {
    const mins = Math.ceil((Number(guard.locked_until) - nowMs) / 60000)
    return c.json({ error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${mins} menit.` }, 429)
  }

  const valid = await safeEqual(String(body.password || ''), adminPassword)
  if (!valid) {
    const fails = Number(guard?.fail_count || 0) + 1
    const lockedUntil = fails >= MAX_LOGIN_FAILS ? nowMs + LOCKOUT_MS : 0
    await db
      .prepare('INSERT OR REPLACE INTO admin_login_guard (ip_hash, fail_count, locked_until, updated_at) VALUES (?, ?, ?, ?)')
      .bind(guardKey, fails >= MAX_LOGIN_FAILS ? 0 : fails, lockedUntil, new Date(nowMs).toISOString())
      .run()
    return c.json(
      {
        error:
          lockedUntil > 0
            ? 'Password salah 5 kali. Login admin dikunci 15 menit.'
            : `Password admin salah. Sisa percobaan: ${Math.max(0, MAX_LOGIN_FAILS - fails)}.`,
      },
      401
    )
  }

  await db.prepare('DELETE FROM admin_login_guard WHERE ip_hash = ?').bind(guardKey).run()

  const secret = c.env.SESSION_SECRET || adminPassword
  const adminVer = await getAdminTokenVersion(db)
  const token = await createSignedToken('admin', ADMIN_TTL_SEC, secret, adminVer)
  setCookie(c, ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: c.req.url.startsWith('https://'),
    sameSite: 'Strict',
    path: '/',
    maxAge: ADMIN_TTL_SEC,
  })

  return c.json({ ok: true })
})

app.post('/api/admin/logout', async (c) => {
  // Naikkan admin_token_version agar cookie admin lama langsung tidak berlaku di semua sesi (SEC-08)
  if (await isValidAdminRequest(c)) {
    await bumpAdminTokenVersion(c.env.DB).catch(() => {})
  }
  deleteCookie(c, ADMIN_COOKIE, { path: '/' })
  return c.json({ ok: true })
})

/* ============================================================================
 * PUBLIC VISITOR ANALYTICS (Ultra-hemat D1: 1 baris/hari WIB + cookie dedup)
 * ========================================================================== */

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000
const VISITOR_SESS_COOKIE = 'sc_vsess'
const VISITOR_DAY_COOKIE = 'sc_vday'
const VISITOR_BOT_UA_RE = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|facebookexternalhit|whatsapp|telegrambot|curl|wget|python-requests/i
const ID_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const ID_DAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

function formatWibYmd(ms = Date.now()) {
  return new Date(ms + WIB_OFFSET_MS).toISOString().slice(0, 10)
}

function shiftYmd(ymd, deltaDays) {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10)
}

function isValidYmd(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

function formatDayShortLabel(ymd) {
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return {
    dayLabel: ID_DAYS_SHORT[dt.getUTCDay()],
    label: `${d} ${ID_MONTHS_SHORT[m - 1]}`,
  }
}

function formatRangeShortLabel(startYmd, endYmd) {
  const [, sm, sd] = startYmd.split('-').map(Number)
  const [, em, ed] = endYmd.split('-').map(Number)
  if (sm === em) return `${sd}–${ed} ${ID_MONTHS_SHORT[em - 1]}`
  return `${sd} ${ID_MONTHS_SHORT[sm - 1]}–${ed} ${ID_MONTHS_SHORT[em - 1]}`
}

app.post('/api/analytics/visit', async (c) => {
  const ua = String(c.req.header('user-agent') || '')
  if (!ua || VISITOR_BOT_UA_RE.test(ua)) {
    return c.json({ ok: true, counted: false })
  }

  const body = await c.req.json().catch(() => ({}))
  const visitPath = String(body.path || '/').trim()
  const adminSlug = String(c.env.ADMIN_PATH || '').trim().replace(/^\/+/, '')
  if (adminSlug && (visitPath === `/${adminSlug}` || visitPath.startsWith(`/${adminSlug}/`))) {
    return c.json({ ok: true, counted: false })
  }

  const todayWib = formatWibYmd()
  // shortcut: cookie-based daily/session dedup avoids storing per-visitor rows in D1; upgrade to Cloudflare Analytics Engine if exact cross-device uniques needed
  if (getCookie(c, VISITOR_SESS_COOKIE) === '1') {
    return c.json({ ok: true, counted: false })
  }

  const isUnique = getCookie(c, VISITOR_DAY_COOKIE) === todayWib ? 0 : 1
  const nowIso = new Date().toISOString()

  try {
    await c.env.DB.prepare(
      `INSERT INTO visitor_daily_stats (date, visits, unique_visitors, updated_at)
       VALUES (?, 1, ?, ?)
       ON CONFLICT(date) DO UPDATE SET
         visits = visits + 1,
         unique_visitors = unique_visitors + excluded.unique_visitors,
         updated_at = excluded.updated_at`
    )
      .bind(todayWib, isUnique, nowIso)
      .run()
  } catch {
    // Jangan pernah gagalkan halaman publik bila tabel belum siap
    return c.json({ ok: true, counted: false })
  }

  const isHttps = c.req.url.startsWith('https://')
  setCookie(c, VISITOR_SESS_COOKIE, '1', {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: 1800, // 30 menit cooldown per sesi agar reload tidak spam write D1
  })
  setCookie(c, VISITOR_DAY_COOKIE, todayWib, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: 172800,
  })

  return c.json({ ok: true, counted: true, unique: Boolean(isUnique) })
})

/* ============================================================================
 * ADMIN PROTECTED ENDPOINTS — Catch-All Middleware (SEC-11)
 * ========================================================================== */

app.use('/api/admin/*', async (c, next) => {
  const path = c.req.path
  if (path === '/api/admin/gate' || path === '/api/admin/login' || path === '/api/admin/logout') {
    return next()
  }
  return requireAdmin(c, next)
})

app.get('/api/admin/visitors', async (c) => {
  const db = c.env.DB
  const todayWib = formatWibYmd()
  const [curY, curM] = todayWib.split('-').map(Number)

  // Awal rentang 12 bulan terakhir (tanggal 1 bulan ke-11 lalu)
  const start12Date = new Date(Date.UTC(curY, curM - 12, 1))
  const start12Ymd = start12Date.toISOString().slice(0, 10)
  // Awal rentang 5 minggu terakhir (35 hari termasuk hari ini)
  const start35Ymd = shiftYmd(todayWib, -34)
  const querySince = start12Ymd < start35Ymd ? start12Ymd : start35Ymd

  const rawFrom = String(c.req.query('from') || '').trim()
  const rawTo = String(c.req.query('to') || '').trim()
  let filterFrom = isValidYmd(rawFrom) ? rawFrom : ''
  let filterTo = isValidYmd(rawTo) ? rawTo : ''
  if (filterFrom && filterTo && filterFrom > filterTo) {
    const tmp = filterFrom
    filterFrom = filterTo
    filterTo = tmp
  }
  const isFiltered = Boolean(filterFrom || filterTo)

  const [allRow, windowRows] = await Promise.all([
    db
      .prepare(
        `SELECT
          COALESCE(SUM(visits), 0) AS total_visits,
          COALESCE(SUM(unique_visitors), 0) AS total_unique,
          COUNT(*) AS tracked_days,
          MIN(date) AS first_date
         FROM visitor_daily_stats`
      )
      .first(),
    db
      .prepare('SELECT date, visits, unique_visitors FROM visitor_daily_stats WHERE date >= ? ORDER BY date ASC')
      .bind(querySince)
      .all(),
  ])

  const byDate = new Map()
  for (const r of windowRows.results || []) {
    byDate.set(String(r.date), {
      visits: Number(r.visits || 0),
      uniqueVisitors: Number(r.unique_visitors || 0),
    })
  }

  // 1. Harian: 1 minggu (7 hari terakhir WIB)
  const daily7 = []
  let daily7Visits = 0
  let daily7Unique = 0
  for (let i = 6; i >= 0; i--) {
    const d = shiftYmd(todayWib, -i)
    const entry = byDate.get(d) || { visits: 0, uniqueVisitors: 0 }
    const { dayLabel, label } = formatDayShortLabel(d)
    daily7Visits += entry.visits
    daily7Unique += entry.uniqueVisitors
    daily7.push({
      date: d,
      dayLabel,
      label,
      visits: entry.visits,
      uniqueVisitors: entry.uniqueVisitors,
    })
  }

  // 2. Mingguan: 5 minggu terakhir (5 blok × 7 hari berakhir hari ini WIB)
  const weekly5 = []
  let weekly5Visits = 0
  let weekly5Unique = 0
  for (let w = 4; w >= 0; w--) {
    const startDate = shiftYmd(todayWib, -(w * 7 + 6))
    const endDate = shiftYmd(todayWib, -(w * 7))
    let v = 0
    let u = 0
    for (let k = 0; k < 7; k++) {
      const entry = byDate.get(shiftYmd(startDate, k))
      if (entry) {
        v += entry.visits
        u += entry.uniqueVisitors
      }
    }
    weekly5Visits += v
    weekly5Unique += u
    weekly5.push({
      weekIndex: 5 - w,
      label: formatRangeShortLabel(startDate, endDate),
      startDate,
      endDate,
      visits: v,
      uniqueVisitors: u,
    })
  }

  // 3. Bulanan: 12 bulan terakhir (kalender WIB)
  const byMonth = new Map()
  for (const [d, val] of byDate.entries()) {
    const ym = d.slice(0, 7)
    const cur = byMonth.get(ym) || { visits: 0, uniqueVisitors: 0 }
    cur.visits += val.visits
    cur.uniqueVisitors += val.uniqueVisitors
    byMonth.set(ym, cur)
  }
  const monthly12 = []
  let monthly12Visits = 0
  let monthly12Unique = 0
  for (let i = 11; i >= 0; i--) {
    const dt = new Date(Date.UTC(curY, curM - 1 - i, 1))
    const y = dt.getUTCFullYear()
    const m = dt.getUTCMonth() + 1
    const ym = `${y}-${String(m).padStart(2, '0')}`
    const entry = byMonth.get(ym) || { visits: 0, uniqueVisitors: 0 }
    monthly12Visits += entry.visits
    monthly12Unique += entry.uniqueVisitors
    monthly12.push({
      month: ym,
      label: `${ID_MONTHS_SHORT[m - 1]} ${String(y).slice(-2)}`,
      visits: entry.visits,
      uniqueVisitors: entry.uniqueVisitors,
    })
  }

  // 4. Total Keseluruhan + Filter Harian
  const todayEntry = byDate.get(todayWib) || { visits: 0, uniqueVisitors: 0 }
  const whereClauses = []
  const whereParams = []
  if (filterFrom) {
    whereClauses.push('date >= ?')
    whereParams.push(filterFrom)
  }
  if (filterTo) {
    whereClauses.push('date <= ?')
    whereParams.push(filterTo)
  }
  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : ''

  const [filtAgg, filtRows] = await Promise.all([
    db
      .prepare(
        `SELECT
          COALESCE(SUM(visits), 0) AS total_visits,
          COALESCE(SUM(unique_visitors), 0) AS total_unique,
          COUNT(*) AS days_count
         FROM visitor_daily_stats ${whereSql}`
      )
      .bind(...whereParams)
      .first(),
    db
      .prepare(
        `SELECT date, visits, unique_visitors
         FROM visitor_daily_stats ${whereSql}
         ORDER BY date DESC
         LIMIT 366`
      )
      .bind(...whereParams)
      .all(),
  ])

  return c.json({
    todayDate: todayWib,
    daily7: {
      totalVisits: daily7Visits,
      totalUnique: daily7Unique,
      items: daily7,
    },
    weekly5: {
      totalVisits: weekly5Visits,
      totalUnique: weekly5Unique,
      items: weekly5,
    },
    monthly12: {
      totalVisits: monthly12Visits,
      totalUnique: monthly12Unique,
      items: monthly12,
    },
    allTime: {
      totalVisits: Number(allRow?.total_visits || 0),
      totalUnique: Number(allRow?.total_unique || 0),
      trackedDays: Number(allRow?.tracked_days || 0),
      firstDate: allRow?.first_date || null,
      todayVisits: todayEntry.visits,
      todayUnique: todayEntry.uniqueVisitors,
    },
    filtered: {
      isFiltered,
      from: filterFrom || null,
      to: filterTo || null,
      totalVisits: Number(filtAgg?.total_visits || 0),
      totalUnique: Number(filtAgg?.total_unique || 0),
      daysCount: Number(filtAgg?.days_count || 0),
      days: (filtRows.results || []).map((r) => ({
        date: String(r.date),
        visits: Number(r.visits || 0),
        uniqueVisitors: Number(r.unique_visitors || 0),
      })),
    },
  })
})

app.get('/api/admin/overview', async (c) => {
  const db = c.env.DB
  schedulePrune(c)
  const onlineThreshold = new Date(Date.now() - ONLINE_WINDOW_MS).toISOString()

  const [profStats, attStats, skdStats, qCounts, formasiRows, devBlockCount, orderStats] = await Promise.all([
    db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN last_seen_at >= ? AND is_blocked = 0 THEN 1 ELSE 0 END) AS online,
          SUM(CASE WHEN is_blocked = 1 THEN 1 ELSE 0 END) AS blocked
         FROM profiles`
      )
      .bind(onlineThreshold)
      .first(),
    db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN type = 'SKD' THEN 1 ELSE 0 END) AS skd_count,
          SUM(CASE WHEN type = 'SKB' THEN 1 ELSE 0 END) AS skb_count
         FROM attempts`
      )
      .first(),
    db
      .prepare(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN passed = 1 THEN 1 ELSE 0 END) AS passed_count, AVG(total) AS avg_total
         FROM attempts WHERE type = 'SKD'`
      )
      .first(),
    getQuestionCountsCached(db),
    db.prepare('SELECT * FROM formasi ORDER BY created_at ASC').all(),
    db.prepare('SELECT COUNT(*) AS cnt FROM blocked_devices').first(),
    db
      .prepare(
        `SELECT
          SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END) AS revenue,
          SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_count,
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count
         FROM orders`
      )
      .first(),
  ])

  const questionsByCategory = qCounts.perCategory || {}
  const totalQuestions = Number(qCounts.totalQuestions || 0)

  const skdTotal = Number(skdStats?.total || 0)
  const skdPassed = Number(skdStats?.passed_count || 0)

  return c.json({
    totalProfiles: Number(profStats?.total || 0),
    onlineUsers: Number(profStats?.online || 0),
    blockedProfiles: Number(profStats?.blocked || 0),
    blockedDevices: Number(devBlockCount?.cnt || 0),
    totalAttempts: Number(attStats?.total || 0),
    skdAttempts: Number(attStats?.skd_count || 0),
    skbAttempts: Number(attStats?.skb_count || 0),
    skdPassRate: skdTotal > 0 ? Math.round((skdPassed / skdTotal) * 100) : 0,
    avgSkdTotal: skdTotal > 0 ? Math.round(Number(skdStats?.avg_total || 0)) : 0,
    totalQuestions,
    questionsByCategory,
    formasi: (formasiRows.results || []).map(mapFormasiRow),
    revenue: Number(orderStats?.revenue || 0),
    paidOrders: Number(orderStats?.paid_count || 0),
    pendingOrders: Number(orderStats?.pending_count || 0),
  })
})

app.get('/api/admin/users', async (c) => {
  const q = String(c.req.query('q') || '').trim().toLowerCase()
  const db = c.env.DB
  const onlineThreshold = new Date(Date.now() - ONLINE_WINDOW_MS).toISOString()

  const sql = `
    SELECT
      p.name_key, p.display_name, p.email, p.tickets, p.is_vip_buyer,
      p.referral_enabled, p.referral_code, p.referral_pct, p.referred_by,
      p.is_blocked, p.created_at, p.last_seen_at,
      p.last_device_id, p.last_device_fp, p.last_ip_hash,
      (SELECT COUNT(*) FROM blocked_devices b WHERE b.profile_key = p.name_key) AS device_ban_count,
      (SELECT COUNT(*) FROM profiles r WHERE r.referred_by = p.name_key) AS referred_count,
      COUNT(a.id) AS attempt_count,
      MAX(CASE WHEN a.type = 'SKD' THEN a.total END) AS best_skd,
      MAX(CASE WHEN a.type = 'SKB' THEN a.skala100 END) AS best_skb100
    FROM profiles p
    LEFT JOIN attempts a ON a.profile_key = p.name_key
    ${q ? 'WHERE p.name_key LIKE ? OR LOWER(p.display_name) LIKE ? OR LOWER(COALESCE(p.email, \'\')) LIKE ?' : ''}
    GROUP BY p.name_key
    ORDER BY p.last_seen_at DESC
    LIMIT 200
  `
  const stmt = q ? db.prepare(sql).bind(`%${q}%`, `%${q}%`, `%${q}%`) : db.prepare(sql)
  const res = await stmt.all()

  const users = (res.results || []).map((r) => ({
    key: r.name_key,
    name: r.display_name,
    email: r.email || null,
    tickets: Number(r.tickets || 0),
    isVipBuyer: Boolean(r.is_vip_buyer),
    referralEnabled: Boolean(r.referral_enabled),
    referralCode: r.referral_code || null,
    referralPct: r.referral_pct !== null && r.referral_pct !== undefined ? Number(r.referral_pct) : null,
    referredBy: r.referred_by || null,
    referredCount: Number(r.referred_count || 0),
    isBlocked: Boolean(r.is_blocked),
    deviceBanned: Number(r.device_ban_count || 0) > 0,
    hasDeviceSignal: Boolean(r.last_device_id || r.last_device_fp || r.last_ip_hash),
    online: !r.is_blocked && r.last_seen_at >= onlineThreshold,
    createdAt: r.created_at,
    lastSeenAt: r.last_seen_at,
    attemptCount: Number(r.attempt_count || 0),
    bestSkd: r.best_skd != null ? Number(r.best_skd) : null,
    bestSkb100: r.best_skb100 != null ? Number(r.best_skb100) : null,
  }))

  return c.json({ users })
})

/**
 * Admin memberikan / mengatur saldo tiket peserta (tercatat di ticket_ledger).
 */
app.post('/api/admin/users/:key/grant', async (c) => {
  const decodedKey = safeDecodeParam(c.req.param('key'))
  if (decodedKey === null) return c.json({ error: 'Parameter akun tidak valid.' }, 400)
  const key = normalizeName(decodedKey)
  const body = await c.req.json().catch(() => ({}))
  const db = c.env.DB

  const profile = await db.prepare('SELECT * FROM profiles WHERE name_key = ?').bind(key).first()
  if (!profile) return c.json({ error: 'Akun tidak ditemukan.' }, 404)

  const MAX_ADMIN_TICKETS = 1_000_000
  const curTickets = Math.max(0, Number(profile.tickets || 0))
  let nextTickets = curTickets
  let delta = 0
  let reason = 'Penyesuaian tiket oleh Admin'
  let clearUnlimited = Boolean(body.clearUnlimited)

  let isAddMode = false
  let addAmount = 0
  if (body.setTickets !== undefined && body.setTickets !== null && body.setTickets !== '') {
    const rawSet = Number(body.setTickets)
    if (!Number.isFinite(rawSet) || rawSet < 0 || rawSet > MAX_ADMIN_TICKETS) {
      return c.json({ error: `Jumlah tiket harus berupa angka 0 hingga ${MAX_ADMIN_TICKETS.toLocaleString('id-ID')}.` }, 400)
    }
    nextTickets = Math.floor(rawSet)
    delta = nextTickets - curTickets
    reason = nextTickets === 0 ? 'Reset tiket oleh Admin' : 'Atur saldo tiket oleh Admin'
    if (nextTickets === 0) clearUnlimited = true
  } else if (body.addTickets !== undefined && body.addTickets !== null && body.addTickets !== '') {
    const rawAdd = Number(body.addTickets)
    if (!Number.isFinite(rawAdd) || rawAdd <= 0 || rawAdd > MAX_ADMIN_TICKETS) {
      return c.json({ error: `Penambahan tiket harus berupa angka 1 hingga ${MAX_ADMIN_TICKETS.toLocaleString('id-ID')}.` }, 400)
    }
    isAddMode = true
    addAmount = Math.floor(rawAdd)
    reason = `Pemberian +${addAmount} tiket oleh Admin`
  }

  if (isAddMode) {
    // Penambahan atomik langsung di SQL agar tidak menimpa pelunasan order atau pemotongan tiket ujian yang bersamaan
    if (clearUnlimited) {
      await db
        .prepare('UPDATE profiles SET tickets = MIN(?, tickets + ?), is_vip_buyer = 1, unlimited_until = NULL WHERE name_key = ?')
        .bind(MAX_ADMIN_TICKETS, addAmount, key)
        .run()
    } else {
      await db
        .prepare('UPDATE profiles SET tickets = MIN(?, tickets + ?), is_vip_buyer = 1 WHERE name_key = ?')
        .bind(MAX_ADMIN_TICKETS, addAmount, key)
        .run()
    }
    const updated = await db.prepare('SELECT tickets FROM profiles WHERE name_key = ?').bind(key).first()
    nextTickets = Math.max(0, Number(updated?.tickets ?? curTickets + addAmount))
    delta = addAmount
  } else {
    const nextVip = nextTickets > 0 ? 1 : Number(profile.is_vip_buyer || 0)
    if (clearUnlimited) {
      await db
        .prepare('UPDATE profiles SET tickets = ?, is_vip_buyer = ?, unlimited_until = NULL WHERE name_key = ?')
        .bind(nextTickets, nextVip, key)
        .run()
    } else {
      await db
        .prepare('UPDATE profiles SET tickets = ?, is_vip_buyer = ? WHERE name_key = ?')
        .bind(nextTickets, nextVip, key)
        .run()
    }
  }

  if (delta !== 0) {
    await db
      .prepare(
        'INSERT INTO ticket_ledger (id, profile_key, delta, balance_after, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)'
      )
      .bind(
        `ldg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
        key,
        delta,
        nextTickets,
        reason,
        new Date().toISOString()
      )
      .run()
  }

  return c.json({ ok: true, tickets: nextTickets })
})

/**
 * Admin mengaktifkan / menonaktifkan program referral pada akun peserta tertentu (termasuk persen khusus opsional).
 */
app.post('/api/admin/users/:key/referral', async (c) => {
  const decodedKey = safeDecodeParam(c.req.param('key'))
  if (decodedKey === null) return c.json({ error: 'Parameter akun tidak valid.' }, 400)
  const key = normalizeName(decodedKey)
  const body = await c.req.json().catch(() => ({}))
  const enabled = Boolean(body.enabled)
  const db = c.env.DB

  const profile = await db.prepare('SELECT * FROM profiles WHERE name_key = ?').bind(key).first()
  if (!profile) return c.json({ error: 'Akun tidak ditemukan.' }, 404)

  let code = profile.referral_code || null
  const requestedCode = String(body.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20)

  if (requestedCode) {
    const taken = await db
      .prepare('SELECT name_key FROM profiles WHERE UPPER(referral_code) = ? AND name_key != ?')
      .bind(requestedCode, key)
      .first()
    if (taken) return c.json({ error: 'Kode referral tersebut sudah digunakan akun lain.' }, 409)
    code = requestedCode
  } else if (enabled && !code) {
    code = generateReferralCode(key)
  }

  let nextPct = profile.referral_pct ?? null
  if ('customPct' in body) {
    nextPct =
      body.customPct === null || body.customPct === ''
        ? null
        : clampReferralPct(body.customPct)
  }

  await db
    .prepare('UPDATE profiles SET referral_enabled = ?, referral_code = ?, referral_pct = ? WHERE name_key = ?')
    .bind(enabled ? 1 : 0, code, nextPct, key)
    .run()

  return c.json({ ok: true, referralEnabled: enabled, referralCode: code, customPct: nextPct })
})

/**
 * Admin mengatur skema persentase bagi hasil referral global & konfigurasi email notifikasi withdraw.
 */
app.put('/api/admin/referrals/settings', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const db = c.env.DB
  const secret = getSessionSecret(c)
  const existing = await getReferralSettings(db, secret)

  const partnerPct =
    body.partnerPct !== undefined
      ? clampReferralPct(body.partnerPct, existing.partnerPct)
      : existing.partnerPct
  const platformPct = Math.round((100 - partnerPct) * 10) / 10

  const notifyEmail =
    body.notifyEmail !== undefined
      ? normalizeEmail(body.notifyEmail) || DEFAULT_WITHDRAW_NOTIFY_EMAIL
      : existing.notifyEmail
  if (!isValidEmail(notifyEmail)) {
    return c.json({ error: 'Format email tujuan notifikasi tidak valid.' }, 400)
  }

  const emailProvider =
    body.emailProvider !== undefined
      ? body.emailProvider === 'brevo'
        ? 'brevo'
        : 'resend'
      : existing.emailProvider
  const emailFrom = body.emailFrom !== undefined ? String(body.emailFrom || '').trim() : existing.emailFrom

  let emailApiKey = existing.emailApiKey
  if (body.clearEmailApiKey) {
    emailApiKey = ''
  } else if (typeof body.emailApiKey === 'string' && body.emailApiKey.trim()) {
    emailApiKey = body.emailApiKey.trim()
  }

  // Enkripsi API Key email sebelum disimpan di D1 (SEC-15)
  const encryptedEmailApiKey = emailApiKey ? await encryptSecret(emailApiKey, secret) : ''

  const now = new Date().toISOString()
  await db
    .prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('referral', ?, ?)")
    .bind(
      JSON.stringify({
        partnerPct,
        notifyEmail,
        emailProvider,
        emailApiKey: encryptedEmailApiKey,
        emailFrom,
      }),
      now
    )
    .run()

  if (body.resetCustomPartners) {
    await db.prepare('UPDATE profiles SET referral_pct = NULL WHERE referral_pct IS NOT NULL').run()
  }
  clearPublicMetaMemoryCache()

  return c.json({
    ok: true,
    settings: {
      partnerPct,
      platformPct,
      notifyEmail,
      emailProvider,
      emailFrom,
      hasEmailApiKey: Boolean(emailApiKey || (emailProvider === 'brevo' ? c.env.BREVO_API_KEY : c.env.RESEND_API_KEY)),
      emailApiKeyMasked: maskSecret(emailApiKey),
    },
  })
})

/**
 * Admin menguji pengiriman email notifikasi withdraw ke email tujuan.
 */
app.post('/api/admin/referrals/test-email', async (c) => {
  const refSettings = await getReferralSettings(c.env.DB, getSessionSecret(c))
  const res = await sendWithdrawEmailNotification(c, refSettings, { isTest: true })
  if (!res.sent) {
    return c.json({ ok: false, error: res.error || 'Gagal mengirim email tes.' }, 400)
  }
  return c.json({ ok: true, notifyEmail: refSettings.notifyEmail })
})

/**
 * Admin melihat ringkasan mitra referral, skema bagi hasil fleksibel, daftar calon user, permintaan withdraw DANA, dan komisi.
 */
app.get('/api/admin/referrals', async (c) => {
  const db = c.env.DB
  const [refSettings, partnersRes, availRes, commRes, wdRes, commSummaryRow, wdSummaryRow] = await Promise.all([
    getReferralSettings(db, getSessionSecret(c)),
    db
      .prepare(
        `SELECT
          p.name_key, p.display_name, p.email, p.referral_enabled, p.referral_code, p.referral_pct, p.created_at,
          (SELECT COUNT(*) FROM profiles r WHERE r.referred_by = p.name_key) AS referred_count,
          (SELECT COUNT(*) FROM profiles r WHERE r.referred_by = p.name_key AND r.is_vip_buyer = 1) AS vip_count,
          (SELECT COALESCE(SUM(w.amount), 0) FROM referral_withdrawals w WHERE w.profile_key = p.name_key AND w.status = 'sukses') AS withdrawn_success,
          (SELECT COALESCE(SUM(w.amount), 0) FROM referral_withdrawals w WHERE w.profile_key = p.name_key AND w.status = 'proses') AS withdrawn_pending,
          COALESCE(SUM(rc.order_amount), 0) AS total_sales,
          COALESCE(SUM(rc.commission_amount), 0) AS total_partner,
          COALESCE(SUM(rc.platform_amount), 0) AS total_platform,
          COALESCE(SUM(CASE WHEN rc.payout_status = 'paid' THEN rc.commission_amount ELSE 0 END), 0) AS paid_amount,
          COALESCE(SUM(CASE WHEN rc.payout_status != 'paid' THEN rc.commission_amount ELSE 0 END), 0) AS unpaid_amount
        FROM profiles p
        LEFT JOIN referral_commissions rc ON rc.referrer_key = p.name_key
        WHERE p.referral_enabled = 1 OR p.referral_code IS NOT NULL
        GROUP BY p.name_key
        ORDER BY p.referral_enabled DESC, total_partner DESC, referred_count DESC, p.created_at DESC`
      )
      .all(),
    db
      .prepare(
        `SELECT name_key, display_name, email, tickets, created_at
         FROM profiles
         WHERE is_blocked = 0 AND referral_enabled = 0 AND referral_code IS NULL
         ORDER BY created_at DESC
         LIMIT 300`
      )
      .all(),
    db
      .prepare(
        `SELECT
          rc.*,
          rp.display_name AS referrer_name,
          rp.referral_code AS referrer_code
        FROM referral_commissions rc
        LEFT JOIN profiles rp ON rp.name_key = rc.referrer_key
        ORDER BY rc.created_at DESC
        LIMIT 200`
      )
      .all(),
    db
      .prepare(
        `SELECT * FROM referral_withdrawals
         ORDER BY CASE status WHEN 'proses' THEN 0 WHEN 'sukses' THEN 1 ELSE 2 END, created_at DESC
         LIMIT 200`
      )
      .all(),
    db
      .prepare(
        `SELECT
          COALESCE(SUM(order_amount), 0) AS total_revenue,
          COALESCE(SUM(commission_amount), 0) AS total_partner,
          COALESCE(SUM(platform_amount), 0) AS total_platform,
          COALESCE(SUM(CASE WHEN payout_status = 'paid' THEN commission_amount ELSE 0 END), 0) AS total_paid_out,
          COALESCE(SUM(CASE WHEN payout_status != 'paid' THEN commission_amount ELSE 0 END), 0) AS total_unpaid
         FROM referral_commissions`
      )
      .first(),
    db
      .prepare(
        `SELECT
          SUM(CASE WHEN status = 'proses' THEN 1 ELSE 0 END) AS pending_count,
          COALESCE(SUM(CASE WHEN status = 'proses' THEN amount ELSE 0 END), 0) AS pending_amount,
          COALESCE(SUM(CASE WHEN status = 'sukses' THEN amount ELSE 0 END), 0) AS success_amount
         FROM referral_withdrawals`
      )
      .first(),
  ])

  const partners = (partnersRes.results || []).map((r) => {
    const customPct =
      r.referral_pct !== null && r.referral_pct !== undefined
        ? clampReferralPct(r.referral_pct, refSettings.partnerPct)
        : null
    const effectivePct = customPct ?? refSettings.partnerPct
    const totalPartner = Number(r.total_partner || 0)
    const withdrawnSuccess = Number(r.withdrawn_success || 0)
    const withdrawnPending = Number(r.withdrawn_pending || 0)
    return {
      key: r.name_key,
      name: r.display_name,
      email: r.email || null,
      referralEnabled: Boolean(r.referral_enabled),
      referralCode: r.referral_code || null,
      customPct,
      effectivePct,
      platformPct: Math.round((100 - effectivePct) * 10) / 10,
      referredCount: Number(r.referred_count || 0),
      vipCount: Number(r.vip_count || 0),
      totalSales: Number(r.total_sales || 0),
      totalPartner40: totalPartner,
      totalPartner,
      totalPlatform60: Number(r.total_platform || 0),
      totalPlatform: Number(r.total_platform || 0),
      withdrawnSuccess,
      withdrawnPending,
      currentBalance: Math.max(0, totalPartner - withdrawnSuccess),
      paidAmount: Number(r.paid_amount || 0),
      unpaidAmount: Number(r.unpaid_amount || 0),
      createdAt: r.created_at,
    }
  })

  const availableUsers = (availRes.results || []).map((u) => ({
    key: u.name_key,
    name: u.display_name,
    email: u.email || null,
    tickets: Number(u.tickets || 0),
    createdAt: u.created_at,
  }))

  const commissions = (commRes.results || []).map((r) => ({
    id: r.id,
    referrerKey: r.referrer_key,
    referrerName: r.referrer_name || r.referrer_key,
    referrerCode: r.referrer_code || '',
    referredKey: r.referred_key,
    referredName: r.referred_name,
    orderId: r.order_id,
    packageName: r.package_name,
    orderAmount: Number(r.order_amount || 0),
    commissionPct: Number(r.commission_pct || refSettings.partnerPct),
    platformPct: Math.round((100 - Number(r.commission_pct || refSettings.partnerPct)) * 10) / 10,
    commissionAmount: Number(r.commission_amount || 0),
    platformAmount: Number(r.platform_amount || 0),
    payoutStatus: r.payout_status === 'paid' ? 'paid' : 'unpaid',
    paidAt: r.paid_at || null,
    note: r.note || '',
    createdAt: r.created_at,
  }))

  const withdrawals = (wdRes.results || []).map((w) => ({
    id: w.id,
    profileKey: w.profile_key,
    profileName: w.profile_name,
    profileEmail: w.profile_email || null,
    method: w.method || 'DANA',
    danaNumber: w.dana_number,
    danaName: w.dana_name,
    amount: Number(w.amount || 0),
    status: ['proses', 'sukses', 'ditolak'].includes(w.status) ? w.status : 'proses',
    adminNote: w.admin_note || '',
    emailSent: Boolean(w.email_sent),
    emailError: w.email_error || '',
    createdAt: w.created_at,
    processedAt: w.processed_at || null,
  }))

  const summary = {
    totalPartners: partners.filter((p) => p.referralEnabled).length,
    totalReferred: partners.reduce((s, p) => s + p.referredCount, 0),
    totalVipReferred: partners.reduce((s, p) => s + p.vipCount, 0),
    totalRevenue: Number(commSummaryRow?.total_revenue || 0),
    totalPartner40: Number(commSummaryRow?.total_partner || 0),
    totalPartner: Number(commSummaryRow?.total_partner || 0),
    totalPlatform60: Number(commSummaryRow?.total_platform || 0),
    totalPlatform: Number(commSummaryRow?.total_platform || 0),
    totalPaidOut: Number(commSummaryRow?.total_paid_out || 0),
    totalUnpaid: Number(commSummaryRow?.total_unpaid || 0),
    pendingWithdrawalsCount: Number(wdSummaryRow?.pending_count || 0),
    pendingWithdrawalsAmount: Number(wdSummaryRow?.pending_amount || 0),
    totalWithdrawnSuccess: Number(wdSummaryRow?.success_amount || 0),
  }

  return c.json({
    settings: {
      partnerPct: refSettings.partnerPct,
      platformPct: refSettings.platformPct,
      notifyEmail: refSettings.notifyEmail,
      emailProvider: refSettings.emailProvider,
      emailFrom: refSettings.emailFrom,
      hasEmailApiKey: Boolean(
        refSettings.emailApiKey ||
          (refSettings.emailProvider === 'brevo' ? c.env.BREVO_API_KEY : c.env.RESEND_API_KEY)
      ),
      emailApiKeyMasked: maskSecret(refSettings.emailApiKey),
    },
    summary,
    partners,
    availableUsers,
    commissions,
    withdrawals,
  })
})

/**
 * Admin menambah mitra referral baru: bisa pilih akun user terdaftar ATAU buat akun user baru sekaligus.
 */
app.post('/api/admin/referrals/partners', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const mode = body.mode === 'new' ? 'new' : 'existing'
  const enabled = body.enabled !== false
  const db = c.env.DB
  const now = new Date().toISOString()

  const requestedCode = String(body.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20)

  const customPct =
    body.customPct === null || body.customPct === undefined || body.customPct === ''
      ? null
      : clampReferralPct(body.customPct)

  if (mode === 'existing') {
    const userKey = normalizeName(body.userKey)
    if (!userKey) return c.json({ error: 'Pilih akun peserta terlebih dahulu.' }, 400)
    const profile = await db.prepare('SELECT * FROM profiles WHERE name_key = ?').bind(userKey).first()
    if (!profile) return c.json({ error: 'Akun peserta tidak ditemukan.' }, 404)

    let code = requestedCode || profile.referral_code || generateReferralCode(userKey)
    const taken = await db
      .prepare('SELECT name_key FROM profiles WHERE UPPER(referral_code) = ? AND name_key != ?')
      .bind(code, userKey)
      .first()
    if (taken) return c.json({ error: 'Kode referral tersebut sudah digunakan akun lain.' }, 409)

    await db
      .prepare('UPDATE profiles SET referral_enabled = ?, referral_code = ?, referral_pct = ? WHERE name_key = ?')
      .bind(enabled ? 1 : 0, code, customPct, userKey)
      .run()

    return c.json({ ok: true, key: userKey, referralCode: code, customPct })
  }

  // Mode 'new': buat akun peserta baru sekaligus aktifkan sebagai mitra referral
  const name = String(body.name || '').trim().replace(/\s+/g, ' ')
  const email = normalizeEmail(body.email)
  const password = String(body.password || '')

  if (name.length < 2 || name.length > 60) {
    return c.json({ error: 'Nama mitra harus 2–60 karakter.' }, 400)
  }
  if (!isValidEmail(email)) {
    return c.json({ error: 'Format email tidak valid.' }, 400)
  }
  if (password.length < 6 || password.length > 128) {
    return c.json({ error: 'Password minimal 6 karakter.' }, 400)
  }

  const emailTaken = await db.prepare('SELECT name_key FROM profiles WHERE LOWER(email) = ?').bind(email).first()
  if (emailTaken) return c.json({ error: 'Email tersebut sudah terdaftar. Gunakan tab "Pilih User Terdaftar".' }, 409)

  let nameKey = normalizeName(name)
  const nameTaken = await db.prepare('SELECT name_key FROM profiles WHERE name_key = ?').bind(nameKey).first()
  if (nameTaken) {
    nameKey = `${nameKey}-${randomHex(2)}`
  }

  const code = requestedCode || generateReferralCode(nameKey)
  const codeTaken = await db.prepare('SELECT name_key FROM profiles WHERE UPPER(referral_code) = ?').bind(code).first()
  if (codeTaken) return c.json({ error: 'Kode referral tersebut sudah digunakan akun lain.' }, 409)

  const { hash, salt } = await hashPassword(password)
  await db
    .prepare(
      `INSERT INTO profiles (
        name_key, display_name, email, password_hash, password_salt,
        tickets, is_vip_buyer, referral_enabled, referral_code, referral_pct,
        is_blocked, created_at, last_seen_at
      ) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?, 0, ?, ?)`
    )
    .bind(nameKey, name, email, hash, salt, enabled ? 1 : 0, code, customPct, now, now)
    .run()

  return c.json({ ok: true, key: nameKey, referralCode: code, customPct })
})

/**
 * Admin mengedit mitra referral (nama, email, reset password opsional, kode referral, status, dan persentase khusus).
 */
app.put('/api/admin/referrals/partners/:key', async (c) => {
  const decodedKey = safeDecodeParam(c.req.param('key'))
  if (decodedKey === null) return c.json({ error: 'Parameter akun mitra tidak valid.' }, 400)
  const key = normalizeName(decodedKey)
  const body = await c.req.json().catch(() => ({}))
  const db = c.env.DB

  const profile = await db.prepare('SELECT * FROM profiles WHERE name_key = ?').bind(key).first()
  if (!profile) return c.json({ error: 'Akun mitra tidak ditemukan.' }, 404)

  const name = body.name !== undefined ? String(body.name || '').trim().replace(/\s+/g, ' ') : profile.display_name
  if (name.length < 2 || name.length > 60) {
    return c.json({ error: 'Nama mitra harus 2–60 karakter.' }, 400)
  }

  let email = profile.email || null
  if (body.email !== undefined) {
    const cleanEmail = normalizeEmail(body.email)
    if (cleanEmail) {
      if (!isValidEmail(cleanEmail)) return c.json({ error: 'Format email tidak valid.' }, 400)
      const taken = await db
        .prepare('SELECT name_key FROM profiles WHERE LOWER(email) = ? AND name_key != ?')
        .bind(cleanEmail, key)
        .first()
      if (taken) return c.json({ error: 'Email tersebut sudah digunakan akun lain.' }, 409)
      email = cleanEmail
    } else {
      email = null
    }
  }

  const enabled = body.enabled !== undefined ? Boolean(body.enabled) : Boolean(profile.referral_enabled)
  const requestedCode = String(body.code ?? profile.referral_code ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20)

  let code = requestedCode || (enabled ? generateReferralCode(key) : null)
  if (code) {
    const taken = await db
      .prepare('SELECT name_key FROM profiles WHERE UPPER(referral_code) = ? AND name_key != ?')
      .bind(code, key)
      .first()
    if (taken) return c.json({ error: 'Kode referral tersebut sudah digunakan akun lain.' }, 409)
  }

  const customPct =
    body.customPct === null || body.customPct === ''
      ? null
      : body.customPct !== undefined
        ? clampReferralPct(body.customPct)
        : (profile.referral_pct ?? null)

  const newPassword = String(body.password || '')
  if (newPassword) {
    if (newPassword.length < 6 || newPassword.length > 128) {
      return c.json({ error: 'Password baru minimal 6 karakter.' }, 400)
    }
    const { hash, salt } = await hashPassword(newPassword)
    await db
      .prepare(
        'UPDATE profiles SET display_name = ?, email = ?, password_hash = ?, password_salt = ?, token_version = COALESCE(token_version, 1) + 1, referral_enabled = ?, referral_code = ?, referral_pct = ? WHERE name_key = ?'
      )
      .bind(name, email, hash, salt, enabled ? 1 : 0, code, customPct, key)
      .run()
  } else {
    await db
      .prepare(
        'UPDATE profiles SET display_name = ?, email = ?, referral_enabled = ?, referral_code = ?, referral_pct = ? WHERE name_key = ?'
      )
      .bind(name, email, enabled ? 1 : 0, code, customPct, key)
      .run()
  }

  return c.json({ ok: true, key, name, email, referralEnabled: enabled, referralCode: code, customPct })
})

/**
 * Admin menghapus mitra referral:
 * - mode=revoke (default): cabut akses referral & hapus dari daftar mitra (akun user tetap aman)
 * - mode=delete_user: hapus permanen akun user tersebut beserta data referralnya
 */
app.delete('/api/admin/referrals/partners/:key', async (c) => {
  const decodedKey = safeDecodeParam(c.req.param('key'))
  if (decodedKey === null) return c.json({ error: 'Parameter akun mitra tidak valid.' }, 400)
  const key = normalizeName(decodedKey)
  const mode = String(c.req.query('mode') || 'revoke')
  const db = c.env.DB

  const profile = await db.prepare('SELECT name_key FROM profiles WHERE name_key = ?').bind(key).first()
  if (!profile) return c.json({ error: 'Akun mitra tidak ditemukan.' }, 404)

  if (mode === 'delete_user') {
    await db.batch([
      db.prepare('DELETE FROM password_resets WHERE profile_key = ?').bind(key),
      db.prepare('DELETE FROM referral_withdrawals WHERE profile_key = ?').bind(key),
      db.prepare('DELETE FROM referral_commissions WHERE referrer_key = ? OR referred_key = ?').bind(key, key),
      db.prepare('UPDATE profiles SET referred_by = NULL WHERE referred_by = ?').bind(key),
      db.prepare('DELETE FROM blocked_devices WHERE profile_key = ?').bind(key),
      db.prepare('DELETE FROM attempts WHERE profile_key = ?').bind(key),
      db.prepare('DELETE FROM exam_sessions_server WHERE profile_key = ?').bind(key),
      db.prepare("UPDATE orders SET status = 'cancelled' WHERE profile_key = ? AND status = 'pending'").bind(key),
    db.prepare('DELETE FROM ticket_ledger WHERE profile_key = ?').bind(key),
      db.prepare('DELETE FROM profiles WHERE name_key = ?').bind(key),
    ])
    return c.json({ ok: true, mode: 'delete_user' })
  }

  await db
    .prepare('UPDATE profiles SET referral_enabled = 0, referral_code = NULL, referral_pct = NULL WHERE name_key = ?')
    .bind(key)
    .run()

  return c.json({ ok: true, mode: 'revoke' })
})

/**
 * Admin memperbarui status pelunasan komisi (Lunas / Belum Lunas), catatan, atau penyesuaian persentase komisi.
 */
app.patch('/api/admin/referrals/commissions/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json().catch(() => ({}))
  const db = c.env.DB

  const existing = await db.prepare('SELECT * FROM referral_commissions WHERE id = ?').bind(id).first()
  if (!existing) return c.json({ error: 'Data komisi tidak ditemukan.' }, 404)

  const payoutStatus = body.payoutStatus ? (body.payoutStatus === 'paid' ? 'paid' : 'unpaid') : existing.payout_status
  const note = body.note !== undefined ? String(body.note || '').trim().slice(0, 160) : (existing.note || '')
  const paidAt = payoutStatus === 'paid' ? (existing.paid_at || new Date().toISOString()) : null

  let commissionPct = Number(existing.commission_pct || REFERRAL_PARTNER_PCT)
  let commissionAmount = Number(existing.commission_amount || 0)
  let platformAmount = Number(existing.platform_amount || 0)

  if (body.commissionPct !== undefined && body.commissionPct !== null && body.commissionPct !== '') {
    commissionPct = clampReferralPct(body.commissionPct, commissionPct)
    const orderAmt = Number(existing.order_amount || 0)
    commissionAmount = Math.round((orderAmt * commissionPct) / 100)
    platformAmount = Math.max(0, orderAmt - commissionAmount)
  }

  await db
    .prepare(
      'UPDATE referral_commissions SET payout_status = ?, paid_at = ?, note = ?, commission_pct = ?, commission_amount = ?, platform_amount = ? WHERE id = ?'
    )
    .bind(payoutStatus, paidAt, note, commissionPct, commissionAmount, platformAmount, id)
    .run()

  return c.json({ ok: true, payoutStatus, paidAt, commissionPct, commissionAmount, platformAmount })
})

app.delete('/api/admin/referrals/commissions/:id', async (c) => {
  const id = c.req.param('id')
  await c.env.DB.prepare('DELETE FROM referral_commissions WHERE id = ?').bind(id).run()
  return c.json({ ok: true })
})

/**
 * Admin memperbarui status permintaan Withdraw DANA: proses | sukses | ditolak.
 * Saat status diubah ke 'sukses', saldo komisi mitra otomatis berkurang sesuai nominal penarikan.
 */
app.patch('/api/admin/referrals/withdrawals/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json().catch(() => ({}))
  const status = String(body.status || '').toLowerCase()
  if (!['proses', 'sukses', 'ditolak'].includes(status)) {
    return c.json({ error: 'Status harus salah satu dari: proses, sukses, ditolak.' }, 400)
  }

  const db = c.env.DB
  const existing = await db.prepare('SELECT * FROM referral_withdrawals WHERE id = ?').bind(id).first()
  if (!existing) return c.json({ error: 'Permintaan withdraw tidak ditemukan.' }, 404)

  const adminNote =
    body.adminNote !== undefined ? String(body.adminNote || '').trim().slice(0, 200) : (existing.admin_note || '')
  const processedAt = status === 'proses' ? null : new Date().toISOString()
  const reactivatingFromRejected = existing.status === 'ditolak' && (status === 'sukses' || status === 'proses')
  const reqAmount = Math.max(0, Number(existing.amount || 0))

  try {
    if (reactivatingFromRejected) {
      // Cegah saldo negatif / cair ganda bila penarikan yang pernah ditolak diaktifkan lagi padahal saldo sudah ditarik
      const upd = await db
        .prepare(
          `UPDATE referral_withdrawals
           SET status = ?, admin_note = ?, processed_at = ?
           WHERE id = ? AND status = 'ditolak'
             AND (
               COALESCE((SELECT SUM(commission_amount) FROM referral_commissions WHERE referrer_key = ?), 0)
               - COALESCE((SELECT SUM(amount) FROM referral_withdrawals WHERE profile_key = ? AND status IN ('sukses', 'proses')), 0)
             ) >= ?`
        )
        .bind(status, adminNote, processedAt, id, existing.profile_key, existing.profile_key, reqAmount)
        .run()
      if (!upd.meta || Number(upd.meta.changes || 0) !== 1) {
        const curBal = await computePartnerBalance(db, existing.profile_key)
        return c.json(
          {
            error: `Saldo mitra saat ini (Rp ${curBal.availableToWithdraw.toLocaleString('id-ID')}) tidak mencukupi untuk mengaktifkan kembali penarikan sebesar Rp ${reqAmount.toLocaleString('id-ID')}.`,
          },
          409
        )
      }
    } else {
      await db
        .prepare('UPDATE referral_withdrawals SET status = ?, admin_note = ?, processed_at = ? WHERE id = ?')
        .bind(status, adminNote, processedAt, id)
        .run()
    }
  } catch (err) {
    if (String(err?.message || '').toLowerCase().includes('unique')) {
      return c.json(
        { error: 'Mitra ini sudah memiliki pengajuan withdraw lain yang sedang berstatus PROSES.' },
        409
      )
    }
    throw err
  }

  const updatedBalance = await computePartnerBalance(db, existing.profile_key)

  return c.json({
    ok: true,
    status,
    adminNote,
    processedAt,
    partnerBalance: updatedBalance,
  })
})

app.delete('/api/admin/referrals/withdrawals/:id', async (c) => {
  const id = c.req.param('id')
  await c.env.DB.prepare('DELETE FROM referral_withdrawals WHERE id = ?').bind(id).run()
  return c.json({ ok: true })
})

app.patch('/api/admin/users/:key', async (c) => {
  const decodedKey = safeDecodeParam(c.req.param('key'))
  if (decodedKey === null) return c.json({ error: 'Parameter akun tidak valid.' }, 400)
  const key = normalizeName(decodedKey)
  const body = await c.req.json().catch(() => ({}))
  const isBlocked = body.isBlocked ? 1 : 0
  const blockDevice = body.blockDevice !== false
  const reason = String(body.reason || 'Diblokir oleh admin').trim().slice(0, 120)

  const db = c.env.DB
  const profile = await db.prepare('SELECT * FROM profiles WHERE name_key = ?').bind(key).first()
  if (!profile) return c.json({ error: 'Akun tidak ditemukan.' }, 404)

  if (isBlocked) {
    const ops = [
      db
        .prepare('UPDATE profiles SET is_blocked = 1, token_version = COALESCE(token_version, 1) + 1 WHERE name_key = ?')
        .bind(key),
    ]
    if (blockDevice && (profile.last_device_id || profile.last_device_fp || profile.last_ip_hash)) {
      ops.push(
        db.prepare('DELETE FROM blocked_devices WHERE profile_key = ?').bind(key),
        db
          .prepare(
            'INSERT INTO blocked_devices (id, profile_key, profile_name, device_id, device_fp, ip_hash, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .bind(
            `ban_${crypto.randomUUID().slice(0, 10)}`,
            key,
            profile.display_name,
            profile.last_device_id || null,
            profile.last_device_fp || null,
            profile.last_ip_hash || null,
            reason,
            new Date().toISOString()
          )
      )
    }
    await db.batch(ops)
  } else {
    await db.batch([
      db.prepare('UPDATE profiles SET is_blocked = 0 WHERE name_key = ?').bind(key),
      db.prepare('DELETE FROM blocked_devices WHERE profile_key = ?').bind(key),
    ])
  }

  return c.json({ ok: true })
})

app.delete('/api/admin/users/:key', async (c) => {
  const decodedKey = safeDecodeParam(c.req.param('key'))
  if (decodedKey === null) return c.json({ error: 'Parameter akun tidak valid.' }, 400)
  const key = normalizeName(decodedKey)
  const db = c.env.DB
  // Pembersihan menyeluruh semua tabel terkait (SEC-16)
  await db.batch([
    db.prepare('DELETE FROM password_resets WHERE profile_key = ?').bind(key),
    db.prepare('DELETE FROM referral_withdrawals WHERE profile_key = ?').bind(key),
    db.prepare('DELETE FROM referral_commissions WHERE referrer_key = ? OR referred_key = ?').bind(key, key),
    db.prepare('UPDATE profiles SET referred_by = NULL WHERE referred_by = ?').bind(key),
    db.prepare('DELETE FROM blocked_devices WHERE profile_key = ?').bind(key),
    db.prepare('DELETE FROM attempts WHERE profile_key = ?').bind(key),
    db.prepare('DELETE FROM exam_sessions_server WHERE profile_key = ?').bind(key),
    db.prepare("UPDATE orders SET status = 'cancelled' WHERE profile_key = ? AND status = 'pending'").bind(key),
    db.prepare('DELETE FROM ticket_ledger WHERE profile_key = ?').bind(key),
    db.prepare('DELETE FROM profiles WHERE name_key = ?').bind(key),
  ])
  return c.json({ ok: true })
})

app.get('/api/admin/blocked-devices', async (c) => {
  const res = await c.env.DB.prepare(
    'SELECT id, profile_key, profile_name, device_id, device_fp, ip_hash, reason, created_at FROM blocked_devices ORDER BY created_at DESC LIMIT 200'
  ).all()
  const list = (res.results || []).map((r) => ({
    id: r.id,
    profileKey: r.profile_key,
    profileName: r.profile_name || r.profile_key || 'Perangkat',
    hasDeviceId: Boolean(r.device_id),
    hasFingerprint: Boolean(r.device_fp),
    hasIpHash: Boolean(r.ip_hash),
    reason: r.reason,
    createdAt: r.created_at,
  }))
  return c.json({ blockedDevices: list })
})

app.delete('/api/admin/blocked-devices/:id', async (c) => {
  const id = c.req.param('id')
  const row = await c.env.DB.prepare('SELECT profile_key FROM blocked_devices WHERE id = ?').bind(id).first()
  const ops = [c.env.DB.prepare('DELETE FROM blocked_devices WHERE id = ?').bind(id)]
  if (row?.profile_key) {
    ops.push(c.env.DB.prepare('UPDATE profiles SET is_blocked = 0 WHERE name_key = ?').bind(row.profile_key))
  }
  await c.env.DB.batch(ops)
  return c.json({ ok: true })
})

app.get('/api/admin/attempts', async (c) => {
  const q = String(c.req.query('q') || '').trim().toLowerCase()
  const type = String(c.req.query('type') || 'ALL').toUpperCase()
  const status = String(c.req.query('status') || 'ALL').toUpperCase()

  const where = []
  const params = []
  if (q) {
    where.push('(LOWER(p.display_name) LIKE ? OR a.profile_key LIKE ?)')
    params.push(`%${q}%`, `%${q}%`)
  }
  if (VALID_EXAM_TYPES.includes(type)) {
    where.push('a.type = ?')
    params.push(type)
  }
  if (status === 'PASS') where.push('a.passed = 1')
  else if (status === 'FAIL') where.push('a.passed = 0')

  const sql = `
    SELECT
      a.id, a.profile_key, p.display_name, a.type, a.formasi_nama,
      a.scores_json, a.total, a.max_skor, a.skala100, a.passed,
      a.duration_sec, a.finished_at
    FROM attempts a
    LEFT JOIN profiles p ON p.name_key = a.profile_key
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY a.finished_at DESC
    LIMIT 200
  `
  const res = await c.env.DB.prepare(sql).bind(...params).all()

  return c.json({
    attempts: (res.results || []).map((r) => ({
      id: r.id,
      profileKey: r.profile_key,
      displayName: r.display_name || r.profile_key,
      type: r.type,
      formasiNama: r.formasi_nama,
      scores: parseJsonSafe(r.scores_json, {}),
      total: r.total,
      maxSkor: r.max_skor,
      skala100: r.skala100,
      passed: Boolean(r.passed),
      durationSec: r.duration_sec,
      finishedAt: r.finished_at,
    })),
  })
})

app.get('/api/admin/questions', async (c) => {
  const kategori = String(c.req.query('kategori') || 'ALL').toUpperCase()
  const formasiId = String(c.req.query('formasiId') || '')
  const q = String(c.req.query('q') || '').trim().toLowerCase()
  const rawPage = Number(c.req.query('page'))
  const rawLimit = Number(c.req.query('limit'))
  const page = Math.max(1, Number.isFinite(rawPage) ? Math.floor(rawPage) : 1)
  const limit = Math.min(50, Math.max(10, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 20))
  const offset = (page - 1) * limit

  const where = []
  const params = []
  if (['TWK', 'TIU', 'TKP', 'SKB'].includes(kategori)) {
    where.push('kategori = ?')
    params.push(kategori)
  }
  if (formasiId) {
    where.push('formasi_id = ?')
    params.push(formasiId)
  }
  if (q) {
    where.push('(LOWER(soal) LIKE ? OR LOWER(subkategori) LIKE ? OR LOWER(id) LIKE ?)')
    params.push(`%${q}%`, `%${q}%`, `%${q}%`)
  }

  const clause = where.length ? 'WHERE ' + where.join(' AND ') : ''
  const [countRow, listRes] = await Promise.all([
    c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM questions ${clause}`).bind(...params).first(),
    c.env.DB.prepare(
      `SELECT id, kategori, formasi_id, subkategori, soal, gambar, opsi_json, pembahasan, created_at
       FROM questions ${clause}
       ORDER BY created_at DESC, id ASC
       LIMIT ? OFFSET ?`
    )
      .bind(...params, limit, offset)
      .all(),
  ])

  return c.json({
    total: Number(countRow?.cnt || 0),
    page,
    limit,
    questions: (listRes.results || []).map((r) => ({
      id: r.id,
      kategori: r.kategori,
      formasiId: r.formasi_id,
      subkategori: r.subkategori,
      soal: r.soal,
      gambar: r.gambar,
      opsi: parseJsonSafe(r.opsi_json, []),
      pembahasan: r.pembahasan,
      createdAt: r.created_at,
    })),
  })
})

app.post('/api/admin/questions', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const kategori = String(body.kategori || '').toUpperCase()
  const subkategori = String(body.subkategori || '').trim()
  const soal = String(body.soal || '').trim()
  const pembahasan = String(body.pembahasan || '').trim()
  const opsi = Array.isArray(body.opsi) ? body.opsi : []
  const formasiId = kategori === 'SKB' ? String(body.formasiId || DEFAULT_SKB_FORMASI_ID) : null

  if (!['TWK', 'TIU', 'TKP', 'SKB'].includes(kategori) || !subkategori || !soal || opsi.length !== 5) {
    return c.json({ error: 'Data soal belum lengkap.' }, 400)
  }
  if (!isValidImageField(body.gambar) || opsi.some((o) => !isValidImageField(o?.gambar))) {
    return c.json({ error: 'Format gambar tidak valid atau melebihi batas 300 KB.' }, 400)
  }

  const id = `${kategori.toLowerCase()}-adm-${crypto.randomUUID().slice(0, 8)}`
  const now = new Date().toISOString()

  await c.env.DB.prepare(
    'INSERT INTO questions (id, kategori, formasi_id, subkategori, soal, gambar, opsi_json, pembahasan, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(
      id,
      kategori,
      formasiId,
      subkategori,
      soal,
      body.gambar || null,
      JSON.stringify(
        opsi.map((o) => ({
          teks: String(o.teks || ''),
          skor: Number(o.skor || 0),
          ...(o.gambar ? { gambar: o.gambar } : {}),
        }))
      ),
      pembahasan || 'Belum ada pembahasan.',
      now
    )
    .run()

  await invalidateQuestionCountsCache(c.env.DB)
  return c.json({ ok: true, id })
})

app.put('/api/admin/questions/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json().catch(() => ({}))
  const kategori = String(body.kategori || '').toUpperCase()
  const subkategori = String(body.subkategori || '').trim()
  const soal = String(body.soal || '').trim()
  const pembahasan = String(body.pembahasan || '').trim()
  const opsi = Array.isArray(body.opsi) ? body.opsi : []
  const formasiId = kategori === 'SKB' ? String(body.formasiId || DEFAULT_SKB_FORMASI_ID) : null

  if (!['TWK', 'TIU', 'TKP', 'SKB'].includes(kategori) || !subkategori || !soal || opsi.length !== 5) {
    return c.json({ error: 'Data soal tidak valid.' }, 400)
  }
  if (!isValidImageField(body.gambar) || opsi.some((o) => !isValidImageField(o?.gambar))) {
    return c.json({ error: 'Format gambar tidak valid atau melebihi batas 300 KB.' }, 400)
  }

  await c.env.DB.prepare(
    'UPDATE questions SET kategori = ?, formasi_id = ?, subkategori = ?, soal = ?, gambar = ?, opsi_json = ?, pembahasan = ? WHERE id = ?'
  )
    .bind(
      kategori,
      formasiId,
      subkategori,
      soal,
      body.gambar || null,
      JSON.stringify(
        opsi.map((o) => ({
          teks: String(o.teks || ''),
          skor: Number(o.skor || 0),
          ...(o.gambar ? { gambar: o.gambar } : {}),
        }))
      ),
      pembahasan || 'Belum ada pembahasan.',
      id
    )
    .run()

  await invalidateQuestionCountsCache(c.env.DB)
  return c.json({ ok: true })
})

app.delete('/api/admin/questions/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM questions WHERE id = ?').bind(c.req.param('id')).run()
  await invalidateQuestionCountsCache(c.env.DB)
  return c.json({ ok: true })
})

app.post('/api/admin/import', async (c) => {
  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Format JSON tidak valid.' }, 400)

  const formasiList = Array.isArray(body) ? [] : Array.isArray(body.formasi) ? body.formasi : []
  const questionList = Array.isArray(body) ? body : Array.isArray(body.questions) ? body.questions : []
  const defaultFormasiId = !Array.isArray(body) && body.defaultFormasiId ? String(body.defaultFormasiId) : null

  if (formasiList.length === 0 && questionList.length === 0) {
    return c.json({ error: 'Tidak ada data formasi maupun soal yang ditemukan pada JSON.' }, 400)
  }

  const db = c.env.DB
  const now = new Date().toISOString()
  const statements = []
  let importedFormasi = 0
  let importedQuestions = 0
  let skipped = 0
  const errors = []

  for (let i = 0; i < formasiList.length; i++) {
    const f = formasiList[i]
    const nama = String(f?.nama || '').trim()
    const id =
      String(f?.id || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') ||
      nama.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (!nama || id.length < 2) {
      errors.push(`Formasi #${i + 1}: nama/id tidak valid.`)
      continue
    }
    const rawTotal = Number(f.totalSoal)
    const rawDur = Number(f.durasiMenit)
    const totalSoal = Math.max(10, Number.isFinite(rawTotal) ? Math.floor(rawTotal) : 100)
    const durasiMenit = Math.max(10, Number.isFinite(rawDur) ? Math.floor(rawDur) : 90)
    const rawMax = Number(f.maxSkor)
    const maxSkor = Number.isFinite(rawMax) && rawMax > 0 ? Math.floor(rawMax) : totalSoal * 5
    const kuota = f.kuota && typeof f.kuota === 'object' ? f.kuota : {}
    const rumpunObj = RUMPUN_LIST.find((r) => r.id === f.rumpunId || r.nama === f.rumpun)
    const rumpunId = String(f.rumpunId || rumpunObj?.id || 'rumpun-administrasi')
    const rumpun = String(f.rumpun || rumpunObj?.nama || 'Administrasi, SDM & Pelayanan Publik')
    statements.push(
      db
        .prepare(
          'INSERT OR REPLACE INTO formasi (id, nama, jenjang, rumpun, rumpun_id, deskripsi, status, durasi_menit, total_soal, max_skor, kuota_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(id, nama, String(f.jenjang || 'Ahli Pertama / Terampil').trim(), rumpun, rumpunId, String(f.deskripsi || '').trim(), String(f.status || 'active'), durasiMenit, totalSoal, maxSkor, JSON.stringify(kuota), now)
    )
    importedFormasi++
  }

  for (let i = 0; i < questionList.length; i++) {
    const q = questionList[i]
    const kategori = String(q?.kategori || '').toUpperCase()
    const subkategori = String(q?.subkategori || '').trim()
    const soal = String(q?.soal || '').trim()
    const opsi = Array.isArray(q?.opsi) ? q.opsi : []

    if (!['TWK', 'TIU', 'TKP', 'SKB'].includes(kategori) || !subkategori || !soal || opsi.length !== 5) {
      skipped++
      if (errors.length < 15) errors.push(`Soal #${i + 1}: field wajib/5 opsi tidak lengkap.`)
      continue
    }
    if (!isValidImageField(q.gambar) || opsi.some((o) => !isValidImageField(o?.gambar))) {
      skipped++
      if (errors.length < 15) errors.push(`Soal #${i + 1}: gambar tidak valid atau >300KB.`)
      continue
    }

    const formasiId =
      kategori === 'SKB'
        ? String(q.formasi || q.formasiId || defaultFormasiId || formasiList[0]?.id || DEFAULT_SKB_FORMASI_ID)
        : null
    const id = String(q.id || '').trim() || `${kategori.toLowerCase()}-imp-${crypto.randomUUID().slice(0, 8)}`

    statements.push(
      db
        .prepare(
          'INSERT OR REPLACE INTO questions (id, kategori, formasi_id, subkategori, soal, gambar, opsi_json, pembahasan, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(
          id,
          kategori,
          formasiId,
          subkategori,
          soal,
          q.gambar || null,
          JSON.stringify(opsi.map((o) => ({ teks: String(o?.teks || ''), skor: Number(o?.skor || 0), ...(o?.gambar ? { gambar: o.gambar } : {}) }))),
          String(q.pembahasan || 'Belum ada pembahasan.').trim(),
          now
        )
    )
    importedQuestions++
  }

  const BATCH_SIZE = 50
  for (let i = 0; i < statements.length; i += BATCH_SIZE) {
    await db.batch(statements.slice(i, i + BATCH_SIZE))
  }

  await invalidateQuestionCountsCache(db)
  return c.json({ ok: true, importedFormasi, importedQuestions, skipped, errors })
})

app.post('/api/admin/formasi', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const nama = String(body.nama || '').trim()
  const slug =
    String(body.id || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') ||
    nama.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  if (!nama || slug.length < 2) return c.json({ error: 'Nama formasi tidak valid.' }, 400)

  const rawTotal = Number(body.totalSoal)
  const rawDur = Number(body.durasiMenit)
  const totalSoal = Math.max(10, Number.isFinite(rawTotal) ? Math.floor(rawTotal) : 100)
  const durasiMenit = Math.max(10, Number.isFinite(rawDur) ? Math.floor(rawDur) : 90)
  const kuota = body.kuota && typeof body.kuota === 'object' ? body.kuota : {}
  const rumpunObj = RUMPUN_LIST.find((r) => r.id === body.rumpunId || r.nama === body.rumpun)
  const rumpunId = String(body.rumpunId || rumpunObj?.id || 'rumpun-administrasi')
  const rumpun = String(body.rumpun || rumpunObj?.nama || 'Administrasi, SDM & Pelayanan Publik')

  await c.env.DB.prepare(
    'INSERT OR REPLACE INTO formasi (id, nama, jenjang, rumpun, rumpun_id, deskripsi, status, durasi_menit, total_soal, max_skor, kuota_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(slug, nama, String(body.jenjang || 'Ahli Pertama / Terampil').trim(), rumpun, rumpunId, String(body.deskripsi || '').trim(), 'active', durasiMenit, totalSoal, totalSoal * 5, JSON.stringify(kuota), new Date().toISOString())
    .run()

  clearPublicMetaMemoryCache()
  return c.json({ ok: true, id: slug })
})

app.put('/api/admin/formasi/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json().catch(() => ({}))
  const nama = String(body.nama || '').trim()
  if (!nama) return c.json({ error: 'Nama formasi wajib diisi.' }, 400)
  const existing = await c.env.DB.prepare('SELECT rumpun, rumpun_id, status FROM formasi WHERE id = ?').bind(id).first()
  if (!existing) return c.json({ error: 'Formasi tidak ditemukan.' }, 404)
  const rawTotal = Number(body.totalSoal)
  const rawDur = Number(body.durasiMenit)
  const totalSoal = Math.max(10, Number.isFinite(rawTotal) ? Math.floor(rawTotal) : 100)
  const durasiMenit = Math.max(10, Number.isFinite(rawDur) ? Math.floor(rawDur) : 90)
  const kuota = body.kuota && typeof body.kuota === 'object' ? body.kuota : {}
  const rumpunObj = RUMPUN_LIST.find((r) => r.id === body.rumpunId || r.nama === body.rumpun)
  const rumpunId = String(body.rumpunId || rumpunObj?.id || existing.rumpun_id || 'rumpun-administrasi')
  const rumpun = String(body.rumpun || rumpunObj?.nama || existing.rumpun || 'Administrasi, SDM & Pelayanan Publik')
  const nextStatus = body.status === 'active' || body.status === 'coming_soon' ? body.status : existing.status || 'active'

  await c.env.DB.prepare(
    'UPDATE formasi SET nama = ?, jenjang = ?, rumpun = ?, rumpun_id = ?, deskripsi = ?, status = ?, durasi_menit = ?, total_soal = ?, max_skor = ?, kuota_json = ? WHERE id = ?'
  )
    .bind(nama, String(body.jenjang || 'Ahli Pertama / Terampil').trim(), rumpun, rumpunId, String(body.deskripsi || '').trim(), nextStatus, durasiMenit, totalSoal, totalSoal * 5, JSON.stringify(kuota), id)
    .run()

  clearPublicMetaMemoryCache()
  return c.json({ ok: true })
})

app.delete('/api/admin/formasi/:id', async (c) => {
  const id = c.req.param('id')
  if (id === DEFAULT_SKB_FORMASI_ID) {
    return c.json({ error: 'Formasi default Pranata Komputer tidak dapat dihapus.' }, 400)
  }
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM questions WHERE kategori = 'SKB' AND formasi_id = ?").bind(id),
    c.env.DB.prepare('DELETE FROM formasi WHERE id = ?').bind(id),
  ])
  await invalidateQuestionCountsCache(c.env.DB)
  return c.json({ ok: true })
})

// Konfigurasi Donasi (tetap utuh!)
app.get('/api/admin/donation', async (c) => {
  return c.json({ donation: await getDonationSetting(c.env.DB) })
})

app.put('/api/admin/donation', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const qrisImage = String(body.qrisImage || '').trim()
  if (!isValidImageField(qrisImage)) {
    return c.json({ error: 'Format gambar QRIS tidak valid atau melebihi batas ukuran.' }, 400)
  }
  const ctaUrl = String(body.ctaUrl || '').trim()
  if (ctaUrl && !isSafeHttpUrl(ctaUrl)) {
    return c.json({ error: 'URL tautan donasi harus diawali https:// atau http://.' }, 400)
  }
  const accounts = Array.isArray(body.accounts)
    ? body.accounts
        .filter((a) => a?.provider && a?.number)
        .slice(0, 5)
        .map((a) => ({ provider: String(a.provider).trim(), number: String(a.number).trim(), holder: String(a.holder || '').trim() }))
    : []

  const value = {
    enabled: Boolean(body.enabled),
    title: String(body.title || 'Dukung Pengembangan Simulasi CAT CPNS').trim(),
    description: String(body.description || '').trim(),
    qrisImage,
    ctaLabel: String(body.ctaLabel || '').trim(),
    ctaUrl,
    accounts,
  }
  await c.env.DB.prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('donation', ?, ?)")
    .bind(JSON.stringify(value), new Date().toISOString())
    .run()
  clearPublicMetaMemoryCache()
  return c.json({ ok: true, donation: value })
})

// Konfigurasi Pembayaran QRIS Mandiri, Midtrans & Paket Tiket (Admin)
app.get('/api/admin/payment', async (c) => {
  const secret = getSessionSecret(c)
  const [payment, notifyHist] = await Promise.all([
    getPaymentSetting(c.env.DB, secret),
    getQrisNotifyHistory(c.env.DB),
  ])
  const serverKey = getMidtransServerKey(c, payment)
  let qrisWebhookToken = payment.qrisWebhookToken
  if (!qrisWebhookToken) {
    qrisWebhookToken = `qris_${randomHex(16)}`
    const row = await c.env.DB.prepare("SELECT value_json FROM site_settings WHERE key = 'payment'").first()
    const stored = parseJsonSafe(row?.value_json, { ...DEFAULT_PAYMENT_CONFIG })
    stored.qrisWebhookToken = await encryptSecret(qrisWebhookToken, secret)
    await c.env.DB.prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('payment', ?, ?)")
      .bind(JSON.stringify(stored), new Date().toISOString())
      .run()
      .catch(() => {})
  }
  return c.json({
    payment: {
      enabled: Boolean(payment.enabled),
      mode: payment.mode,
      freeQuestions: Number(payment.freeQuestions || 10),
      packages: payment.packages,
      midtransMerchantId: payment.midtransMerchantId || '',
      midtransClientKey: payment.midtransClientKey || '',
      midtransServerKeyMasked: maskSecret(serverKey),
      hasMidtransServerKey: Boolean(serverKey),
      serverKeySource: payment.midtransServerKey
        ? 'admin_ui'
        : c.env.MIDTRANS_SERVER_KEY
          ? 'cloudflare_secret'
          : 'none',
      qrisStaticPayload: payment.qrisStaticPayload || '',
      qrisMerchantName: payment.qrisMerchantName || '',
      qrisMerchantCity: payment.qrisMerchantCity || '',
      qrisReady: Boolean(payment.qrisStaticPayload),
      qrisWebhookToken,
      qrisLastNotify: notifyHist.latest,
      qrisNotifyLogs: notifyHist.logs,
      whatsappConfirm: payment.whatsappConfirm || '',
    },
  })
})

app.put('/api/admin/payment', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const secret = getSessionSecret(c)
  const existing = await getPaymentSetting(c.env.DB, secret)

  const packages = Array.isArray(body.packages) && body.packages.length
    ? body.packages.slice(0, 6).map((p, idx) => {
        const rawPrice = Number(p.price)
        const rawTickets = Number(p.tickets)
        return {
          id: String(p.id || `pack_${idx + 1}`).trim(),
          name: String(p.name || 'Paket Tiket').trim(),
          price: Math.max(1000, Number.isFinite(rawPrice) ? Math.floor(rawPrice) : 2000),
          tickets: Math.max(1, Number.isFinite(rawTickets) ? Math.floor(rawTickets) : 1),
          badge: String(p.badge || '').trim(),
        }
      })
    : DEFAULT_PAYMENT_CONFIG.packages

  // Jika admin menempelkan Server Key baru, enkripsi AES-GCM; jika kosong, pertahankan yang lama (kecuali clearServerKey = true)
  const incomingServerKey = String(body.midtransServerKey || '').trim()
  const finalPlainServerKey = body.clearServerKey
    ? ''
    : incomingServerKey || existing.midtransServerKey || ''
  const storedServerKey = finalPlainServerKey ? await encryptSecret(finalPlainServerKey, secret) : ''

  // Validasi & simpan QRIS statis untuk konversi QRIS Dinamis
  const rawQris =
    body.qrisStaticPayload !== undefined
      ? String(body.qrisStaticPayload || '').trim().replace(/[\r\n]+/g, '')
      : existing.qrisStaticPayload || ''
  let qrisStaticPayload = ''
  let qrisMerchantName = ''
  let qrisMerchantCity = ''
  if (rawQris) {
    const info = parseQrisInfo(rawQris)
    if (!info.valid) {
      return c.json({ error: `String QRIS tidak valid: ${info.error}` }, 400)
    }
    qrisStaticPayload = info.payload
    qrisMerchantName = info.merchantName
    qrisMerchantCity = info.merchantCity
  }

  const finalPlainQrisToken = body.regenerateQrisToken
    ? `qris_${randomHex(16)}`
    : existing.qrisWebhookToken || `qris_${randomHex(16)}`
  const storedQrisToken = await encryptSecret(finalPlainQrisToken, secret)

  const nextMode = ['qris_dynamic', 'midtrans_sandbox', 'midtrans_live'].includes(body.mode)
    ? body.mode
    : 'midtrans_sandbox'
  if (nextMode === 'qris_dynamic' && !qrisStaticPayload) {
    return c.json({ error: 'Upload gambar QRIS atau tempel string QRIS terlebih dahulu sebelum mengaktifkan mode QRIS Mandiri.' }, 400)
  }

  const rawFreeQ = Number(body.freeQuestions)
  const value = {
    enabled: Boolean(body.enabled),
    mode: nextMode,
    freeQuestions: Math.max(1, Math.min(50, Number.isFinite(rawFreeQ) ? Math.floor(rawFreeQ) : 10)),
    packages,
    midtransMerchantId: String(body.midtransMerchantId || '').trim(),
    midtransClientKey: String(body.midtransClientKey || '').trim(),
    midtransServerKey: storedServerKey,
    qrisStaticPayload,
    qrisMerchantName,
    qrisMerchantCity,
    qrisWebhookToken: storedQrisToken,
    whatsappConfirm: String(body.whatsappConfirm || '').trim(),
  }

  await c.env.DB.prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('payment', ?, ?)")
    .bind(JSON.stringify(value), new Date().toISOString())
    .run()
  clearPublicMetaMemoryCache()

  const [activeKey, notifyHist] = [
    String(finalPlainServerKey || c.env.MIDTRANS_SERVER_KEY || '').trim(),
    await getQrisNotifyHistory(c.env.DB),
  ]
  return c.json({
    ok: true,
    payment: {
      enabled: value.enabled,
      mode: value.mode,
      freeQuestions: value.freeQuestions,
      packages: value.packages,
      midtransMerchantId: value.midtransMerchantId,
      midtransClientKey: value.midtransClientKey,
      midtransServerKeyMasked: maskSecret(activeKey),
      hasMidtransServerKey: Boolean(activeKey),
      serverKeySource: finalPlainServerKey
        ? 'admin_ui'
        : c.env.MIDTRANS_SERVER_KEY
          ? 'cloudflare_secret'
          : 'none',
      qrisStaticPayload: value.qrisStaticPayload,
      qrisMerchantName: value.qrisMerchantName,
      qrisMerchantCity: value.qrisMerchantCity,
      qrisReady: Boolean(value.qrisStaticPayload),
      qrisWebhookToken: finalPlainQrisToken,
      qrisLastNotify: notifyHist.latest,
      qrisNotifyLogs: notifyHist.logs,
      whatsappConfirm: value.whatsappConfirm,
    },
  })
})

app.post('/api/admin/payment/test-qris-notify', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const sampleText = String(body.text || '').trim()
  if (!sampleText) {
    return c.json({ error: 'Masukkan contoh teks notifikasi HP terlebih dahulu.' }, 400)
  }
  const parsed = extractRupiahAmountsFromText(sampleText)
  let matchingOrder = null
  if (!parsed.rejectedReason && parsed.amounts.length > 0) {
    for (const amt of parsed.amounts) {
      const found = await c.env.DB.prepare(
        `SELECT id, profile_name, total_pay, package_name FROM orders
         WHERE status = 'pending' AND method = 'qris_dynamic' AND total_pay = ?
         ORDER BY created_at ASC LIMIT 1`
      )
        .bind(amt)
        .first()
      if (found) {
        matchingOrder = found
        break
      }
    }
  }
  return c.json({
    ok: true,
    rejectedOutgoing: parsed.rejectedOutgoing,
    rejectedReason: parsed.rejectedReason,
    extractedAmounts: parsed.amounts,
    matchingOrder: matchingOrder
      ? {
          id: matchingOrder.id,
          profileName: matchingOrder.profile_name,
          packageName: matchingOrder.package_name,
          totalPay: Number(matchingOrder.total_pay || 0),
        }
      : null,
  })
})

app.get('/api/admin/orders', async (c) => {
  const status = String(c.req.query('status') || 'ALL').toLowerCase()
  const where = ['pending', 'paid', 'cancelled'].includes(status) ? 'WHERE status = ?' : ''
  const stmt = where
    ? c.env.DB.prepare(`SELECT * FROM orders ${where} ORDER BY created_at DESC LIMIT 200`).bind(status)
    : c.env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200')
  const res = await stmt.all()

  return c.json({
    orders: (res.results || []).map((o) => ({
      id: o.id,
      profileKey: o.profile_key,
      profileName: o.profile_name,
      packageName: o.package_name,
      ticketsGrant: o.tickets_grant,
      unlimitedDays: o.unlimited_days,
      amount: o.amount,
      uniqueCode: o.unique_code,
      totalPay: o.total_pay,
      method: o.method,
      status: o.status,
      createdAt: o.created_at,
      paidAt: o.paid_at,
    })),
  })
})

app.patch('/api/admin/orders/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json().catch(() => ({}))
  const action = String(body.action || '')
  const db = c.env.DB

  const order = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first()
  if (!order) return c.json({ error: 'Transaksi tidak ditemukan.' }, 404)

  if (action === 'approve' || action === 'recover') {
    if (order.status === 'paid') return c.json({ ok: true })
    if (action === 'approve' && order.status !== 'pending') {
      return c.json({ error: 'Hanya pesanan berstatus pending yang dapat disetujui.' }, 400)
    }
    if (action === 'recover' && order.status !== 'cancelled') {
      return c.json({ error: 'Hanya pesanan berstatus batal/kadaluarsa yang dapat dipulihkan.' }, 400)
    }
    const settleRes = await settleOrderAtomic(db, order, { allowCancelledRecovery: action === 'recover' })
    if (!settleRes.settled) {
      const msg =
        settleRes.reason === 'buyer_not_found'
          ? 'Akun pembeli sudah tidak ditemukan di database.'
          : 'Pesanan tidak dapat dilunaskan (status berubah secara bersamaan).'
      return c.json({ error: msg }, 409)
    }
    return c.json({ ok: true })
  }

  if (action === 'cancel' && order.status === 'pending') {
    const mtCancel = await cancelOrderAtMidtrans(c, db, order)
    if (mtCancel.settledInstead) {
      return c.json({ error: 'Transaksi ternyata sudah lunas di Midtrans dan otomatis dikreditkan.', status: 'paid' }, 409)
    }
    const upd = await db
      .prepare("UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'pending'")
      .bind(id)
      .run()
    if (Number(upd?.meta?.changes || 0) === 0) {
      const latest = await db.prepare('SELECT status FROM orders WHERE id = ?').bind(id).first()
      if (latest?.status === 'paid') {
        return c.json({ error: 'Transaksi sudah lunas secara bersamaan dan tidak dapat dibatalkan.', status: 'paid' }, 409)
      }
    }
    return c.json({ ok: true })
  }

  return c.json({ error: 'Aksi tidak valid.' }, 400)
})

/* ============================================================================
 * CEK FORMASI SSCASN & PELAMAR INSTANSI (USER + ADMIN)
 * ========================================================================== */
registerCekFormasiRoutes(app, {
  optionalActiveUser,
  onDataChanged: () => {
    _memPublicMeta = null
  },
})

export default app
