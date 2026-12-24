/**
 * Validator ketat untuk 1 file JSON bank soal SKB (rumpun maupun khusus formasi).
 * Penggunaan: node scripts/validate-skb-file.mjs <path-json> <expected-formasi-id> <expected-count>
 */
import fs from 'node:fs'

const [, , filePath, expectedFormasiId, expectedCountRaw] = process.argv
const expectedCount = Number(expectedCountRaw || 50)

if (!filePath || !expectedFormasiId) {
  console.error('Usage: node scripts/validate-skb-file.mjs <file> <formasiId> <count>')
  process.exit(1)
}

if (!fs.existsSync(filePath)) {
  console.error(`File tidak ditemukan: ${filePath}`)
  process.exit(1)
}

let arr
try {
  arr = JSON.parse(fs.readFileSync(filePath, 'utf8'))
} catch (err) {
  console.error(`JSON tidak valid: ${err.message}`)
  process.exit(1)
}

if (!Array.isArray(arr)) {
  console.error('Root JSON harus berupa Array.')
  process.exit(1)
}

const errors = []
if (arr.length !== expectedCount) {
  errors.push(`Jumlah soal ${arr.length}, harus tepat ${expectedCount}.`)
}

const seenIds = new Set()
const seenStems = new Set()

for (let i = 0; i < arr.length; i++) {
  const q = arr[i]
  const tag = `Soal #${i + 1} (${q?.id || 'no-id'})`
  if (!q || typeof q !== 'object') {
    errors.push(`${tag}: bukan objek.`)
    continue
  }
  if (!q.id || typeof q.id !== 'string' || q.id.length < 4) {
    errors.push(`${tag}: id tidak valid.`)
  } else if (seenIds.has(q.id)) {
    errors.push(`${tag}: id duplikat.`)
  } else {
    seenIds.add(q.id)
  }

  if (q.kategori !== 'SKB') {
    errors.push(`${tag}: kategori harus "SKB" (dapat: ${q.kategori}).`)
  }
  if (q.formasi !== expectedFormasiId) {
    errors.push(`${tag}: formasi harus "${expectedFormasiId}" (dapat: ${q.formasi}).`)
  }
  if (!q.subkategori || typeof q.subkategori !== 'string' || q.subkategori.trim().length < 3) {
    errors.push(`${tag}: subkategori kosong/terlalu pendek.`)
  }
  const stem = String(q.soal || '').trim()
  if (stem.length < 25) {
    errors.push(`${tag}: teks soal terlalu pendek (${stem.length} karakter).`)
  }
  const normStem = stem.toLowerCase().replace(/\s+/g, ' ').slice(0, 120)
  if (seenStems.has(normStem)) {
    errors.push(`${tag}: teks soal duplikat/terlalu mirip dengan soal sebelumnya.`)
  } else {
    seenStems.add(normStem)
  }

  if (!Array.isArray(q.opsi) || q.opsi.length !== 5) {
    errors.push(`${tag}: harus memiliki tepat 5 opsi (A-E).`)
  } else {
    let score5 = 0
    let score0 = 0
    const optTexts = new Set()
    for (let j = 0; j < 5; j++) {
      const o = q.opsi[j]
      const teks = String(o?.teks || '').trim()
      if (teks.length < 2) errors.push(`${tag} opsi ${j + 1}: teks kosong.`)
      const normOpt = teks.toLowerCase()
      if (optTexts.has(normOpt)) errors.push(`${tag} opsi ${j + 1}: teks opsi duplikat.`)
      optTexts.add(normOpt)
      if (o?.skor === 5) score5++
      else if (o?.skor === 0) score0++
      else errors.push(`${tag} opsi ${j + 1}: skor harus 5 atau 0 (dapat: ${o?.skor}).`)
    }
    if (score5 !== 1 || score0 !== 4) {
      errors.push(`${tag}: harus tepat 1 opsi skor=5 dan 4 opsi skor=0 (dapat: ${score5}x5, ${score0}x0).`)
    }
  }

  const pemb = String(q.pembahasan || '').trim()
  if (pemb.length < 30) {
    errors.push(`${tag}: pembahasan terlalu singkat (${pemb.length} karakter).`)
  }
}

if (errors.length > 0) {
  console.error(`GAGAL VALIDASI (${errors.length} error):`)
  for (const e of errors.slice(0, 20)) console.error(' -', e)
  process.exit(1)
}

console.log(`OK: ${filePath} valid (${arr.length} soal unik untuk ${expectedFormasiId}).`)
