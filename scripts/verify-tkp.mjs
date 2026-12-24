/**
 * Verifikasi kualitas & integritas bank soal TKP CPNS 2026 (KepmenPANRB No. 674/2026).
 * Memastikan:
 * - Tepat 270 soal terpecah merata pada 6 file modular (6,0x kuota pada setiap aspek resmi)
 * - 0 file campur lama (tkp-1/2/3.json) & 0 subkategori usang 2024 ("Teknologi Informasi dan Komunikasi")
 * - Permutasi skor tepat {1, 2, 3, 4, 5}, 0 duplikat ID/teks, & kemiripan lintas 36.315 pasangan < 0.50
 * - Bebas bias panjang opsi skor 5 vs skor 1..4 & pembahasan komparatif (>= 150 kar, aman saat acak A–E)
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SKD } from '../src/config/exam.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BANK_DIR = path.resolve(__dirname, '../src/data/bank')

const EXPECTED_FILES = {
  'tkp-pelayanan-publik.json': { sub: 'Pelayanan Publik', count: 48, prefix: 'tkp-pel-' },
  'tkp-jejaring-kerja.json': { sub: 'Jejaring Kerja', count: 48, prefix: 'tkp-jej-' },
  'tkp-sosial-budaya.json': { sub: 'Sosial Budaya', count: 42, prefix: 'tkp-sos-' },
  'tkp-adaptasi-tik.json': { sub: 'Adaptasi terhadap Perkembangan TIK', count: 42, prefix: 'tkp-tik-' },
  'tkp-profesionalisme.json': { sub: 'Profesionalisme', count: 48, prefix: 'tkp-pro-' },
  'tkp-anti-radikalisme.json': { sub: 'Anti Radikalisme', count: 42, prefix: 'tkp-rad-' },
}

const OBSOLETE_FILES = ['tkp-1.json', 'tkp-2.json', 'tkp-3.json']
const OBSOLETE_SUBS = new Set(['Teknologi Informasi dan Komunikasi'])

const errors = []
const warnings = []

for (const oldFile of OBSOLETE_FILES) {
  if (fs.existsSync(path.join(BANK_DIR, oldFile))) {
    errors.push(`File TKP lama masih ada: ${oldFile}`)
  }
}

const actualTkpFiles = fs
  .readdirSync(BANK_DIR)
  .filter((f) => f.startsWith('tkp-') && f.endsWith('.json'))
  .sort()

for (const f of actualTkpFiles) {
  if (!(f in EXPECTED_FILES)) {
    errors.push(`File TKP tidak terduga ditemukan: ${f}`)
  }
}

function toWordTrigrams(text) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1)
  const set = new Set()
  for (let i = 0; i <= words.length - 3; i++) {
    set.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`)
  }
  return set
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0
  let inter = 0
  const [small, big] = a.size <= b.size ? [a, b] : [b, a]
  for (const g of small) {
    if (big.has(g)) inter++
  }
  return inter / (a.size + b.size - inter)
}

const idSet = new Set()
const textSet = new Set()
const subCounts = {}
const keyPosDist = [0, 0, 0, 0, 0]
const allQuestions = []

let totalQuestions = 0
let sumRatio = 0
let ratioCount = 0
let highRatioCount = 0
let lowRatioCount = 0

for (const [file, spec] of Object.entries(EXPECTED_FILES)) {
  const fullPath = path.join(BANK_DIR, file)
  if (!fs.existsSync(fullPath)) {
    errors.push(`File TKP wajib tidak ditemukan: ${file}`)
    continue
  }
  let arr
  try {
    arr = JSON.parse(fs.readFileSync(fullPath, 'utf8'))
  } catch (e) {
    errors.push(`${file}: JSON invalid (${e.message})`)
    continue
  }
  if (!Array.isArray(arr)) {
    errors.push(`${file}: root bukan array`)
    continue
  }
  if (arr.length !== spec.count) {
    errors.push(`${file}: jumlah soal ${arr.length}, seharusnya ${spec.count}`)
  }

  for (let i = 0; i < arr.length; i++) {
    const q = arr[i]
    const loc = `${file}#${i + 1} (${q?.id || 'no-id'})`
    totalQuestions++

    if (q.kategori !== 'TKP') errors.push(`${loc}: kategori harus TKP`)
    if (q.subkategori !== spec.sub) {
      errors.push(`${loc}: subkategori '${q.subkategori}', seharusnya '${spec.sub}'`)
    }
    if (OBSOLETE_SUBS.has(q.subkategori)) {
      errors.push(`${loc}: subkategori usang 2024 ditemukan`)
    }
    if (!q.id || !String(q.id).startsWith(spec.prefix)) {
      errors.push(`${loc}: ID harus berawalan '${spec.prefix}'`)
    }
    if (!q.id || idSet.has(q.id)) errors.push(`${loc}: ID kosong atau duplikat`)
    idSet.add(q.id)

    if (typeof q.soal !== 'string' || q.soal.trim().length < 50) {
      errors.push(`${loc}: teks soal terlalu pendek/kosong`)
    }
    if (typeof q.pembahasan !== 'string' || q.pembahasan.trim().length < 150) {
      errors.push(`${loc}: pembahasan terlalu pendek (< 150 karakter)`)
    } else if (/\b(opsi|pilihan|pengecoh|jawaban)\s+(pertama|kedua|ketiga|keempat|kelima|[A-E]\b)/i.test(q.pembahasan)) {
      errors.push(`${loc}: pembahasan merujuk urutan/huruf opsi (tidak aman saat acak A–E)`)
    }

    const norm = String(q.soal || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')
    if (textSet.has(norm)) errors.push(`${loc}: teks soal duplikat persis`)
    textSet.add(norm)

    if (!Array.isArray(q.opsi) || q.opsi.length !== 5) {
      errors.push(`${loc}: wajib tepat 5 opsi`)
    } else {
      const scores = q.opsi.map((o) => o?.skor)
      if ([...scores].sort((a, b) => a - b).join(',') !== '1,2,3,4,5') {
        errors.push(`${loc}: skor harus permutasi 1,2,3,4,5 (ditemukan: ${scores.join(',')})`)
      }
      const optSigSet = new Set()
      let key5Len = 0
      const otherLens = []
      q.opsi.forEach((o, oi) => {
        const teks = String(o?.teks || '').trim()
        const sig = teks.toLowerCase().replace(/\s+/g, ' ')
        if (!sig) errors.push(`${loc}: opsi #${oi + 1} teks kosong`)
        if (optSigSet.has(sig)) errors.push(`${loc}: opsi #${oi + 1} teks duplikat dalam 1 soal`)
        optSigSet.add(sig)

        if (o?.skor === 5) {
          key5Len = teks.length
          keyPosDist[oi]++
        } else {
          otherLens.push(teks.length)
        }
      })

      if (otherLens.length === 4 && key5Len > 0) {
        const avgOther = otherLens.reduce((a, b) => a + b, 0) / 4
        const ratio = key5Len / avgOther
        sumRatio += ratio
        ratioCount++
        if (ratio > 1.35) {
          highRatioCount++
          warnings.push(`${loc}: opsi skor 5 jauh lebih panjang (rasio ${ratio.toFixed(2)}x)`)
        } else if (ratio < 0.70) {
          lowRatioCount++
          warnings.push(`${loc}: opsi skor 5 jauh lebih pendek (rasio ${ratio.toFixed(2)}x)`)
        }
      }
    }

    subCounts[q.subkategori] = (subCounts[q.subkategori] || 0) + 1
    allQuestions.push({ id: q.id, file, trigrams: toWordTrigrams(q.soal) })
  }
}

// Cek kemiripan lintas seluruh 270 soal (36.315 pasangan)
let maxSim = 0
let maxPair = ''
for (let i = 0; i < allQuestions.length; i++) {
  for (let j = i + 1; j < allQuestions.length; j++) {
    const sim = jaccard(allQuestions[i].trigrams, allQuestions[j].trigrams)
    if (sim > maxSim) {
      maxSim = sim
      maxPair = `${allQuestions[i].id} <-> ${allQuestions[j].id}`
    }
    if (sim >= 0.50) {
      errors.push(`Soal terlalu mirip (${(sim * 100).toFixed(1)}%): ${allQuestions[i].id} <-> ${allQuestions[j].id}`)
    }
  }
}

const avgLenRatio = ratioCount > 0 ? sumRatio / ratioCount : 1
if (avgLenRatio > 1.18) {
  errors.push(`Bias panjang skor 5 terlalu tinggi (rata-rata ${avgLenRatio.toFixed(2)}x, maks 1.18x)`)
}

// Cek sinkronisasi kuota di src/config/exam.js
const tkpCfg = SKD.bagian.find((b) => b.kategori === 'TKP')
const kuotaTotal = Object.values(tkpCfg.kuota).reduce((a, b) => a + b, 0)
if (kuotaTotal !== 45) errors.push(`exam.js TKP kuota total = ${kuotaTotal}, harus 45`)
for (const [sub, need] of Object.entries(tkpCfg.kuota)) {
  if (OBSOLETE_SUBS.has(sub)) errors.push(`exam.js masih memakai subkategori usang '${sub}'`)
  const have = subCounts[sub] || 0
  if (have < need * 6) {
    errors.push(`Stok ${sub} (${have}) kurang dari 6× kuota (${need * 6})`)
  }
}

console.log('\n=== VERIFIKASI BANK SOAL TKP CPNS 2026 (KepmenPANRB 674/2026) ===')
console.table(
  Object.entries(tkpCfg.kuota).map(([sub, kuota]) => ({
    Aspek: sub,
    KuotaUjian: kuota,
    StokBank: subCounts[sub] || 0,
    Rasio: `${((subCounts[sub] || 0) / kuota).toFixed(1)}x`,
  }))
)
console.log(`Total soal TKP           : ${totalQuestions} (Target: 270)`)
console.log(`Sebaran posisi skor 5    : ${keyPosDist.map((n, i) => `${'ABCDE'[i]}=${n}`).join(', ')}`)
console.log(`Rata-rata rasio panjang  : ${avgLenRatio.toFixed(2)}x (ideal ~1.00x; outlier >1.35x: ${highRatioCount}, <0.70x: ${lowRatioCount})`)
console.log(`Kemiripan soal tertinggi : ${(maxSim * 100).toFixed(1)}% (${maxPair || '-'})`)

if (warnings.length) {
  console.log(`\n⚠ Peringatan (${warnings.length}):`)
  warnings.slice(0, 20).forEach((w) => console.log('  -', w))
}

if (errors.length) {
  console.error(`\n✖ Ditemukan ${errors.length} error:`)
  errors.slice(0, 40).forEach((e) => console.error('  -', e))
  process.exit(1)
}
console.log('\n✔ SEMUA 270 SOAL TKP 2026 LOLOS VERIFIKASI KETAT!')
