/**
 * Menghasilkan file SQL seed terpecah (scripts/seed-chunks/*.sql) dari seluruh bank soal JSON:
 * - src/data/bank/*.json (TWK, TIU, TKP, SKB Pranata Komputer)
 * - src/data/bank/skb-rumpun/*.json (10 bank soal kompetensi umum rumpun)
 * - src/data/bank/skb-formasi/*.json (99 bank soal kompetensi khusus formasi)
 * serta 100 formasi populer CPNS dari src/data/formasi-catalog.js.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_SKB_FORMASI_ID } from '../src/config/exam.js'
import { FORMASI_CATALOG } from '../src/data/formasi-catalog.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BANK_DIR = path.resolve(__dirname, '../src/data/bank')
const RUMPUN_DIR = path.join(BANK_DIR, 'skb-rumpun')
const FORMASI_DIR = path.join(BANK_DIR, 'skb-formasi')
const CHUNKS_DIR = path.resolve(__dirname, 'seed-chunks')
const CHUNK_SIZE = 500

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL'
  const escaped = String(val)
    .replace(/'/g, "''")
    // Cegah false-positive parser transaksi Wrangler D1 jika teks soal/pembahasan membahas SQL BEGIN/COMMIT/ROLLBACK
    .replace(/\b(BEGIN|COMMIT|ROLLBACK|SAVEPOINT)\b/gi, (m) => `${m.slice(0, 3)}' || '${m.slice(3)}`)
  return `'${escaped}'`
}

function listJsonFiles(dir) {
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => path.join(dir, f))
}

fs.mkdirSync(CHUNKS_DIR, { recursive: true })
for (const old of fs.readdirSync(CHUNKS_DIR)) {
  if (old.endsWith('.sql')) fs.unlinkSync(path.join(CHUNKS_DIR, old))
}

const now = new Date().toISOString()

// Chunk 00: 100 Formasi + default donation setting
const metaLines = [
  `-- Chunk 00: ${FORMASI_CATALOG.length} Formasi SKB Populer CPNS & default settings`,
  `-- Generated at ${now}`,
  '',
]

const baseTs = Date.now()
for (let idx = 0; idx < FORMASI_CATALOG.length; idx++) {
  const f = FORMASI_CATALOG[idx]
  const rowTs = new Date(baseTs + idx * 1000).toISOString()
  metaLines.push(
    `INSERT OR REPLACE INTO formasi (id, nama, jenjang, rumpun, rumpun_id, deskripsi, status, durasi_menit, total_soal, max_skor, kuota_json, created_at) VALUES (${sqlStr(f.id)}, ${sqlStr(f.nama)}, ${sqlStr(f.jenjang)}, ${sqlStr(f.rumpun)}, ${sqlStr(f.rumpunId)}, ${sqlStr(f.deskripsi)}, ${sqlStr(f.status || 'active')}, ${Number(f.durasiMenit || 90)}, ${Number(f.totalSoal || 100)}, ${Number(f.maxSkor || 500)}, ${sqlStr(JSON.stringify(f.kuota || {}))}, ${sqlStr(rowTs)});`
  )
}

const defaultDonation = {
  enabled: false,
  title: 'Dukung Pengembangan Simulasi CAT CPNS',
  description:
    'Jika platform simulasi ini bermanfaat untuk persiapan CPNS Anda, Anda dapat memberikan dukungan sukarela agar server dan bank soal terus berkembang.',
  qrisImage: '',
  ctaLabel: '',
  ctaUrl: '',
  accounts: [],
}
metaLines.push(
  `INSERT OR IGNORE INTO site_settings (key, value_json, updated_at) VALUES ('donation', ${sqlStr(JSON.stringify(defaultDonation))}, ${sqlStr(now)});`,
  `DELETE FROM site_settings WHERE key = 'question_counts_cache';`
)

fs.writeFileSync(path.join(CHUNKS_DIR, '00_formasi.sql'), metaLines.join('\n') + '\n', 'utf8')

// Kumpulkan seluruh soal dari bank utama + rumpun + formasi
const allFiles = [
  ...listJsonFiles(BANK_DIR),
  ...listJsonFiles(RUMPUN_DIR),
  ...listJsonFiles(FORMASI_DIR),
]

const seenIds = new Set()
const qStatements = []
const stats = { TWK: 0, TIU: 0, TKP: 0, SKB: 0, skbRumpun: 0, skbFormasi: 0, duplicatesSkipped: 0 }

for (const fullPath of allFiles) {
  const arr = JSON.parse(fs.readFileSync(fullPath, 'utf8'))
  if (!Array.isArray(arr)) continue
  for (const q of arr) {
    if (!q?.id || seenIds.has(q.id)) {
      stats.duplicatesSkipped++
      continue
    }
    seenIds.add(q.id)
    const formasiId = q.kategori === 'SKB' ? q.formasi || DEFAULT_SKB_FORMASI_ID : null
    qStatements.push(
      `INSERT OR REPLACE INTO questions (id, kategori, formasi_id, subkategori, soal, gambar, opsi_json, pembahasan, created_at) VALUES (${sqlStr(q.id)}, ${sqlStr(q.kategori)}, ${sqlStr(formasiId)}, ${sqlStr(q.subkategori)}, ${sqlStr(q.soal)}, ${sqlStr(q.gambar || null)}, ${sqlStr(JSON.stringify(q.opsi))}, ${sqlStr(q.pembahasan)}, ${sqlStr(now)});`
    )
    if (q.kategori in stats) stats[q.kategori]++
    if (q.kategori === 'SKB') {
      if (String(formasiId || '').startsWith('rumpun-')) stats.skbRumpun++
      else stats.skbFormasi++
    }
  }
}

let chunkIdx = 1
for (let i = 0; i < qStatements.length; i += CHUNK_SIZE) {
  const slice = qStatements.slice(i, i + CHUNK_SIZE)
  const fileName = `${String(chunkIdx).padStart(2, '0')}_questions.sql`
  const header = `-- Chunk ${chunkIdx}: soal ${i + 1}..${i + slice.length}\n`
  fs.writeFileSync(path.join(CHUNKS_DIR, fileName), header + slice.join('\n') + '\n', 'utf8')
  chunkIdx++
}

console.log(
  `✔ Seed chunks dibuat: ${chunkIdx} file di scripts/seed-chunks/ (${qStatements.length} soal unik, ${FORMASI_CATALOG.length} formasi)`
)
console.log('  Rincian:', JSON.stringify(stats))
