/**
 * Rute API Cloudflare Worker untuk fitur Cek Formasi SSCASN & Pelamar Instansi.
 * - Rute peserta (/api/cek-formasi/*) wajib login (requireActiveUser).
 * - Informasi pelamar & rasio persaingan HANYA dikembalikan jika akun Premium
 *   (is_vip_buyer = 1 atau tickets > 0) — ditegakkan ketat di sisi server.
 * - Rute admin (/api/admin/cek-formasi/*) dilindungi catch-all requireAdmin di worker/index.js.
 */

import {
  DEFAULT_PELAMAR_SETTINGS,
  PELAMAR_BASIS,
  computeInstansiStats,
} from '../src/lib/cekFormasi/pelamar.js'
import {
  collator,
  jenjangJurusan,
  norm,
  parseSearchQuery,
  splitPendidikan,
  toNum,
} from '../src/lib/cekFormasi/text.js'
import { UNKNOWN_PROVINSI } from '../src/lib/cekFormasi/wilayah.js'

const META_KEY = 'sscasn_meta'
const FACETS_BASE_KEY = 'sscasn_facets_base'
const FACETS_PEND_PREFIX = 'sscasn_facets_pend_'
const STATS_GLOBAL_KEY = 'sscasn_stats_global'
const PELAMAR_SETTINGS_KEY = 'sscasn_pelamar_settings'

const GAJI_META = [
  { key: 'g1', label: '< Rp 3 jt' },
  { key: 'g2', label: 'Rp 3 – 5 jt' },
  { key: 'g3', label: 'Rp 5 – 7,5 jt' },
  { key: 'g4', label: 'Rp 7,5 – 10 jt' },
  { key: 'g5', label: 'Rp 10 – 15 jt' },
  { key: 'g6', label: '≥ Rp 15 jt' },
]

// In-memory Worker isolate caches (TTL singkat) untuk memotong D1 Rows Read secara drastis
let _memMeta = null // { data, exp }
let _memFacets = null // { data, exp }
let _memGlobalStats = null // { data, exp }
let _memPelamar = null // { data, exp }
const _memQueryCache = new Map() // key -> { data, exp }
const QUERY_CACHE_MAX = 100
const _memPublicRate = new Map() // bucket -> { count, resetAt }

function checkPublicMemRate(c, scope, maxHits, windowMs = 60_000) {
  const ip =
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    'local'
  if (ip === 'local' || ip === '127.0.0.1' || ip === '::1') return true
  const key = `${scope}:${ip}`
  const now = Date.now()
  if (_memPublicRate.size > 5000) _memPublicRate.clear()
  const cur = _memPublicRate.get(key)
  if (!cur || cur.resetAt <= now) {
    _memPublicRate.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  if (cur.count >= maxHits) return false
  cur.count += 1
  return true
}

let _onDataChanged = null

function clearCekFormasiMemCaches() {
  _memMeta = null
  _memFacets = null
  _memGlobalStats = null
  _memPelamar = null
  _memQueryCache.clear()
  _onDataChanged?.()
}

function getQueryCache(key) {
  const hit = _memQueryCache.get(key)
  if (!hit) return null
  if (hit.exp <= Date.now()) {
    _memQueryCache.delete(key)
    return null
  }
  return hit.data
}

function setQueryCache(key, data, ttlMs = 180_000) {
  if (_memQueryCache.size >= QUERY_CACHE_MAX) {
    const oldestKey = _memQueryCache.keys().next().value
    if (oldestKey !== undefined) _memQueryCache.delete(oldestKey)
  }
  _memQueryCache.set(key, { data, exp: Date.now() + ttlMs })
}

function aggregateStatsSinglePass(rows) {
  let totalFormasi = 0
  let totalKebutuhan = 0
  let gajiMax = 0
  let totalStr = 0
  let tanpaGaji = 0

  const instMap = new Map()
  const provMap = new Map()
  const jabMap = new Map()
  const jenisMap = new Map()
  const rumpunMap = new Map()
  const jenjMap = new Map()
  const gajiMap = new Map()

  const addAgg = (map, key, keb) => {
    const k = String(key || '')
    let cur = map.get(k)
    if (!cur) map.set(k, (cur = { key: k, label: k, formasi: 0, kebutuhan: 0 }))
    cur.formasi += 1
    cur.kebutuhan += keb
  }

  for (const r of rows || []) {
    totalFormasi += 1
    const keb = Number(r.jumlah || 0)
    totalKebutuhan += keb
    const gm = Number(r.gaji_max || 0)
    if (gm > gajiMax) gajiMax = gm
    if (Number(r.is_butuh_str) === 1) totalStr += 1
    if (!gm || gm <= 0) {
      tanpaGaji += 1
    } else {
      const bucket =
        gm < 3000000
          ? 'g1'
          : gm < 5000000
            ? 'g2'
            : gm < 7500000
              ? 'g3'
              : gm < 10000000
                ? 'g4'
                : gm < 15000000
                  ? 'g5'
                  : 'g6'
      addAgg(gajiMap, bucket, keb)
    }

    addAgg(instMap, r.instansi, keb)
    addAgg(provMap, r.provinsi, keb)
    addAgg(jabMap, r.nama_jabatan, keb)
    addAgg(jenisMap, r.jenis_formasi, keb)
    addAgg(rumpunMap, r.rumpun, keb)

    const jt = String(r.jenjang_tokens || '')
    if (jt) {
      for (const tok of jt.split('|')) {
        if (tok) addAgg(jenjMap, tok, keb)
      }
    }
  }

  const sortByKeb = (arr) => arr.sort((a, b) => b.kebutuhan - a.kebutuhan || b.formasi - a.formasi)

  return {
    summary: {
      totalFormasi,
      totalKebutuhan,
      totalInstansi: instMap.size,
      totalJabatan: jabMap.size,
      gajiMax,
      totalStr,
      tanpaGaji,
    },
    instansi: sortByKeb([...instMap.values()]),
    provinsi: sortByKeb([...provMap.values()]),
    jabatan: sortByKeb([...jabMap.values()]).slice(0, 30),
    jenis: sortByKeb([...jenisMap.values()]),
    rumpun: sortByKeb([...rumpunMap.values()]),
    jenjang: sortByKeb([...jenjMap.values()]),
    gaji: GAJI_META.map((b) => ({
      key: b.key,
      label: b.label,
      formasi: Number(gajiMap.get(b.key)?.formasi || 0),
      kebutuhan: Number(gajiMap.get(b.key)?.kebutuhan || 0),
    })),
  }
}

async function saveFacetsChunked(db, facets) {
  const base = {
    instansi: facets.instansi || [],
    provinsi: facets.provinsi || [],
    jabatan: facets.jabatan || [],
    jenis: facets.jenis || [],
    jenjang: facets.jenjang || [],
  }
  // Simpan pendidikan dalam format ringkas [value, count] & pecah per 400 item (< 35 KB/chunk)
  const pendPairs = (facets.pendidikan || []).map((p) => [p.value, Number(p.count || 0)])
  const CHUNK = 400
  const chunks = []
  for (let i = 0; i < pendPairs.length; i += CHUNK) {
    chunks.push(pendPairs.slice(i, i + CHUNK))
  }
  base.pendChunkCount = chunks.length

  const now = new Date().toISOString()
  await db.prepare(`DELETE FROM site_settings WHERE key LIKE ?`).bind(`${FACETS_PEND_PREFIX}%`).run()
  const stmt = db.prepare(
    `INSERT INTO site_settings (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  )
  const stmts = [stmt.bind(FACETS_BASE_KEY, JSON.stringify(base), now)]
  for (let i = 0; i < chunks.length; i++) {
    stmts.push(stmt.bind(`${FACETS_PEND_PREFIX}${i}`, JSON.stringify(chunks[i]), now))
  }
  await db.batch(stmts)
}

async function loadMetaCached(db) {
  const now = Date.now()
  if (_memMeta && _memMeta.exp > now) return _memMeta.data
  const data = await getSettingJson(db, META_KEY, null)
  if (data) _memMeta = { data, exp: now + 5 * 60 * 1000 }
  return data
}

async function loadFacetsChunked(db) {
  const now = Date.now()
  if (_memFacets && _memFacets.exp > now) return _memFacets.data

  const base = await getSettingJson(db, FACETS_BASE_KEY, null)
  if (!base) return null
  const n = Number(base.pendChunkCount || 0)
  const pendidikan = []
  if (n > 0) {
    const res = await db
      .prepare(`SELECT key, value_json FROM site_settings WHERE key LIKE ? ORDER BY key ASC`)
      .bind(`${FACETS_PEND_PREFIX}%`)
      .all()
    const byIdx = (res?.results || [])
      .map((r) => ({ idx: Number(r.key.slice(FACETS_PEND_PREFIX.length)) || 0, json: r.value_json }))
      .sort((a, b) => a.idx - b.idx)
    for (const row of byIdx) {
      try {
        for (const pair of JSON.parse(row.json || '[]')) {
          if (Array.isArray(pair) && pair[0]) {
            pendidikan.push({ value: pair[0], label: pair[0], count: Number(pair[1] || 0) })
          }
        }
      } catch {
        // ignore
      }
    }
  }
  const result = {
    instansi: base.instansi || [],
    provinsi: base.provinsi || [],
    jabatan: base.jabatan || [],
    jenis: base.jenis || [],
    jenjang: base.jenjang || [],
    pendidikan,
  }
  _memFacets = { data: result, exp: now + 5 * 60 * 1000 }
  return result
}

function isProfilePremium(profile) {
  const isUnlimited = profile?.unlimited_until && new Date(profile.unlimited_until).getTime() > Date.now()
  return Boolean(profile?.is_vip_buyer) || Boolean(isUnlimited) || Number(profile?.tickets || 0) > 0
}

async function getSettingJson(db, key, fallback = null) {
  const row = await db.prepare('SELECT value_json FROM site_settings WHERE key = ?').bind(key).first()
  if (!row?.value_json) return fallback
  try {
    return JSON.parse(row.value_json)
  } catch {
    return fallback
  }
}

async function setSettingJson(db, key, value) {
  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO site_settings (key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    )
    .bind(key, JSON.stringify(value), now)
    .run()
}

function escapeLike(str) {
  return String(str || '').replace(/[\\%_]/g, '\\$&')
}

function ftsTokens(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
}

function ftsPhrase(str) {
  const toks = ftsTokens(str)
  if (!toks.length) return ''
  return `"${toks.join(' ')}"`
}

function buildWhereClause(params) {
  const clauses = []
  const binds = []
  const ftsParts = []

  const instansi = String(params.instansi || '').trim().slice(0, 180)
  if (instansi) {
    clauses.push('instansi = ?')
    binds.push(instansi)
  }

  const provinsi = String(params.provinsi || '').trim().slice(0, 120)
  if (provinsi) {
    clauses.push('provinsi = ?')
    binds.push(provinsi)
  }

  const jabatan = String(params.jabatan || '').trim().slice(0, 180)
  if (jabatan) {
    clauses.push('nama_jabatan = ?')
    binds.push(jabatan)
  }

  const jenis = String(params.jenis || '').trim().slice(0, 100)
  if (jenis) {
    clauses.push('jenis_formasi = ?')
    binds.push(jenis)
  }

  const jenjang = norm(String(params.jenjang || '').slice(0, 60))
  if (jenjang) {
    const ph = ftsPhrase(jenjang)
    if (ph) ftsParts.push(`jenjang_tokens:${ph}`)
    clauses.push("jenjang_tokens LIKE ? ESCAPE '\\'")
    binds.push(`%|${escapeLike(jenjang)}|%`)
  }

  const pendidikanRaw = String(params.pendidikan || '').trim().slice(0, 160)
  if (pendidikanRaw) {
    const pendNorm = norm(pendidikanRaw)
    const { jenjang: pJenj, jurusan: pJur } = jenjangJurusan(pendNorm)
    if (pJur === 'SEMUA JURUSAN' && pJenj) {
      const ph = ftsPhrase(pJenj)
      if (ph) ftsParts.push(`jenjang_tokens:${ph}`)
      clauses.push("jenjang_tokens LIKE ? ESCAPE '\\'")
      binds.push(`%|${escapeLike(pJenj)}|%`)
    } else if (pJenj && pJur) {
      const ph1 = ftsPhrase(pendNorm)
      const ph2 = ftsPhrase(`${pJenj} SEMUA JURUSAN`)
      if (ph1 && ph2) ftsParts.push(`pendidikan_tokens:(${ph1} OR ${ph2})`)
      clauses.push("(pendidikan_tokens LIKE ? ESCAPE '\\' OR pendidikan_tokens LIKE ? ESCAPE '\\')")
      binds.push(`%|${escapeLike(pendNorm)}|%`, `%|${escapeLike(`${pJenj} SEMUA JURUSAN`)}|%`)
    } else {
      const toks = ftsTokens(pendNorm)
      if (toks.length) ftsParts.push(`pendidikan_tokens:(${toks.map((t) => `"${t}"*`).join(' AND ')})`)
      clauses.push("pendidikan_tokens LIKE ? ESCAPE '\\'")
      binds.push(`%${escapeLike(pendNorm)}%`)
    }
  }

  const q = String(params.q || '').trim().slice(0, 120)
  if (q) {
    const { include, exclude } = parseSearchQuery(q)
    for (const term of include.slice(0, 6)) {
      const toks = ftsTokens(term)
      if (toks.length) {
        ftsParts.push(`search_text:(${toks.map((t) => `"${t}"*`).join(' AND ')})`)
      }
      clauses.push("search_text LIKE ? ESCAPE '\\'")
      binds.push(`%${escapeLike(term)}%`)
    }
    for (const term of exclude.slice(0, 4)) {
      clauses.push("search_text NOT LIKE ? ESCAPE '\\'")
      binds.push(`%${escapeLike(term)}%`)
    }
  }

  if (ftsParts.length > 0) {
    clauses.unshift('rowid IN (SELECT rowid FROM sscasn_formasi_fts WHERE sscasn_formasi_fts MATCH ?)')
    binds.unshift(ftsParts.join(' AND '))
  }

  return {
    whereSql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    binds,
  }
}

async function getPelamarContext(db, metaObj) {
  const now = Date.now()
  const kebVer = metaObj?.rebuiltAt || ''
  if (_memPelamar && _memPelamar.exp > now && _memPelamar.kebVer === kebVer) {
    return _memPelamar.data
  }
  const [settings, rowsRes] = await Promise.all([
    getSettingJson(db, PELAMAR_SETTINGS_KEY, DEFAULT_PELAMAR_SETTINGS),
    db.prepare('SELECT id, instansi, pelamar, submit, tanggal, jam, sumber, updated_at FROM sscasn_pelamar ORDER BY tanggal ASC, jam ASC').all(),
  ])
  const entries = rowsRes?.results || []
  const cfg = { ...DEFAULT_PELAMAR_SETTINGS, ...(settings || {}) }
  const kebMap = new Map(Object.entries(metaObj?.kebutuhanPerInstansi || {}).map(([k, v]) => [k, Number(v || 0)]))
  const statsMap = computeInstansiStats(entries, cfg, kebMap)
  const latestUpdate = entries.reduce((acc, e) => (!acc || e.tanggal > acc ? e.tanggal : acc), null)
  const latestUpdatedAt = entries.reduce((acc, e) => (!acc || (e.updated_at && e.updated_at > acc) ? e.updated_at : acc), null)
  const data = { entries, settings: cfg, statsMap, instansiCount: statsMap.size, latestDate: latestUpdate, latestUpdatedAt }
  _memPelamar = { data, kebVer, exp: now + 3 * 60 * 1000 }
  return data
}

function serializeFormasiRow(row, { isPremium, pelamarStatsMap, pelamarBasis }) {
  const st = isPremium && pelamarStatsMap ? pelamarStatsMap.get(row.instansi) || null : null
  const jumlah = Number(row.jumlah || 0)
  const pesaingCount = isPremium && row.pesaing_count !== null && row.pesaing_count !== undefined ? Number(row.pesaing_count) : null
  const rasioFormasi = pesaingCount !== null && jumlah > 0 ? pesaingCount / jumlah : null

  return {
    uid: row.uid,
    event_id: row.event_id,
    nama_event: row.nama_event,
    instansi: row.instansi,
    jenis_pengadaan: row.jenis_pengadaan,
    jenis_formasi: row.jenis_formasi,
    jabatan_kode: row.jabatan_kode,
    nama_jabatan: row.nama_jabatan,
    rumpun: row.rumpun,
    group_pendidikan: row.group_pendidikan,
    nama_pendidikan: row.nama_pendidikan,
    lokasi_formasi: row.lokasi_formasi,
    provinsi: row.provinsi,
    kabkota: row.kabkota || null,
    jumlah,
    usia_min: row.usia_min !== null && row.usia_min !== undefined ? Number(row.usia_min) : null,
    usia_max: row.usia_max !== null && row.usia_max !== undefined ? Number(row.usia_max) : null,
    gaji_min: row.gaji_min !== null && row.gaji_min !== undefined ? Number(row.gaji_min) : null,
    gaji_max: row.gaji_max !== null && row.gaji_max !== undefined ? Number(row.gaji_max) : null,
    is_butuh_str: Boolean(row.is_butuh_str),
    is_disabilitas: Boolean(row.is_disabilitas),
    jurusan_count: Number(row.jurusan_count || 1000),
    // Data pelamar hanya diberikan ke akun Premium (null untuk akun Free)
    pesaing_count: pesaingCount,
    rasio_formasi: rasioFormasi,
    pelamar_instansi: st ? st.pelamar : null,
    submit_instansi: st ? st.submit : null,
    kebutuhan_instansi: st ? st.kebutuhan : null,
    rasio_instansi: st ? st.rasio : null,
    basis_fallback: st ? st.basisFallback : false,
    pelamar_basis: isPremium ? pelamarBasis : null,
  }
}

export async function rebuildCekFormasiCaches(db, extraMeta = {}) {
  const [summaryRow, eventRows, instansiRows, provRows, jabRows, jenisRows, pendRows] = await Promise.all([
    db
      .prepare(
        `SELECT
           COUNT(*) AS totalFormasi,
           COALESCE(SUM(jumlah), 0) AS totalKebutuhan,
           COUNT(DISTINCT instansi) AS totalInstansi,
           SUM(CASE WHEN pesaing_count IS NOT NULL THEN 1 ELSE 0 END) AS pesaingRows
         FROM sscasn_formasi`
      )
      .first(),
    db
      .prepare(
        `SELECT event_id, MAX(nama_event) AS nama_event, COUNT(*) AS total, COALESCE(SUM(jumlah), 0) AS kebutuhan
         FROM sscasn_formasi
         GROUP BY event_id
         ORDER BY total DESC`
      )
      .all(),
    db
      .prepare(
        `SELECT instansi AS value, COUNT(*) AS count, COALESCE(SUM(jumlah), 0) AS kebutuhan
         FROM sscasn_formasi
         WHERE instansi != ''
         GROUP BY instansi`
      )
      .all(),
    db
      .prepare(
        `SELECT provinsi AS value, COUNT(*) AS count, COALESCE(SUM(jumlah), 0) AS kebutuhan
         FROM sscasn_formasi
         WHERE provinsi != ''
         GROUP BY provinsi`
      )
      .all(),
    db
      .prepare(
        `SELECT nama_jabatan AS value, COUNT(*) AS count, COALESCE(SUM(jumlah), 0) AS kebutuhan
         FROM sscasn_formasi
         WHERE nama_jabatan != ''
         GROUP BY nama_jabatan`
      )
      .all(),
    db
      .prepare(
        `SELECT jenis_formasi AS value, COUNT(*) AS count, COALESCE(SUM(jumlah), 0) AS kebutuhan
         FROM sscasn_formasi
         WHERE jenis_formasi != ''
         GROUP BY jenis_formasi`
      )
      .all(),
    db
      .prepare(
        `SELECT pendidikan_tokens, jenjang_tokens, COUNT(*) AS cnt, COALESCE(SUM(jumlah), 0) AS keb
         FROM sscasn_formasi
         WHERE pendidikan_tokens != ''
         GROUP BY pendidikan_tokens, jenjang_tokens`
      )
      .all(),
  ])

  const jenjangMap = new Map()
  const pendMap = new Map()
  for (const r of pendRows?.results || []) {
    const cnt = Number(r.cnt || 0)
    const keb = Number(r.keb || 0)
    for (const j of String(r.jenjang_tokens || '').split('|').filter(Boolean)) {
      let cur = jenjangMap.get(j)
      if (!cur) jenjangMap.set(j, (cur = { value: j, label: j, count: 0, kebutuhan: 0 }))
      cur.count += cnt
      cur.kebutuhan += keb
    }
    for (const p of String(r.pendidikan_tokens || '').split('|').filter(Boolean)) {
      let cur = pendMap.get(p)
      if (!cur) pendMap.set(p, (cur = { value: p, label: p, count: 0, kebutuhan: 0 }))
      cur.count += cnt
      cur.kebutuhan += keb
    }
  }

  const sortOpts = (arr) =>
    [...arr]
      .map((x) => ({ value: x.value, label: x.label || x.value, count: Number(x.count || 0), kebutuhan: Number(x.kebutuhan || 0) }))
      .sort((a, b) => (a.value === UNKNOWN_PROVINSI) - (b.value === UNKNOWN_PROVINSI) || collator.compare(a.label, b.label))

  const instansiList = sortOpts(instansiRows?.results || [])
  const kebutuhanPerInstansi = Object.fromEntries(instansiList.map((x) => [x.value, x.kebutuhan]))

  const prevMeta = await getSettingJson(db, META_KEY, {})
  const now = new Date().toISOString()
  const meta = {
    syncedAt: extraMeta.syncedAt || prevMeta?.syncedAt || now,
    totalFormasi: Number(summaryRow?.totalFormasi || 0),
    totalKebutuhan: Number(summaryRow?.totalKebutuhan || 0),
    totalInstansi: Number(summaryRow?.totalInstansi || 0),
    hasPesaingFormasi: Number(summaryRow?.pesaingRows || 0) > 0,
    pesaingKey: extraMeta.pesaingKey ?? prevMeta?.pesaingKey ?? null,
    events: (eventRows?.results || []).map((e) => ({
      event_id: e.event_id,
      nama_event: e.nama_event,
      total: Number(e.total || 0),
      kebutuhan: Number(e.kebutuhan || 0),
    })),
    kebutuhanPerInstansi,
    rebuiltAt: now,
  }

  const facets = {
    instansi: instansiList,
    provinsi: sortOpts(provRows?.results || []),
    jabatan: sortOpts(jabRows?.results || []),
    jenis: sortOpts(jenisRows?.results || []),
    jenjang: sortOpts([...jenjangMap.values()]),
    pendidikan: sortOpts([...pendMap.values()]),
  }

  // Hitung statistik global dalam 1 pass SQL (hemat 8x dibanding 8 query terpisah) dan simpan di site_settings
  const statsRows = await db
    .prepare(
      `SELECT instansi, provinsi, nama_jabatan, jenis_formasi, rumpun, gaji_max, jumlah, is_butuh_str, jenjang_tokens
       FROM sscasn_formasi`
    )
    .all()
  const globalStats = aggregateStatsSinglePass(statsRows?.results || [])

  await Promise.all([
    setSettingJson(db, META_KEY, meta),
    saveFacetsChunked(db, facets),
    setSettingJson(db, STATS_GLOBAL_KEY, globalStats),
  ])
  clearCekFormasiMemCaches()
  return { meta, facets, globalStats }
}

const ORDER_BY_SQL = {
  // Menggunakan index B-Tree langsung agar ORDER BY ... LIMIT 20 hanya membaca ~20 baris (bukan 28.683 baris!)
  default: 'instansi ASC, nama_jabatan ASC, uid ASC',
  kebutuhan: 'jumlah DESC',
  gaji: 'gaji_max DESC',
  usia: 'COALESCE(usia_max, -1) DESC, jumlah DESC',
  jabatan: 'nama_jabatan ASC',
  instansi: 'instansi ASC, nama_jabatan ASC, uid ASC',
  provinsi: 'provinsi ASC',
  spesifik: 'jurusan_count ASC, jumlah DESC',
}

function getExactFacetCountFromCache(q, facets) {
  if (!facets) return null
  const active = []
  const keys = ['instansi', 'provinsi', 'jabatan', 'jenis', 'jenjang', 'pendidikan', 'q']
  for (const k of keys) {
    const v = String(q[k] || '').trim()
    if (v) active.push([k, v])
  }
  if (active.length !== 1) return null
  const [field, val] = active[0]
  if (field === 'pendidikan' || field === 'q') return null
  const list = facets[field]
  if (!Array.isArray(list)) return null
  const target = field === 'jenjang' ? norm(val) : val
  const hit = list.find((item) => item.value === target)
  if (!hit) return { total: 0, totalKebutuhan: 0 }
  return { total: Number(hit.count || 0), totalKebutuhan: Number(hit.kebutuhan || 0) }
}

export function registerCekFormasiRoutes(app, { optionalActiveUser, onDataChanged }) {
  _onDataChanged = typeof onDataChanged === 'function' ? onDataChanged : null
  /* ==========================================================================
   * RUTE PESERTA & TAMU (CARI FORMASI TERBUKA; PELAMAR KHUSUS AKUN PREMIUM)
   * ======================================================================== */

  app.get('/api/cek-formasi/meta', optionalActiveUser, async (c) => {
    const db = c.env.DB
    const profile = c.get('authProfile')
    const isPremium = isProfilePremium(profile)

    let [meta, facets] = await Promise.all([
      loadMetaCached(db),
      loadFacetsChunked(db),
    ])

    if (!meta || !facets) {
      const countRow = await db.prepare('SELECT COUNT(*) AS n FROM sscasn_formasi').first()
      if (Number(countRow?.n || 0) > 0) {
        const rebuilt = await rebuildCekFormasiCaches(db)
        meta = rebuilt.meta
        facets = rebuilt.facets
      } else {
        meta = {
          syncedAt: null,
          totalFormasi: 0,
          totalKebutuhan: 0,
          totalInstansi: 0,
          hasPesaingFormasi: false,
          events: [],
          kebutuhanPerInstansi: {},
        }
        facets = { instansi: [], provinsi: [], jabatan: [], jenis: [], jenjang: [], pendidikan: [] }
      }
    }

    const pelamarCtx = await getPelamarContext(db, meta)

    c.header('Cache-Control', 'private, no-store')
    return c.json({
      isPremium,
      syncedAt: meta.syncedAt,
      totalFormasi: meta.totalFormasi,
      totalKebutuhan: meta.totalKebutuhan,
      totalInstansi: meta.totalInstansi,
      events: meta.events || [],
      hasPesaingFormasi: Boolean(meta.hasPesaingFormasi),
      pelamar: {
        available: pelamarCtx.instansiCount > 0,
        instansiCount: pelamarCtx.instansiCount,
        latestDate: pelamarCtx.latestDate,
        latestUpdatedAt: pelamarCtx.latestUpdatedAt,
        basis: pelamarCtx.settings.basis,
        basisLabel: PELAMAR_BASIS[pelamarCtx.settings.basis]?.short || 'pelamar',
        tutup: pelamarCtx.settings.tutup,
        locked: !isPremium,
      },
      facets,
    })
  })

  app.get('/api/cek-formasi', optionalActiveUser, async (c) => {
    if (!checkPublicMemRate(c, 'cf_list', 45, 60_000)) {
      return c.json({ error: 'Terlalu banyak permintaan pencarian. Mohon tunggu beberapa detik.' }, 429)
    }

    const db = c.env.DB
    const profile = c.get('authProfile')
    const isPremium = isProfilePremium(profile)

    const q = c.req.query()
    const rawPage = Math.max(1, Math.min(500, Math.floor(Number(q.page || 1) || 1)))
    const pageSize = Math.min(50, Math.max(10, Math.floor(Number(q.pageSize || 20) || 20)))
    let page = rawPage
    let offset = (page - 1) * pageSize
    let sort = String(q.sort || 'default')

    // Akun non-premium tidak diizinkan menyortir berdasarkan data pelamar/pesaing
    if (!isPremium && (sort === 'rasioInstansi' || sort === 'rasioInstansiKetat' || sort === 'pesaing' || sort === 'rasio')) {
      sort = 'default'
    }

    const { whereSql, binds } = buildWhereClause(q)
    const meta = (await loadMetaCached(db)) || {}
    const cacheKey = `list:${isPremium ? 'pro' : 'free'}:${meta.rebuiltAt || '0'}:${JSON.stringify({
      instansi: q.instansi || '',
      provinsi: q.provinsi || '',
      jabatan: q.jabatan || '',
      jenis: q.jenis || '',
      jenjang: q.jenjang || '',
      pendidikan: q.pendidikan || '',
      q: q.q || '',
      sort,
      page,
      pageSize,
    })}`
    const cachedList = getQueryCache(cacheKey)
    if (cachedList) {
      c.header('Cache-Control', 'private, no-store')
      return c.json(cachedList)
    }

    const pelamarCtx = isPremium ? await getPelamarContext(db, meta) : null

    // Hindari full-scan COUNT(*) bila tanpa filter atau filter 1 facet eksak (ambil langsung dari cache!)
    let total = 0
    let totalKebutuhan = 0
    if (!whereSql && typeof meta.totalFormasi === 'number') {
      total = Number(meta.totalFormasi || 0)
      totalKebutuhan = Number(meta.totalKebutuhan || 0)
    } else {
      const facets = await loadFacetsChunked(db)
      const exactHit = getExactFacetCountFromCache(q, facets)
      if (exactHit) {
        total = exactHit.total
        totalKebutuhan = exactHit.totalKebutuhan
      } else {
        const countRow = await db
          .prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(jumlah), 0) AS totalKebutuhan FROM sscasn_formasi ${whereSql}`)
          .bind(...binds)
          .first()
        total = Number(countRow?.total || 0)
        totalKebutuhan = Number(countRow?.totalKebutuhan || 0)
      }
    }
    const pageCount = Math.max(1, Math.ceil(total / pageSize))
    if (page > pageCount) {
      page = pageCount
      offset = (page - 1) * pageSize
    }

    let rows = []
    const SELECT_COLS = `uid, event_id, nama_event, instansi, jenis_pengadaan, jenis_formasi,
      jabatan_kode, nama_jabatan, rumpun, group_pendidikan, nama_pendidikan,
      lokasi_formasi, provinsi, kabkota, jumlah, usia_min, usia_max, gaji_min, gaji_max,
      is_butuh_str, is_disabilitas, jurusan_count, pesaing_count`

    if (total > 0) {
      if (isPremium && (sort === 'rasioInstansi' || sort === 'rasioInstansiKetat') && pelamarCtx && pelamarCtx.statsMap.size > 0) {
        const rankedInstansi = [...pelamarCtx.statsMap.values()]
          .filter((s) => s.rasio !== null)
          .sort((a, b) => (sort === 'rasioInstansiKetat' ? b.rasio - a.rasio : a.rasio - b.rasio))
          .map((s) => s.instansi)

        if (rankedInstansi.length > 0 && rankedInstansi.length + binds.length <= 85) {
          const caseParts = rankedInstansi.map((_, idx) => `WHEN ? THEN ${idx}`).join(' ')
          const orderSql = `CASE instansi ${caseParts} ELSE 999999 END ASC, jumlah DESC, nama_jabatan ASC`
          const res = await db
            .prepare(`SELECT ${SELECT_COLS} FROM sscasn_formasi ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`)
            .bind(...binds, ...rankedInstansi, pageSize, offset)
            .all()
          rows = res?.results || []
        } else {
          // Fallback bila jumlah instansi berdata > 85: ambil pasangan ringan lalu slice halaman
          const lightRes = await db
            .prepare(`SELECT uid, instansi, jumlah FROM sscasn_formasi ${whereSql}`)
            .bind(...binds)
            .all()
          const rankedMap = new Map(rankedInstansi.map((n, i) => [n, i]))
          const sortedLight = (lightRes?.results || []).sort((a, b) => {
            const ra = rankedMap.has(a.instansi) ? rankedMap.get(a.instansi) : 999999
            const rb = rankedMap.has(b.instansi) ? rankedMap.get(b.instansi) : 999999
            return ra - rb || Number(b.jumlah || 0) - Number(a.jumlah || 0)
          })
          const pageUids = sortedLight.slice(offset, offset + pageSize).map((x) => x.uid)
          if (pageUids.length) {
            const placeholders = pageUids.map(() => '?').join(',')
            const fullRes = await db
              .prepare(`SELECT ${SELECT_COLS} FROM sscasn_formasi WHERE uid IN (${placeholders})`)
              .bind(...pageUids)
              .all()
            const byUid = new Map((fullRes?.results || []).map((r) => [r.uid, r]))
            rows = pageUids.map((u) => byUid.get(u)).filter(Boolean)
          }
        }
      } else {
        const orderSql = ORDER_BY_SQL[sort] || ORDER_BY_SQL.default
        const res = await db
          .prepare(`SELECT ${SELECT_COLS} FROM sscasn_formasi ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`)
          .bind(...binds, pageSize, offset)
          .all()
        rows = res?.results || []
      }
    }

    const items = rows.map((row) =>
      serializeFormasiRow(row, {
        isPremium,
        pelamarStatsMap: pelamarCtx?.statsMap || null,
        pelamarBasis: pelamarCtx?.settings?.basis || 'pelamar',
      })
    )

    const responsePayload = {
      isPremium,
      page,
      pageSize,
      pageCount,
      total,
      totalKebutuhan,
      items,
    }
    setQueryCache(cacheKey, responsePayload, 180_000)
    c.header('Cache-Control', 'private, no-store')
    return c.json(responsePayload)
  })

  app.post('/api/cek-formasi/by-uids', optionalActiveUser, async (c) => {
    const db = c.env.DB
    const profile = c.get('authProfile')
    const isPremium = isProfilePremium(profile)

    const body = await c.req.json().catch(() => ({}))
    const rawUids = Array.isArray(body.uids) ? body.uids.map((x) => String(x || '').trim()).filter(Boolean) : []
    const uids = [...new Set(rawUids)].slice(0, 60)
    if (!uids.length) return c.json({ isPremium, items: [] })

    const meta = (await loadMetaCached(db)) || {}
    const pelamarCtx = isPremium ? await getPelamarContext(db, meta) : null
    const placeholders = uids.map(() => '?').join(',')

    const res = await db
      .prepare(
        `SELECT uid, event_id, nama_event, instansi, jenis_pengadaan, jenis_formasi,
                jabatan_kode, nama_jabatan, rumpun, group_pendidikan, nama_pendidikan,
                lokasi_formasi, provinsi, kabkota, jumlah, usia_min, usia_max, gaji_min, gaji_max,
                is_butuh_str, is_disabilitas, jurusan_count, pesaing_count, jobdesc, persyaratan_ids_json
         FROM sscasn_formasi
         WHERE uid IN (${placeholders})`
      )
      .bind(...uids)
      .all()

    const byUid = new Map((res?.results || []).map((r) => [r.uid, r]))
    const items = uids
      .map((u) => byUid.get(u))
      .filter(Boolean)
      .map((row) => {
        let reqCount = 0
        try {
          reqCount = JSON.parse(row.persyaratan_ids_json || '[]').length
        } catch {
          reqCount = 0
        }
        return {
          ...serializeFormasiRow(row, {
            isPremium,
            pelamarStatsMap: pelamarCtx?.statsMap || null,
            pelamarBasis: pelamarCtx?.settings?.basis || 'pelamar',
          }),
          jobdesc: row.jobdesc || '',
          persyaratan_count: reqCount + (row.is_butuh_str ? 1 : 0),
        }
      })

    return c.json({ isPremium, items })
  })

  app.get('/api/cek-formasi/stats', optionalActiveUser, async (c) => {
    const db = c.env.DB
    const q = c.req.query()
    const { whereSql, binds } = buildWhereClause(q)

    // 1. Statistik global (tanpa filter): ambil dari cache memori atau 1 baris site_settings (hemat 229.464 -> 0-1 rows read!)
    if (!whereSql) {
      const now = Date.now()
      if (_memGlobalStats && _memGlobalStats.exp > now) {
        c.header('Cache-Control', 'public, max-age=300')
        return c.json(_memGlobalStats.data)
      }
      const saved = await getSettingJson(db, STATS_GLOBAL_KEY, null)
      if (saved && saved.summary) {
        _memGlobalStats = { data: saved, exp: now + 10 * 60 * 1000 }
        c.header('Cache-Control', 'public, max-age=300')
        return c.json(saved)
      }
      // Cache belum terbentuk: hitung 1 pass lalu simpan permanen ke site_settings
      const allRes = await db
        .prepare(
          `SELECT instansi, provinsi, nama_jabatan, jenis_formasi, rumpun, gaji_max, jumlah, is_butuh_str, jenjang_tokens
           FROM sscasn_formasi`
        )
        .all()
      const computed = aggregateStatsSinglePass(allRes?.results || [])
      await setSettingJson(db, STATS_GLOBAL_KEY, computed).catch(() => {})
      _memGlobalStats = { data: computed, exp: now + 10 * 60 * 1000 }
      c.header('Cache-Control', 'public, max-age=300')
      return c.json(computed)
    }

    // 2. Statistik terfilter: rate-limit publik (maks 20/mnt/IP) & LRU cache untuk mencegah pengurasan D1 rows read
    if (!checkPublicMemRate(c, 'cf_stats', 20, 60_000)) {
      return c.json({ error: 'Terlalu banyak permintaan statistik. Mohon tunggu beberapa detik.' }, 429)
    }
    const meta = (await loadMetaCached(db)) || {}
    const statsCacheKey = `stats:${meta.rebuiltAt || '0'}:${JSON.stringify({
      instansi: q.instansi || '',
      provinsi: q.provinsi || '',
      jabatan: q.jabatan || '',
      jenis: q.jenis || '',
      jenjang: q.jenjang || '',
      pendidikan: q.pendidikan || '',
      q: q.q || '',
    })}`
    const cachedStats = getQueryCache(statsCacheKey)
    if (cachedStats) {
      c.header('Cache-Control', 'public, max-age=180')
      return c.json(cachedStats)
    }

    const res = await db
      .prepare(
        `SELECT instansi, provinsi, nama_jabatan, jenis_formasi, rumpun, gaji_max, jumlah, is_butuh_str, jenjang_tokens
         FROM sscasn_formasi ${whereSql}`
      )
      .bind(...binds)
      .all()

    const computed = aggregateStatsSinglePass(res?.results || [])
    setQueryCache(statsCacheKey, computed, 180_000)
    c.header('Cache-Control', 'public, max-age=180')
    return c.json(computed)
  })

  app.get('/api/cek-formasi/pelamar', optionalActiveUser, async (c) => {
    const db = c.env.DB
    const profile = c.get('authProfile')
    const isPremium = isProfilePremium(profile)

    const meta = (await loadMetaCached(db)) || {}
    const pelamarCtx = await getPelamarContext(db, meta)

    // Penegakan ketat di server: akun Free tidak pernah menerima angka pelamar
    if (!isPremium) {
      return c.json({
        locked: true,
        isPremium: false,
        instansiCount: pelamarCtx.instansiCount,
        totalInstansiFormasi: Number(meta?.totalInstansi || 0),
        latestDate: pelamarCtx.latestDate,
        message: 'Fitur cek jumlah pelamar & rasio persaingan khusus untuk akun Premium.',
      })
    }

    const items = [...pelamarCtx.statsMap.values()].sort((a, b) => (a.rasio ?? 999999) - (b.rasio ?? 999999))
    const allInstansi = Object.keys(meta?.kebutuhanPerInstansi || {}).sort(collator.compare)
    const missing = allInstansi.filter((n) => !pelamarCtx.statsMap.has(n))

    return c.json({
      locked: false,
      isPremium: true,
      settings: pelamarCtx.settings,
      basisLabel: PELAMAR_BASIS[pelamarCtx.settings.basis]?.label || 'Pelamar',
      basisShort: PELAMAR_BASIS[pelamarCtx.settings.basis]?.short || 'pelamar',
      instansiCount: items.length,
      latestDate: pelamarCtx.latestDate,
      items,
      missing,
    })
  })

  app.get('/api/cek-formasi/detail/:uid', optionalActiveUser, async (c) => {
    const db = c.env.DB
    const profile = c.get('authProfile')
    const isPremium = isProfilePremium(profile)
    let uid = ''
    try {
      uid = decodeURIComponent(c.req.param('uid') || '')
    } catch {
      return c.json({ error: 'Parameter formasi tidak valid.' }, 400)
    }
    if (!uid) return c.json({ error: 'Parameter formasi tidak valid.' }, 400)

    const row = await db.prepare('SELECT * FROM sscasn_formasi WHERE uid = ?').bind(uid).first()
    if (!row) return c.json({ error: 'Formasi tidak ditemukan.' }, 404)

    let reqIds = []
    try {
      reqIds = JSON.parse(row.persyaratan_ids_json || '[]')
    } catch {
      reqIds = []
    }

    let persyaratan = []
    if (reqIds.length) {
      const uniqueIds = [...new Set(reqIds)].slice(0, 80)
      const placeholders = uniqueIds.map(() => '?').join(',')
      const reqRes = await db
        .prepare(`SELECT id, nama, mandatory, jenis_formasi_nama, wajib_label FROM sscasn_persyaratan WHERE id IN (${placeholders})`)
        .bind(...uniqueIds)
        .all()
      const byId = new Map((reqRes?.results || []).map((x) => [x.id, x]))
      persyaratan = reqIds.map((id) => byId.get(id)).filter(Boolean)
    }

    const meta = (await loadMetaCached(db)) || {}
    const pelamarCtx = await getPelamarContext(db, meta)
    const base = serializeFormasiRow(row, {
      isPremium,
      pelamarStatsMap: isPremium ? pelamarCtx.statsMap : null,
      pelamarBasis: pelamarCtx.settings.basis,
    })

    const instansiStat = isPremium ? pelamarCtx.statsMap.get(row.instansi) || null : null
    const hasPelamarForInstansi = pelamarCtx.statsMap.has(row.instansi)

    return c.json({
      isPremium,
      item: {
        ...base,
        jobdesc: row.jobdesc || '',
        pendidikan_list: splitPendidikan(row.nama_pendidikan).map(norm),
        persyaratan,
        has_pelamar_instansi: hasPelamarForInstansi,
        pelamar_detail: instansiStat,
      },
    })
  })

  /* ==========================================================================
   * RUTE ADMIN (DILINDUNGI CATCH-ALL requireAdmin DI worker/index.js)
   * ======================================================================== */

  app.get('/api/admin/cek-formasi/status', async (c) => {
    const db = c.env.DB
    let meta = await getSettingJson(db, META_KEY, null)
    if (!meta) {
      const countRow = await db.prepare('SELECT COUNT(*) AS n FROM sscasn_formasi').first()
      if (Number(countRow?.n || 0) > 0) {
        meta = (await rebuildCekFormasiCaches(db)).meta
      } else {
        meta = {
          syncedAt: null,
          totalFormasi: 0,
          totalKebutuhan: 0,
          totalInstansi: 0,
          events: [],
          kebutuhanPerInstansi: {},
        }
      }
    }
    const pelamarCtx = await getPelamarContext(db, meta)
    return c.json({
      meta,
      pelamarCount: pelamarCtx.entries.length,
      pelamarInstansiCount: pelamarCtx.instansiCount,
      pelamarSettings: pelamarCtx.settings,
    })
  })

  app.post('/api/admin/cek-formasi/import/start', async (c) => {
    const db = c.env.DB
    const body = await c.req.json().catch(() => ({}))
    const persyaratan = Array.isArray(body.persyaratan) ? body.persyaratan : []
    const batchId = `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

    // Simpan kamus persyaratan unik secara batch (30 baris per batch)
    const stmt = db.prepare(
      `INSERT INTO sscasn_persyaratan (id, nama, mandatory, jenis_formasi_nama, wajib_label)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         nama = excluded.nama,
         mandatory = excluded.mandatory,
         jenis_formasi_nama = excluded.jenis_formasi_nama,
         wajib_label = excluded.wajib_label`
    )
    const BATCH = 40
    for (let i = 0; i < persyaratan.length; i += BATCH) {
      const slice = persyaratan.slice(i, i + BATCH)
      await db.batch(
        slice.map((p) =>
          stmt.bind(
            String(p.id),
            String(p.nama || ''),
            Number(p.mandatory) === 1 ? 1 : 0,
            p.jenis_formasi_nama ? String(p.jenis_formasi_nama) : null,
            p.wajib_label ? String(p.wajib_label) : null
          )
        )
      )
    }

    return c.json({ ok: true, batchId, persyaratanSaved: persyaratan.length })
  })

  app.post('/api/admin/cek-formasi/import/chunk', async (c) => {
    const db = c.env.DB
    const body = await c.req.json().catch(() => ({}))
    const batchId = String(body.batchId || '').trim()
    const rows = Array.isArray(body.rows) ? body.rows : []
    if (!batchId) return c.json({ error: 'batchId wajib diisi.' }, 400)
    if (!rows.length) return c.json({ ok: true, inserted: 0 })
    if (rows.length > 250) return c.json({ error: 'Maksimal 250 baris per chunk.' }, 400)

    const now = new Date().toISOString()
    const stmt = db.prepare(
      `INSERT INTO sscasn_formasi (
        uid, event_id, nama_event, instansi, jenis_pengadaan, jenis_formasi,
        jabatan_kode, nama_jabatan, rumpun, group_pendidikan, nama_pendidikan,
        jenjang_tokens, pendidikan_tokens, lokasi_formasi, provinsi, kabkota,
        jumlah, usia_min, usia_max, gaji_min, gaji_max,
        is_butuh_str, is_disabilitas, jurusan_count, pesaing_count,
        jobdesc, persyaratan_ids_json, search_text, import_batch_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET
        event_id = excluded.event_id,
        nama_event = excluded.nama_event,
        instansi = excluded.instansi,
        jenis_pengadaan = excluded.jenis_pengadaan,
        jenis_formasi = excluded.jenis_formasi,
        jabatan_kode = excluded.jabatan_kode,
        nama_jabatan = excluded.nama_jabatan,
        rumpun = excluded.rumpun,
        group_pendidikan = excluded.group_pendidikan,
        nama_pendidikan = excluded.nama_pendidikan,
        jenjang_tokens = excluded.jenjang_tokens,
        pendidikan_tokens = excluded.pendidikan_tokens,
        lokasi_formasi = excluded.lokasi_formasi,
        provinsi = excluded.provinsi,
        kabkota = excluded.kabkota,
        jumlah = excluded.jumlah,
        usia_min = excluded.usia_min,
        usia_max = excluded.usia_max,
        gaji_min = excluded.gaji_min,
        gaji_max = excluded.gaji_max,
        is_butuh_str = excluded.is_butuh_str,
        is_disabilitas = excluded.is_disabilitas,
        jurusan_count = excluded.jurusan_count,
        pesaing_count = excluded.pesaing_count,
        jobdesc = excluded.jobdesc,
        persyaratan_ids_json = excluded.persyaratan_ids_json,
        search_text = excluded.search_text,
        import_batch_id = excluded.import_batch_id,
        updated_at = excluded.updated_at`
    )

    const statements = rows.map((r) =>
      stmt.bind(
        String(r.uid),
        String(r.event_id ?? '-'),
        String(r.nama_event ?? ''),
        String(r.instansi ?? ''),
        String(r.jenis_pengadaan ?? ''),
        String(r.jenis_formasi ?? ''),
        String(r.jabatan_kode ?? ''),
        String(r.nama_jabatan ?? ''),
        String(r.rumpun ?? 'Lainnya'),
        String(r.group_pendidikan ?? ''),
        String(r.nama_pendidikan ?? ''),
        String(r.jenjang_tokens ?? ''),
        String(r.pendidikan_tokens ?? ''),
        String(r.lokasi_formasi ?? ''),
        String(r.provinsi ?? UNKNOWN_PROVINSI),
        String(r.kabkota ?? ''),
        Math.max(0, Number(r.jumlah || 0)),
        r.usia_min === null || r.usia_min === undefined ? null : Number(r.usia_min),
        r.usia_max === null || r.usia_max === undefined ? null : Number(r.usia_max),
        r.gaji_min === null || r.gaji_min === undefined ? null : Number(r.gaji_min),
        r.gaji_max === null || r.gaji_max === undefined ? null : Number(r.gaji_max),
        r.is_butuh_str ? 1 : 0,
        r.is_disabilitas ? 1 : 0,
        Number(r.jurusan_count || 1000),
        r.pesaing_count === null || r.pesaing_count === undefined ? null : Number(r.pesaing_count),
        String(r.jobdesc ?? ''),
        String(r.persyaratan_ids_json ?? '[]'),
        String(r.search_text ?? ''),
        batchId,
        now
      )
    )

    await db.batch(statements)
    return c.json({ ok: true, inserted: rows.length })
  })

  app.post('/api/admin/cek-formasi/import/finish', async (c) => {
    const db = c.env.DB
    const body = await c.req.json().catch(() => ({}))
    const batchId = String(body.batchId || '').trim()
    const mode = body.mode === 'replace' ? 'replace' : 'merge'
    const eventIds = Array.isArray(body.eventIds) ? body.eventIds.map((x) => String(x)) : []
    const pesaingKey = body.pesaingKey || null

    if (!batchId) return c.json({ error: 'batchId wajib diisi.' }, 400)

    if (mode === 'replace') {
      await db.prepare('DELETE FROM sscasn_formasi WHERE import_batch_id != ?').bind(batchId).run()
    } else if (eventIds.length > 0) {
      const placeholders = eventIds.slice(0, 40).map(() => '?').join(',')
      await db
        .prepare(`DELETE FROM sscasn_formasi WHERE event_id IN (${placeholders}) AND import_batch_id != ?`)
        .bind(...eventIds.slice(0, 40), batchId)
        .run()
    }

    const { meta } = await rebuildCekFormasiCaches(db, {
      syncedAt: new Date().toISOString(),
      pesaingKey,
    })

    return c.json({ ok: true, meta })
  })

  app.delete('/api/admin/cek-formasi/data', async (c) => {
    const db = c.env.DB
    await db.batch([
      db.prepare('DELETE FROM sscasn_formasi'),
      db.prepare('DELETE FROM sscasn_persyaratan'),
      db
        .prepare('DELETE FROM site_settings WHERE key IN (?, ?, ?) OR key LIKE ?')
        .bind(META_KEY, FACETS_BASE_KEY, STATS_GLOBAL_KEY, `${FACETS_PEND_PREFIX}%`),
    ])
    clearCekFormasiMemCaches()
    return c.json({ ok: true })
  })

  /* --- Kelola Pelamar Instansi (Admin Only) --- */

  app.get('/api/admin/cek-formasi/pelamar', async (c) => {
    const db = c.env.DB
    const meta = await getSettingJson(db, META_KEY, {})
    const pelamarCtx = await getPelamarContext(db, meta)
    const items = [...pelamarCtx.statsMap.values()].sort((a, b) => (b.rasio ?? -1) - (a.rasio ?? -1))
    const instansiNames = Object.keys(meta?.kebutuhanPerInstansi || {}).sort(collator.compare)

    return c.json({
      settings: pelamarCtx.settings,
      entries: pelamarCtx.entries,
      items,
      instansiNames,
      kebutuhanPerInstansi: meta?.kebutuhanPerInstansi || {},
    })
  })

  app.put('/api/admin/cek-formasi/pelamar/settings', async (c) => {
    const db = c.env.DB
    const body = await c.req.json().catch(() => ({}))
    const prev = await getSettingJson(db, PELAMAR_SETTINGS_KEY, DEFAULT_PELAMAR_SETTINGS)
    const basis = PELAMAR_BASIS[body.basis] ? body.basis : prev?.basis || 'pelamar'
    const tutup = /^\d{4}-\d{2}-\d{2}$/.test(String(body.tutup || '')) ? String(body.tutup) : prev?.tutup || DEFAULT_PELAMAR_SETTINGS.tutup
    const next = { tutup, basis }
    await setSettingJson(db, PELAMAR_SETTINGS_KEY, next)
    clearCekFormasiMemCaches()
    return c.json({ ok: true, settings: next })
  })

  app.post('/api/admin/cek-formasi/pelamar', async (c) => {
    const db = c.env.DB
    const body = await c.req.json().catch(() => ({}))
    const instansi = String(body.instansi || '').trim()
    const pelamar = toNum(body.pelamar)
    const submit = body.submit === '' || body.submit === null || body.submit === undefined ? null : toNum(body.submit)
    const tanggal = String(body.tanggal || '').trim()
    const jam = String(body.jam || '').trim()
    const sumber = String(body.sumber || '').trim()

    if (!instansi || !pelamar || pelamar <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      return c.json({ error: 'Instansi, jumlah pelamar (> 0), dan tanggal (YYYY-MM-DD) wajib diisi.' }, 400)
    }

    const id = body.id ? String(body.id) : `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    const now = new Date().toISOString()

    await db
      .prepare(
        `INSERT INTO sscasn_pelamar (id, instansi, pelamar, submit, tanggal, jam, sumber, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(instansi, tanggal, jam) DO UPDATE SET
           pelamar = excluded.pelamar,
           submit = excluded.submit,
           sumber = excluded.sumber,
           updated_at = excluded.updated_at`
      )
      .bind(id, instansi, Math.round(pelamar), submit !== null ? Math.round(submit) : null, tanggal, jam, sumber, now)
      .run()

    clearCekFormasiMemCaches()
    return c.json({ ok: true })
  })

  app.post('/api/admin/cek-formasi/pelamar/bulk', async (c) => {
    const db = c.env.DB
    const body = await c.req.json().catch(() => ({}))
    const entries = Array.isArray(body.entries) ? body.entries : []
    if (!entries.length) return c.json({ error: 'Daftar rekap kosong.' }, 400)

    const now = new Date().toISOString()
    const stmt = db.prepare(
      `INSERT INTO sscasn_pelamar (id, instansi, pelamar, submit, tanggal, jam, sumber, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(instansi, tanggal, jam) DO UPDATE SET
         pelamar = excluded.pelamar,
         submit = excluded.submit,
         sumber = excluded.sumber,
         updated_at = excluded.updated_at`
    )

    const valid = []
    for (const e of entries) {
      const instansi = String(e?.instansi || '').trim()
      const pelamar = toNum(e?.pelamar)
      const tanggal = String(e?.tanggal || '').trim()
      if (!instansi || !pelamar || pelamar <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) continue
      const submit = e.submit === '' || e.submit === null || e.submit === undefined ? null : toNum(e.submit)
      const id = e.id ? String(e.id) : `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
      valid.push([
        id,
        instansi,
        Math.round(pelamar),
        submit !== null ? Math.round(submit) : null,
        tanggal,
        String(e.jam || '').trim(),
        String(e.sumber || '').trim(),
        now,
      ])
    }

    if (!valid.length) return c.json({ error: 'Tidak ada baris rekap yang valid.' }, 400)

    const BATCH = 40
    for (let i = 0; i < valid.length; i += BATCH) {
      await db.batch(valid.slice(i, i + BATCH).map((args) => stmt.bind(...args)))
    }

    if (body.settings && typeof body.settings === 'object') {
      const prev = await getSettingJson(db, PELAMAR_SETTINGS_KEY, DEFAULT_PELAMAR_SETTINGS)
      const basis = PELAMAR_BASIS[body.settings.basis] ? body.settings.basis : prev?.basis || 'pelamar'
      const tutup = /^\d{4}-\d{2}-\d{2}$/.test(String(body.settings.tutup || ''))
        ? String(body.settings.tutup)
        : prev?.tutup || DEFAULT_PELAMAR_SETTINGS.tutup
      await setSettingJson(db, PELAMAR_SETTINGS_KEY, { tutup, basis })
    }

    clearCekFormasiMemCaches()
    return c.json({ ok: true, saved: valid.length })
  })

  app.delete('/api/admin/cek-formasi/pelamar/:id', async (c) => {
    const db = c.env.DB
    const id = c.req.param('id')
    await db.prepare('DELETE FROM sscasn_pelamar WHERE id = ?').bind(id).run()
    clearCekFormasiMemCaches()
    return c.json({ ok: true })
  })
}
