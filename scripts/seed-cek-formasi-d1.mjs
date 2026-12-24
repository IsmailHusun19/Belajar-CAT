/**
 * Seed data awal Cek Formasi SSCASN & Pelamar Instansi ke Cloudflare D1.
 * Hanya MEMBACA file dari folder Cek Formasi (tidak mengubah atau menghapus folder lama).
 *
 * Penggunaan:
 *   node scripts/seed-cek-formasi-d1.mjs --local
 *   node scripts/seed-cek-formasi-d1.mjs --remote
 */

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { prepareRecordsForUpload } from '../src/lib/cekFormasi/dataset.js'
import { collator } from '../src/lib/cekFormasi/text.js'
import { UNKNOWN_PROVINSI } from '../src/lib/cekFormasi/wilayah.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DEFAULT_SRC_DIR = path.resolve(ROOT, '..', 'Cek Formasi', 'data')
const TMP_DIR = path.resolve(__dirname, '.tmp-cek-formasi-sql')
const DB_NAME = 'simulasi-cat-cpns-db'

const args = process.argv.slice(2)
const isRemote = args.includes('--remote')
const onlyMeta = args.includes('--only-meta')
const fromArg = args.find((a) => a.startsWith('--from='))
const startFrom = fromArg ? Number(fromArg.split('=')[1]) : 0
const targetFlag = isRemote ? '--remote' : '--local'
const srcArg = args.find((a) => a.startsWith('--src='))
const srcDir = srcArg ? path.resolve(srcArg.slice(6)) : DEFAULT_SRC_DIR

const formasiFile = path.join(srcDir, 'formasi.json')
const pelamarFile = path.join(srcDir, 'pelamar-instansi.json')

if (!fs.existsSync(formasiFile)) {
  console.error(`File tidak ditemukan: ${formasiFile}`)
  process.exit(1)
}

const sqlStr = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`)
const sqlNum = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? 'NULL' : String(Number(v)))

console.log(`Membaca ${formasiFile}...`)
const rawDataset = JSON.parse(fs.readFileSync(formasiFile, 'utf8'))
const rawRecords = Array.isArray(rawDataset?.records) ? rawDataset.records : []
const eventNames = Object.fromEntries((rawDataset?.events || []).map((e) => [String(e.event_id), e.nama_event]))

console.log(`Menyiapkan ${rawRecords.length} formasi...`)
const { rows, persyaratan, events, pesaingKey } = prepareRecordsForUpload(rawRecords, eventNames)
const now = new Date().toISOString()
const syncedAt = rawDataset?.syncedAt || now
const batchId = `seed-${Date.now().toString(36)}`

// Hitung cache meta & facets
const instMap = new Map()
const provMap = new Map()
const jabMap = new Map()
const jenisMap = new Map()
const jenjMap = new Map()
const pendMap = new Map()
let totalKebutuhan = 0

const inc = (map, val, keb) => {
  if (!val) return
  let cur = map.get(val)
  if (!cur) map.set(val, (cur = { value: val, label: val, count: 0, kebutuhan: 0 }))
  cur.count++
  cur.kebutuhan += keb
}

for (const r of rows) {
  totalKebutuhan += r.jumlah
  inc(instMap, r.instansi, r.jumlah)
  inc(provMap, r.provinsi, r.jumlah)
  inc(jabMap, r.nama_jabatan, r.jumlah)
  inc(jenisMap, r.jenis_formasi, r.jumlah)
  for (const j of r.jenjang_tokens.split('|').filter(Boolean)) inc(jenjMap, j, r.jumlah)
  for (const p of r.pendidikan_tokens.split('|').filter(Boolean)) inc(pendMap, p, r.jumlah)
}

const sortOpts = (map) =>
  [...map.values()].sort(
    (a, b) => (a.value === UNKNOWN_PROVINSI) - (b.value === UNKNOWN_PROVINSI) || collator.compare(a.label, b.label)
  )

const instansiList = sortOpts(instMap)
const metaObj = {
  syncedAt,
  totalFormasi: rows.length,
  totalKebutuhan,
  totalInstansi: instansiList.length,
  hasPesaingFormasi: rows.some((r) => r.pesaing_count !== null),
  pesaingKey,
  events,
  kebutuhanPerInstansi: Object.fromEntries(instansiList.map((x) => [x.value, x.kebutuhan])),
  rebuiltAt: now,
}

const facetsObj = {
  instansi: instansiList,
  provinsi: sortOpts(provMap),
  jabatan: sortOpts(jabMap),
  jenis: sortOpts(jenisMap),
  jenjang: sortOpts(jenjMap),
  pendidikan: sortOpts(pendMap),
}

// Baca pelamar-instansi.json bila ada
let pelamarDoc = null
if (fs.existsSync(pelamarFile)) {
  pelamarDoc = JSON.parse(fs.readFileSync(pelamarFile, 'utf8'))
  console.log(`Membaca ${pelamarFile}: ${(pelamarDoc?.rules || []).length} rekap pelamar.`)
}

fs.rmSync(TMP_DIR, { recursive: true, force: true })
fs.mkdirSync(TMP_DIR, { recursive: true })

const files = []
let seq = 0
const writeChunk = (label, sql) => {
  seq++
  const name = `${String(seq).padStart(3, '0')}_${label}.sql`
  const full = path.join(TMP_DIR, name)
  fs.writeFileSync(full, sql, 'utf8')
  files.push(name)
}

// 1. Bersihkan & isi sscasn_persyaratan
if (!onlyMeta) {
  const lines = ['DELETE FROM sscasn_formasi;', 'DELETE FROM sscasn_persyaratan;']
  for (const p of persyaratan) {
    lines.push(
      `INSERT OR REPLACE INTO sscasn_persyaratan (id, nama, mandatory, jenis_formasi_nama, wajib_label) VALUES (${sqlStr(p.id)}, ${sqlStr(p.nama)}, ${p.mandatory ? 1 : 0}, ${sqlStr(p.jenis_formasi_nama)}, ${sqlStr(p.wajib_label)});`
    )
  }
  writeChunk('persyaratan', lines.join('\n'))
}

// 2. Isi sscasn_formasi per chunk (~3000 baris per file, ~3-4 MB per upload D1)
const ROWS_PER_FILE = 3000
if (!onlyMeta) for (let i = 0; i < rows.length; i += ROWS_PER_FILE) {
  const slice = rows.slice(i, i + ROWS_PER_FILE)
  const lines = []
  for (const r of slice) {
    lines.push(
      `INSERT OR REPLACE INTO sscasn_formasi (uid, event_id, nama_event, instansi, jenis_pengadaan, jenis_formasi, jabatan_kode, nama_jabatan, rumpun, group_pendidikan, nama_pendidikan, jenjang_tokens, pendidikan_tokens, lokasi_formasi, provinsi, kabkota, jumlah, usia_min, usia_max, gaji_min, gaji_max, is_butuh_str, is_disabilitas, jurusan_count, pesaing_count, jobdesc, persyaratan_ids_json, search_text, import_batch_id, updated_at) VALUES (${[
        sqlStr(r.uid),
        sqlStr(r.event_id),
        sqlStr(r.nama_event),
        sqlStr(r.instansi),
        sqlStr(r.jenis_pengadaan),
        sqlStr(r.jenis_formasi),
        sqlStr(r.jabatan_kode),
        sqlStr(r.nama_jabatan),
        sqlStr(r.rumpun),
        sqlStr(r.group_pendidikan),
        sqlStr(r.nama_pendidikan),
        sqlStr(r.jenjang_tokens),
        sqlStr(r.pendidikan_tokens),
        sqlStr(r.lokasi_formasi),
        sqlStr(r.provinsi),
        sqlStr(r.kabkota),
        sqlNum(r.jumlah),
        sqlNum(r.usia_min),
        sqlNum(r.usia_max),
        sqlNum(r.gaji_min),
        sqlNum(r.gaji_max),
        r.is_butuh_str ? 1 : 0,
        r.is_disabilitas ? 1 : 0,
        sqlNum(r.jurusan_count),
        sqlNum(r.pesaing_count),
        sqlStr(r.jobdesc),
        sqlStr(r.persyaratan_ids_json),
        sqlStr(r.search_text),
        sqlStr(batchId),
        sqlStr(now),
      ].join(',')});`
    )
  }
  writeChunk('formasi', lines.join('\n'))
}

// 3. Isi site_settings (meta & facets terpecah < 40KB/row agar aman dari SQLITE_TOOBIG) + sscasn_pelamar
{
  const pendPairs = facetsObj.pendidikan.map((p) => [p.value, Number(p.count || 0)])
  const PEND_CHUNK = 400
  const pendChunks = []
  for (let i = 0; i < pendPairs.length; i += PEND_CHUNK) {
    pendChunks.push(pendPairs.slice(i, i + PEND_CHUNK))
  }
  const facetsBase = {
    instansi: facetsObj.instansi,
    provinsi: facetsObj.provinsi,
    jabatan: facetsObj.jabatan,
    jenis: facetsObj.jenis,
    jenjang: facetsObj.jenjang,
    pendChunkCount: pendChunks.length,
  }
  const lines = [
    `DELETE FROM site_settings WHERE key LIKE 'sscasn_facets_pend_%';`,
    `INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('sscasn_meta', ${sqlStr(JSON.stringify(metaObj))}, ${sqlStr(now)});`,
    `INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('sscasn_facets_base', ${sqlStr(JSON.stringify(facetsBase))}, ${sqlStr(now)});`,
  ]
  for (let i = 0; i < pendChunks.length; i++) {
    lines.push(
      `INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('sscasn_facets_pend_${i}', ${sqlStr(JSON.stringify(pendChunks[i]))}, ${sqlStr(now)});`
    )
  }
  if (pelamarDoc) {
    if (pelamarDoc.settings) {
      lines.push(
        `INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('sscasn_pelamar_settings', ${sqlStr(JSON.stringify(pelamarDoc.settings))}, ${sqlStr(now)});`
      )
    }
    for (const e of pelamarDoc.rules || []) {
      if (!e?.instansi || !e?.pelamar || !e?.tanggal) continue
      lines.push(
        `INSERT INTO sscasn_pelamar (id, instansi, pelamar, submit, tanggal, jam, sumber, updated_at) VALUES (${sqlStr(e.id)}, ${sqlStr(e.instansi)}, ${sqlNum(e.pelamar)}, ${sqlNum(e.submit)}, ${sqlStr(e.tanggal)}, ${sqlStr(e.jam || '')}, ${sqlStr(e.sumber || '')}, ${sqlStr(e.updatedAt || now)}) ON CONFLICT(instansi, tanggal, jam) DO UPDATE SET pelamar = excluded.pelamar, submit = excluded.submit, sumber = excluded.sumber, updated_at = excluded.updated_at;`
      )
    }
  }
  writeChunk('meta_pelamar', lines.join('\n'))
}

const wranglerCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx'
console.log(`Mengeksekusi ${files.length} chunk SQL ke D1 (${targetFlag})...`)

try {
  for (let i = 0; i < files.length; i++) {
    if (i < startFrom) continue
    const file = files[i]
    const relPath = `scripts/.tmp-cek-formasi-sql/${file}`
    process.stdout.write(`[${i + 1}/${files.length}] ${file}... `)
    execFileSync(
      wranglerCmd,
      ['wrangler', 'd1', 'execute', DB_NAME, targetFlag, '--yes', `--file=${relPath}`],
      { cwd: ROOT, stdio: 'pipe', shell: process.platform === 'win32' }
    )
    console.log('OK')
  }
  console.log(
    `✔ Selesai! ${rows.length} formasi, ${persyaratan.length} persyaratan unik, dan ${(pelamarDoc?.rules || []).length} rekap pelamar masuk ke D1 (${targetFlag}).`
  )
} finally {
  fs.rmSync(TMP_DIR, { recursive: true, force: true })
}
