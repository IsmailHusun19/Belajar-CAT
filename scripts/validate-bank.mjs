/**
 * Validator bank soal JSON:
 * - Memeriksa validitas JSON & kelengkapan field
 * - Memeriksa aturan skor (TWK/TIU/SKB: tepat satu 5 & empat 0; TKP: permutasi 1..5)
 * - Memeriksa keunikan ID dan mendeteksi duplikat teks soal
 * - Memeriksa kecukupan jumlah soal dibanding kuota di src/config/exam.js
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SKD, SKB } from '../src/config/exam.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BANK_DIR = path.resolve(__dirname, '../src/data/bank')

const files = fs
  .readdirSync(BANK_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()

const errors = []
const warnings = []
const idSet = new Set()
const textSet = new Set()
const counts = {} // kategori -> subkategori -> count
let total = 0

for (const file of files) {
  const full = path.join(BANK_DIR, file)
  let arr
  try {
    arr = JSON.parse(fs.readFileSync(full, 'utf8'))
  } catch (e) {
    errors.push(`[${file}] JSON invalid: ${e.message}`)
    continue
  }
  if (!Array.isArray(arr)) {
    errors.push(`[${file}] Root JSON harus berupa array`)
    continue
  }

  arr.forEach((q, idx) => {
    total++
    const loc = `${file}#${idx + 1} (${q?.id || 'no-id'})`
    if (!q || typeof q !== 'object') {
      errors.push(`${loc}: bukan objek`)
      return
    }
    for (const field of ['id', 'kategori', 'subkategori', 'soal', 'pembahasan']) {
      if (typeof q[field] !== 'string' || !q[field].trim()) {
        errors.push(`${loc}: field '${field}' wajib string tidak kosong`)
      }
    }
    if (q.id) {
      if (idSet.has(q.id)) errors.push(`${loc}: ID duplikat '${q.id}'`)
      idSet.add(q.id)
    }
    if (!Array.isArray(q.opsi) || q.opsi.length !== 5) {
      errors.push(`${loc}: harus memiliki tepat 5 opsi`)
    } else {
      const scores = q.opsi.map((o) => o?.skor)
      if (q.kategori === 'TKP') {
        if ([...scores].sort((a, b) => a - b).join(',') !== '1,2,3,4,5') {
          errors.push(`${loc}: TKP harus memiliki skor 1,2,3,4,5 (ditemukan: ${scores.join(',')})`)
        }
      } else {
        const five = scores.filter((s) => s === 5).length
        const zero = scores.filter((s) => s === 0).length
        if (five !== 1 || zero !== 4) {
          errors.push(`${loc}: ${q.kategori} harus tepat satu skor 5 dan empat skor 0 (ditemukan: ${scores.join(',')})`)
        }
      }
      q.opsi.forEach((o, oi) => {
        const hasText = typeof o?.teks === 'string' && o.teks.trim().length > 0
        const hasImg = typeof o?.gambar === 'string' && o.gambar.trim().length > 0
        if (!hasText && !hasImg) {
          errors.push(`${loc}: opsi #${oi + 1} kosong (tidak ada teks maupun gambar)`)
        }
      })
    }

    // Cek duplikat teks (kecuali soal figural bergambar yang teks promptnya serupa)
    if (!q.gambar && !q.opsi?.some((o) => o?.gambar) && q.soal) {
      const norm = q.soal.trim().toLowerCase().replace(/\s+/g, ' ')
      if (textSet.has(norm)) {
        warnings.push(`${loc}: teks soal mirip/duplikat`)
      }
      textSet.add(norm)
    }

    counts[q.kategori] ||= {}
    counts[q.kategori][q.subkategori] = (counts[q.kategori][q.subkategori] || 0) + 1
  })
}

console.log(`\nMemeriksa ${files.length} file JSON (${total} soal total)\n`)

const summary = []
for (const exam of [SKD, SKB]) {
  for (const bag of exam.bagian) {
    for (const [sub, need] of Object.entries(bag.kuota)) {
      const have = counts[bag.kategori]?.[sub] || 0
      const ok = have >= need
      if (!ok) errors.push(`Kuota kurang: ${bag.kategori} / ${sub} butuh ${need}, tersedia ${have}`)
      summary.push({
        Kategori: bag.kategori,
        Subkategori: sub,
        Tersedia: have,
        Kuota: need,
        Status: ok ? (have >= need * 2 ? 'OK (2x+)' : 'OK') : 'KURANG',
      })
    }
  }
}

console.table(summary)

if (warnings.length) {
  console.log(`\nPeringatan (${warnings.length}):`)
  warnings.slice(0, 15).forEach((w) => console.log('  ⚠', w))
}

if (errors.length) {
  console.error(`\nDitemukan ${errors.length} error:`)
  errors.slice(0, 30).forEach((e) => console.error('  ✖', e))
  process.exit(1)
} else {
  console.log(`\n✔ Semua ${total} soal valid dan memenuhi seluruh kuota SKD & SKB!`)
}
