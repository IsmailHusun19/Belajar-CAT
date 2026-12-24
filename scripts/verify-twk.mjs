/**
 * Verifikasi kualitas & integritas bank soal TWK CPNS 2026 (KepmenPANRB No. 674/2026).
 * Memastikan:
 * - Tepat 210 soal terpecah merata pada 5 file modular (42 soal/submateri resmi = 7x kuota)
 * - 0 file campur lama (twk-1/2/3.json) & 0 subkategori usang 2024 ("Pilar Negara")
 * - 0 ID duplikat, 0 teks soal duplikat, dan 0 pasangan soal mirip (Jaccard trigram < 0.55)
 * - 5 opsi unik valid (1 skor 5 + 4 skor 0), bebas bias panjang opsi, & minim pengecoh kartun
 * - Pembahasan substantif (>= 100 karakter) & sinkron dengan kuota di src/config/exam.js
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SKD } from '../src/config/exam.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BANK_DIR = path.resolve(__dirname, '../src/data/bank')

const EXPECTED_FILES = {
  'twk-nasionalisme.json': { sub: 'Nasionalisme', count: 42, prefix: 'twk-nas-' },
  'twk-integritas.json': { sub: 'Integritas', count: 42, prefix: 'twk-int-' },
  'twk-bela-negara.json': { sub: 'Bela Negara', count: 42, prefix: 'twk-bel-' },
  'twk-empat-konsensus.json': { sub: 'Empat Konsensus Kebangsaan', count: 42, prefix: 'twk-ek-' },
  'twk-bahasa-indonesia.json': { sub: 'Bahasa Indonesia', count: 42, prefix: 'twk-bhs-' },
}

const OBSOLETE_FILES = ['twk-1.json', 'twk-2.json', 'twk-3.json']
const OBSOLETE_SUBS = new Set(['Pilar Negara', 'Bahasa Negara'])

const CARTOON_RE =
  /\b(menolak seluruh|menghapus seluruh|memblokir seluruh|melarang seluruh|menghentikan seluruh|memutus seluruh|menjarah)\b/i

const errors = []
const warnings = []

for (const oldFile of OBSOLETE_FILES) {
  if (fs.existsSync(path.join(BANK_DIR, oldFile))) {
    errors.push(`File TWK lama masih ada: ${oldFile}`)
  }
}

const actualTwkFiles = fs
  .readdirSync(BANK_DIR)
  .filter((f) => f.startsWith('twk-') && f.endsWith('.json'))
  .sort()

for (const f of actualTwkFiles) {
  if (!(f in EXPECTED_FILES)) {
    errors.push(`File TWK tidak terduga ditemukan: ${f}`)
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
let cartoonDistractorCount = 0

for (const [file, spec] of Object.entries(EXPECTED_FILES)) {
  const fullPath = path.join(BANK_DIR, file)
  if (!fs.existsSync(fullPath)) {
    errors.push(`File TWK wajib tidak ditemukan: ${file}`)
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

    if (q.kategori !== 'TWK') errors.push(`${loc}: kategori harus TWK`)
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

    if (typeof q.soal !== 'string' || q.soal.trim().length < 40) {
      errors.push(`${loc}: teks soal terlalu pendek/kosong`)
    }
    if (typeof q.pembahasan !== 'string' || q.pembahasan.trim().length < 100) {
      errors.push(`${loc}: pembahasan terlalu pendek (< 100 karakter)`)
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
      const keyIndices = []
      const optSigSet = new Set()
      let keyLen = 0
      const distLens = []
      q.opsi.forEach((o, oi) => {
        if (o?.skor === 5) keyIndices.push(oi)
        else if (o?.skor !== 0) errors.push(`${loc}: opsi #${oi + 1} skor harus 0 atau 5`)

        const teks = String(o?.teks || '').trim()
        const sig =
          spec.sub === 'Bahasa Indonesia'
            ? teks.replace(/\s+/g, ' ')
            : teks.toLowerCase().replace(/\s+/g, ' ')
        if (!sig) errors.push(`${loc}: opsi #${oi + 1} teks kosong`)
        if (optSigSet.has(sig)) errors.push(`${loc}: opsi #${oi + 1} teks duplikat dalam 1 soal`)
        optSigSet.add(sig)

        if (o?.skor === 5) {
          keyLen = teks.length
        } else {
          distLens.push(teks.length)
          if (CARTOON_RE.test(teks)) cartoonDistractorCount++
        }
      })

      if (keyIndices.length !== 1) {
        errors.push(`${loc}: jumlah kunci skor 5 = ${keyIndices.length}, wajib tepat 1`)
      } else {
        keyPosDist[keyIndices[0]]++
      }

      if (distLens.length === 4 && keyLen > 0) {
        const avgDist = distLens.reduce((a, b) => a + b, 0) / 4
        if (avgDist >= 25) {
          const ratio = keyLen / avgDist
          sumRatio += ratio
          ratioCount++
          if (ratio > 1.45) {
            highRatioCount++
            warnings.push(`${loc}: opsi benar lebih panjang dari pengecoh (rasio ${ratio.toFixed(2)}x)`)
          } else if (ratio < 0.62) {
            lowRatioCount++
            warnings.push(`${loc}: opsi benar jauh lebih pendek dari pengecoh (rasio ${ratio.toFixed(2)}x)`)
          }
        }
      }
    }

    subCounts[q.subkategori] = (subCounts[q.subkategori] || 0) + 1
    allQuestions.push({ id: q.id, file, trigrams: toWordTrigrams(q.soal) })
  }
}

// Cek kemiripan lintas seluruh 210 soal (anti-duplikat / anti-template)
let maxSim = 0
let maxPair = ''
for (let i = 0; i < allQuestions.length; i++) {
  for (let j = i + 1; j < allQuestions.length; j++) {
    const sim = jaccard(allQuestions[i].trigrams, allQuestions[j].trigrams)
    if (sim > maxSim) {
      maxSim = sim
      maxPair = `${allQuestions[i].id} <-> ${allQuestions[j].id}`
    }
    if (sim >= 0.55) {
      errors.push(`Soal terlalu mirip (${(sim * 100).toFixed(1)}%): ${allQuestions[i].id} <-> ${allQuestions[j].id}`)
    }
  }
}

const avgLenRatio = ratioCount > 0 ? sumRatio / ratioCount : 1
if (avgLenRatio > 1.25) {
  errors.push(`Bias panjang jawaban terlalu tinggi (rata-rata ${avgLenRatio.toFixed(2)}x, maks 1.25x)`)
}
if (cartoonDistractorCount > 15) {
  errors.push(`Terlalu banyak frasa pengecoh ekstrem/kartun (${cartoonDistractorCount}, maks 15 dari 840 pengecoh)`)
}

// Cek sinkronisasi kuota di src/config/exam.js
const twkCfg = SKD.bagian.find((b) => b.kategori === 'TWK')
const kuotaTotal = Object.values(twkCfg.kuota).reduce((a, b) => a + b, 0)
if (kuotaTotal !== 30) errors.push(`exam.js TWK kuota total = ${kuotaTotal}, harus 30`)
for (const [sub, need] of Object.entries(twkCfg.kuota)) {
  if (OBSOLETE_SUBS.has(sub)) errors.push(`exam.js masih memakai subkategori usang '${sub}'`)
  const have = subCounts[sub] || 0
  if (have < need * 7) {
    errors.push(`Stok ${sub} (${have}) kurang dari 7× kuota (${need * 7})`)
  }
}

console.log('\n=== VERIFIKASI BANK SOAL TWK CPNS 2026 (KepmenPANRB 674/2026) ===')
console.table(
  Object.entries(twkCfg.kuota).map(([sub, kuota]) => ({
    Subkategori: sub,
    KuotaUjian: kuota,
    StokBank: subCounts[sub] || 0,
    Rasio: `${((subCounts[sub] || 0) / kuota).toFixed(1)}x`,
  }))
)
console.log(`Total soal TWK           : ${totalQuestions} (Target: 210)`)
console.log(`Sebaran posisi kunci A–E : ${keyPosDist.map((n, i) => `${'ABCDE'[i]}=${n}`).join(', ')}`)
console.log(`Rata-rata rasio panjang  : ${avgLenRatio.toFixed(2)}x (ideal ~1.00x; outlier >1.45x: ${highRatioCount}, <0.62x: ${lowRatioCount})`)
console.log(`Kemiripan soal tertinggi : ${(maxSim * 100).toFixed(1)}% (${maxPair || '-'})`)
console.log(`Frasa pengecoh ekstrem   : ${cartoonDistractorCount} / ${totalQuestions * 4} pengecoh`)

if (warnings.length) {
  console.log(`\n⚠ Peringatan (${warnings.length}):`)
  warnings.slice(0, 20).forEach((w) => console.log('  -', w))
}

if (errors.length) {
  console.error(`\n✖ Ditemukan ${errors.length} error:`)
  errors.slice(0, 40).forEach((e) => console.error('  -', e))
  process.exit(1)
}
console.log('\n✔ SEMUA 210 SOAL TWK 2026 LOLOS VERIFIKASI KETAT!')
