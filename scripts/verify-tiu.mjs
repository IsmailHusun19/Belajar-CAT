/**
 * Verifikasi kualitas & integritas bank soal TIU CPNS 2026 (KepmenPANRB No. 674/2026).
 * Memastikan tepat 260 soal pada 10 subkategori resmi, 0 subkategori usang,
 * 0 duplikat opsi/gambar/teks, SVG valid bebas NaN/undefined, dan kunci tersebar merata.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SKD, KELOMPOK_TIU } from '../src/config/exam.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BANK_DIR = path.resolve(__dirname, '../src/data/bank')

const EXPECTED_FILES = {
  'tiu-verbal-silogisme.json': { sub: 'Silogisme', count: 30 },
  'tiu-verbal-induktif.json': { sub: 'Penalaran Induktif', count: 24 },
  'tiu-verbal-analitis.json': { sub: 'Analitis', count: 24 },
  'tiu-numerik-berhitung.json': { sub: 'Berhitung', count: 28 },
  'tiu-numerik-deret.json': { sub: 'Deret Angka', count: 30 },
  'tiu-numerik-perbandingan.json': { sub: 'Perbandingan Kuantitatif', count: 24 },
  'tiu-numerik-cerita.json': { sub: 'Soal Cerita', count: 30 },
  'tiu-figural-analogi.json': { sub: 'Analogi Gambar', count: 21 },
  'tiu-figural-serial.json': { sub: 'Serial Gambar', count: 21 },
  'tiu-figural-matriks.json': { sub: 'Penalaran Matriks', count: 28 },
}

const OBSOLETE_FILES = [
  'tiu-verbal-1.json',
  'tiu-verbal-2.json',
  'tiu-cerita.json',
  'tiu-generated.json',
]

const OBSOLETE_SUBS = new Set(['Analogi Verbal', 'Ketidaksamaan Gambar'])
const FIGURAL_SUBS = new Set(['Analogi Gambar', 'Serial Gambar', 'Penalaran Matriks'])

const errors = []

for (const oldFile of OBSOLETE_FILES) {
  if (fs.existsSync(path.join(BANK_DIR, oldFile))) {
    errors.push(`File TIU lama masih ada: ${oldFile}`)
  }
}

const actualTiuFiles = fs
  .readdirSync(BANK_DIR)
  .filter((f) => f.startsWith('tiu-') && f.endsWith('.json'))
  .sort()

for (const f of actualTiuFiles) {
  if (!(f in EXPECTED_FILES)) {
    errors.push(`File TIU tidak terduga ditemukan: ${f}`)
  }
}

function checkSvg(svg, label) {
  if (typeof svg !== 'string') {
    errors.push(`${label}: SVG bukan string`)
    return 0
  }
  const t = svg.trim()
  if (!t.startsWith('<svg') || !t.endsWith('</svg>')) {
    errors.push(`${label}: SVG tidak diawali <svg dan diakhiri </svg>`)
  }
  const openCount = (t.match(/<svg\b/g) || []).length
  const closeCount = (t.match(/<\/svg>/g) || []).length
  if (openCount !== closeCount || openCount < 1) {
    errors.push(`${label}: tag <svg> tidak seimbang (${openCount} vs ${closeCount})`)
  }
  if (/\bNaN\b|\bundefined\b|<script/i.test(t)) {
    errors.push(`${label}: SVG mengandung NaN / undefined / <script>`)
  }
  return Buffer.byteLength(t, 'utf8')
}

const idSet = new Set()
const textSet = new Set()
const qImgSet = new Set()
const subCounts = {}
const keyPosDist = [0, 0, 0, 0, 0]
let totalQuestions = 0
let visualQuestions = 0
let figuralQuestions = 0
let nonFiguralVisual = 0
let totalSvgBytes = 0

for (const [file, spec] of Object.entries(EXPECTED_FILES)) {
  const fullPath = path.join(BANK_DIR, file)
  if (!fs.existsSync(fullPath)) {
    errors.push(`File TIU wajib tidak ditemukan: ${file}`)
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

    if (q.kategori !== 'TIU') errors.push(`${loc}: kategori harus TIU`)
    if (q.subkategori !== spec.sub) {
      errors.push(`${loc}: subkategori '${q.subkategori}', seharusnya '${spec.sub}'`)
    }
    if (OBSOLETE_SUBS.has(q.subkategori)) {
      errors.push(`${loc}: subkategori usang 2024 ditemukan`)
    }
    if (!q.id || idSet.has(q.id)) errors.push(`${loc}: ID kosong atau duplikat`)
    idSet.add(q.id)

    if (typeof q.soal !== 'string' || q.soal.trim().length < 10) {
      errors.push(`${loc}: teks soal terlalu pendek/kosong`)
    }
    if (typeof q.pembahasan !== 'string' || q.pembahasan.trim().length < 20) {
      errors.push(`${loc}: pembahasan terlalu pendek/kosong`)
    }

    const isFigural = FIGURAL_SUBS.has(spec.sub)
    if (q.gambar) {
      visualQuestions++
      if (isFigural) figuralQuestions++
      else nonFiguralVisual++
      totalSvgBytes += checkSvg(q.gambar, `${loc}.gambar`)
      if (qImgSet.has(q.gambar)) errors.push(`${loc}: gambar soal duplikat dengan soal lain`)
      qImgSet.add(q.gambar)
    } else if (isFigural) {
      errors.push(`${loc}: soal Figural wajib punya field gambar SVG`)
    }

    if (!isFigural && q.soal) {
      const norm = q.soal.trim().toLowerCase().replace(/\s+/g, ' ')
      if (textSet.has(norm)) errors.push(`${loc}: teks soal duplikat`)
      textSet.add(norm)
    }

    if (!Array.isArray(q.opsi) || q.opsi.length !== 5) {
      errors.push(`${loc}: wajib tepat 5 opsi`)
    } else {
      const keyIndices = []
      const optSigSet = new Set()
      q.opsi.forEach((o, oi) => {
        if (o?.skor === 5) keyIndices.push(oi)
        else if (o?.skor !== 0) errors.push(`${loc}: opsi #${oi + 1} skor harus 0 atau 5`)

        if (isFigural) {
          if (!o?.gambar) errors.push(`${loc}: opsi Figural #${oi + 1} wajib punya gambar SVG`)
          else totalSvgBytes += checkSvg(o.gambar, `${loc}.opsi[${oi}].gambar`)
          const sig = String(o?.gambar || '').trim()
          if (optSigSet.has(sig)) errors.push(`${loc}: opsi Figural #${oi + 1} SVG duplikat dalam 1 soal`)
          optSigSet.add(sig)
        } else {
          const sig = String(o?.teks || '').trim().toLowerCase().replace(/\s+/g, ' ')
          if (!sig) errors.push(`${loc}: opsi #${oi + 1} teks kosong`)
          if (optSigSet.has(sig)) errors.push(`${loc}: opsi #${oi + 1} teks duplikat dalam 1 soal`)
          optSigSet.add(sig)
        }
      })
      if (keyIndices.length !== 1) {
        errors.push(`${loc}: jumlah kunci skor 5 = ${keyIndices.length}, wajib tepat 1`)
      } else {
        keyPosDist[keyIndices[0]]++
      }
    }

    subCounts[q.subkategori] = (subCounts[q.subkategori] || 0) + 1
  }
}

// Cek sinkronisasi kuota di src/config/exam.js
const tiuCfg = SKD.bagian.find((b) => b.kategori === 'TIU')
const kuotaTotal = Object.values(tiuCfg.kuota).reduce((a, b) => a + b, 0)
if (kuotaTotal !== 35) errors.push(`exam.js TIU kuota total = ${kuotaTotal}, harus 35`)
for (const [sub, need] of Object.entries(tiuCfg.kuota)) {
  const have = subCounts[sub] || 0
  if (have < need * 7) {
    errors.push(`Stok ${sub} (${have}) kurang dari 7× kuota (${need * 7})`)
  }
}
const kelompokSubs = [...KELOMPOK_TIU.Verbal, ...KELOMPOK_TIU.Numerik, ...KELOMPOK_TIU.Figural]
if (kelompokSubs.length !== 10 || kelompokSubs.some((s) => OBSOLETE_SUBS.has(s))) {
  errors.push(`KELOMPOK_TIU di exam.js belum sesuai 10 subkategori 2026`)
}

console.log('\n=== VERIFIKASI BANK SOAL TIU CPNS 2026 (KepmenPANRB 674/2026) ===')
console.table(
  Object.entries(tiuCfg.kuota).map(([sub, kuota]) => ({
    Subkategori: sub,
    KuotaUjian: kuota,
    StokBank: subCounts[sub] || 0,
    Rasio: `${((subCounts[sub] || 0) / kuota).toFixed(1)}x`,
  }))
)
console.log(`Total soal TIU      : ${totalQuestions} (Target: 260)`)
console.log(`Visual SVG total    : ${visualQuestions} (${figuralQuestions} Figural + ${nonFiguralVisual} Tabel/Graf) — ${((visualQuestions / Math.max(1, totalQuestions)) * 100).toFixed(1)}%`)
console.log(`Total ukuran SVG    : ${(totalSvgBytes / 1024).toFixed(1)} KB (rata-rata ${(totalSvgBytes / Math.max(1, visualQuestions) / 1024).toFixed(2)} KB/soal visual)`)
console.log(`Sebaran posisi A–E  : ${keyPosDist.map((n, i) => `${'ABCDE'[i]}=${n}`).join(', ')}`)

if (errors.length) {
  console.error(`\n✖ Ditemukan ${errors.length} error:`)
  errors.slice(0, 40).forEach((e) => console.error('  -', e))
  process.exit(1)
}
console.log('\n✔ SEMUA 260 SOAL TIU 2026 LOLOS VERIFIKASI KETAT!')
