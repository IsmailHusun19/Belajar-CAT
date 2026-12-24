/**
 * Self-check untuk fitur "pilih ujian yang dihitung di statistik".
 * Jalankan: node scripts/verify-stat-selection.mjs
 * Tidak butuh framework tes — cukup assert bawaan Node.
 */
import assert from 'node:assert/strict'

// Stub localStorage agar modul localSession.js bisa dipakai di Node.
const mem = new Map()
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
}

const { loadStatExclusions, saveStatExclusions } = await import('../src/lib/localSession.js')

// 1. Default: belum ada pilihan tersimpan -> tidak ada yang dikecualikan.
assert.deepEqual(loadStatExclusions('peserta contoh'), [], 'default harus kosong')
assert.deepEqual(loadStatExclusions(null), [], 'profileKey kosong harus kembali []')

// 2. Simpan lalu muat kembali (round-trip) per profil, tanpa duplikat.
saveStatExclusions('peserta contoh', ['att_a', 'att_b', 'att_a'])
assert.deepEqual(loadStatExclusions('peserta contoh'), ['att_a', 'att_b'], 'round-trip + dedup')

// 3. Pilihan tiap profil terpisah, tidak saling bocor.
saveStatExclusions('budi', ['att_z'])
assert.deepEqual(loadStatExclusions('peserta contoh'), ['att_a', 'att_b'], 'profil lain tak terpengaruh')
assert.deepEqual(loadStatExclusions('budi'), ['att_z'], 'profil kedua tersimpan sendiri')

// 4. Filter: ujian yang dikecualikan tidak ikut dihitung statistik.
const attempts = [
  { id: 'att_a', type: 'SKD', total: 400 },
  { id: 'att_b', type: 'SKD', total: 100 },
  { id: 'att_c', type: 'SKB', total: 300 },
]
const excluded = new Set(loadStatExclusions('peserta contoh')) // att_a, att_b
const included = attempts.filter((a) => !excluded.has(a.id))
assert.deepEqual(
  included.map((a) => a.id),
  ['att_c'],
  'hanya ujian yang tidak dikecualikan yang masuk'
)

// 5. Mengosongkan pilihan -> semua ikut lagi.
saveStatExclusions('peserta contoh', [])
assert.deepEqual(loadStatExclusions('peserta contoh'), [], 'bisa dikosongkan kembali')

console.log('OK: verify-stat-selection — semua assert lulus')
