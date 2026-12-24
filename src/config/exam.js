/**
 * Konfigurasi ujian — disamakan dengan ketentuan CAT BKN.
 * Mendukung SKD penuh, latihan sub-tes terpisah (TWK, TIU, TKP), serta SKB multi-formasi.
 */

export const TICKET_COSTS = {
  LATIHAN_SKD: 0,
  TWK: 1,
  TIU: 1,
  TKP: 1,
  SKD: 3,
  SKB: 3,
}

const DRILL_TWK_ORDER = [
  'Nasionalisme',
  'Integritas',
  'Bela Negara',
  'Empat Konsensus Kebangsaan',
  'Bahasa Indonesia',
]

const DRILL_TIU_ORDER = [
  'Penalaran Induktif',
  'Deret Angka',
  'Penalaran Matriks',
  'Berhitung',
  'Silogisme',
  'Perbandingan Kuantitatif',
  'Analogi Gambar',
  'Soal Cerita',
  'Analitis',
  'Serial Gambar',
]

const DRILL_TKP_ORDER = [
  'Pelayanan Publik',
  'Jejaring Kerja',
  'Adaptasi terhadap Perkembangan TIK',
  'Profesionalisme',
  'Sosial Budaya',
  'Anti Radikalisme',
]

const DRILL_SHORT_LABEL = {
  'Empat Konsensus Kebangsaan': 'Empat Konsensus',
  'Bahasa Indonesia': 'B. Indonesia',
  'Penalaran Induktif': 'Induktif',
  'Penalaran Matriks': 'Matriks',
  'Perbandingan Kuantitatif': 'Perbandingan',
  'Analogi Gambar': 'Analogi Gbr',
  'Serial Gambar': 'Serial Gbr',
  'Adaptasi terhadap Perkembangan TIK': 'Adaptasi TIK',
}

const shortSub = (s) => DRILL_SHORT_LABEL[s] || s

export const SKD_DRILL_COUNT = 20
export const FREE_DRILL_LIMIT = 5

/**
 * 3 Versi Paket untuk masing-masing sub-tes (TWK, TIU, TKP) dan SKD Full.
 * Setiap kali dikerjakan, urutan soal & urutan opsi A-E diacak otomatis di server.
 */
export const EXAM_PACKS = {
  TWK: [
    { id: 'twk-01', number: 1, nama: 'TWK #1', fokus: 'Paket 1 · Nasionalisme, Integritas, Bela Negara, Empat Konsensus & Bahasa Indonesia', totalSoal: 30, durasiMenit: 30, maxSkor: 150, passingGrade: 65, ticketCost: 1 },
    { id: 'twk-02', number: 2, nama: 'TWK #2', fokus: 'Paket 2 · Studi Kasus HOTS Empat Konsensus, Integritas ASN & Bela Negara Digital', totalSoal: 30, durasiMenit: 30, maxSkor: 150, passingGrade: 65, ticketCost: 1 },
    { id: 'twk-03', number: 3, nama: 'TWK #3', fokus: 'Paket 3 · Pemantapan Penalaran Wawasan Kebangsaan & Literasi Bahasa Indonesia 2026', totalSoal: 30, durasiMenit: 30, maxSkor: 150, passingGrade: 65, ticketCost: 1 },
  ],
  TIU: [
    { id: 'tiu-01', number: 1, nama: 'TIU #1', fokus: 'Paket 1 · Verbal, Numerik & Figural 2026 (35 Soal)', totalSoal: 35, durasiMenit: 35, maxSkor: 175, passingGrade: 80, ticketCost: 1 },
    { id: 'tiu-02', number: 2, nama: 'TIU #2', fokus: 'Paket 2 · Silogisme, Induktif, Deret Tabel & Serial Gambar', totalSoal: 35, durasiMenit: 35, maxSkor: 175, passingGrade: 80, ticketCost: 1 },
    { id: 'tiu-03', number: 3, nama: 'TIU #3', fokus: 'Paket 3 · Analitis, Perbandingan 3 Nilai & Penalaran Matriks 3×3', totalSoal: 35, durasiMenit: 35, maxSkor: 175, passingGrade: 80, ticketCost: 1 },
  ],
  TKP: [
    { id: 'tkp-01', number: 1, nama: 'TKP #1', fokus: 'Paket 1 · Pelayanan Publik, Jejaring Kerja & Profesionalisme Kerja ASN', totalSoal: 45, durasiMenit: 35, maxSkor: 225, passingGrade: 166, ticketCost: 1 },
    { id: 'tkp-02', number: 2, nama: 'TKP #2', fokus: 'Paket 2 · Sosial Budaya, Adaptasi Perkembangan TIK & Anti Radikalisme', totalSoal: 45, durasiMenit: 35, maxSkor: 225, passingGrade: 166, ticketCost: 1 },
    { id: 'tkp-03', number: 3, nama: 'TKP #3', fokus: 'Paket 3 · Simulasi Dilema Situasional Lengkap 6 Aspek TKP 2026 (45 Soal)', totalSoal: 45, durasiMenit: 35, maxSkor: 225, passingGrade: 166, ticketCost: 1 },
  ],
  SKD: [
    { id: 'skd-01', number: 1, nama: 'SKD Full #1', fokus: 'Tryout Lengkap 1 · Gabungan TWK 30 + TIU 35 + TKP 45 (110 Soal)', totalSoal: 110, durasiMenit: 100, maxSkor: 550, passingGrade: null, ticketCost: 3 },
    { id: 'skd-02', number: 2, nama: 'SKD Full #2', fokus: 'Tryout Lengkap 2 · Paket Variasi HOTS & Figural (110 Soal)', totalSoal: 110, durasiMenit: 100, maxSkor: 550, passingGrade: null, ticketCost: 3 },
    { id: 'skd-03', number: 3, nama: 'SKD Full #3', fokus: 'Tryout Lengkap 3 · Pemantapan Passing Grade & Target 400+ (110 Soal)', totalSoal: 110, durasiMenit: 100, maxSkor: 550, passingGrade: null, ticketCost: 3 },
  ],
}

export function getExamPacks(type) {
  return EXAM_PACKS[String(type || '').toUpperCase()] || []
}

export function getDefaultPackId(type) {
  const packs = getExamPacks(type)
  return packs[0]?.id || null
}

export function getExamPack(type, packId) {
  const packs = getExamPacks(type)
  if (!packs.length) return null
  return packs.find((p) => p.id === packId) || packs[0]
}

/**
 * 20 paket Latihan Cepat SKD (5 soal campuran TWK + TIU + TKP per paket = 100 slot unik).
 * Paket ganjil: 2 TWK + 2 TIU + 1 TKP | Paket genap: 1 TWK + 2 TIU + 2 TKP
 * Seluruh 21 submateri resmi SKD 2026 terdistribusi merata (TWK 5×6=30, TIU 10×4=40, TKP 6×5=30)
 * dan tiap slot mengundi soal acak dari irisan non-tumpang-tindih seluruh 740 bank soal SKD 2026.
 */
export const SKD_DRILLS = (() => {
  let twkIdx = 0
  let tiuIdx = 0
  let tkpIdx = 0
  const twkSeen = new Map()
  const tiuSeen = new Map()
  const tkpSeen = new Map()

  const takeSlots = (order, count, cursorRef, seenMap, totalSlotsPerSub) => {
    const picked = []
    for (let i = 0; i < count; i++) {
      const sub = order[cursorRef.v % order.length]
      cursorRef.v++
      const slotIdx = seenMap.get(sub) || 0
      seenMap.set(sub, slotIdx + 1)
      picked.push({ sub, slotIdx, totalSlots: totalSlotsPerSub })
    }
    return picked
  }

  const cTwk = { v: twkIdx }
  const cTiu = { v: tiuIdx }
  const cTkp = { v: tkpIdx }

  return Array.from({ length: SKD_DRILL_COUNT }, (_, idx) => {
    const num = idx + 1
    const isOdd = num % 2 === 1
    const twk = isOdd ? 2 : 1
    const tiu = 2
    const tkp = isOdd ? 1 : 2
    const slots = {
      TWK: takeSlots(DRILL_TWK_ORDER, twk, cTwk, twkSeen, 6),
      TIU: takeSlots(DRILL_TIU_ORDER, tiu, cTiu, tiuSeen, 4),
      TKP: takeSlots(DRILL_TKP_ORDER, tkp, cTkp, tkpSeen, 5),
    }
    const fokusParts = [
      ...slots.TWK.map((x) => shortSub(x.sub)),
      ...slots.TIU.map((x) => shortSub(x.sub)),
      ...slots.TKP.map((x) => shortSub(x.sub)),
    ]
    return {
      id: `latihan-${String(num).padStart(2, '0')}`,
      number: num,
      nama: `Latihan SKD #${num}`,
      fokus: fokusParts.join(' · '),
      totalSoal: 5,
      durasiMenit: 5,
      maxSkor: 25,
      ticketCost: 0,
      komposisi: { TWK: twk, TIU: tiu, TKP: tkp },
      slots,
    }
  })
})()

export const DEFAULT_SKD_DRILL_ID = 'latihan-01'

export function getSkdDrill(drillId = DEFAULT_SKD_DRILL_ID) {
  return SKD_DRILLS.find((d) => d.id === drillId) || SKD_DRILLS[0]
}

export function buildSkdDrillConfig(drillId = DEFAULT_SKD_DRILL_ID) {
  const drill = getSkdDrill(drillId)
  return {
    id: 'LATIHAN_SKD',
    drillId: drill.id,
    number: drill.number,
    nama: 'Latihan Cepat SKD (5 Soal)',
    jabatan: drill.nama,
    fokus: drill.fokus,
    durasiMenit: drill.durasiMenit,
    totalSoal: drill.totalSoal,
    maxSkor: drill.maxSkor,
    ticketCost: 0,
    komposisi: drill.komposisi,
    bagian: [
      {
        kategori: 'TWK',
        nama: 'Tes Wawasan Kebangsaan',
        jumlah: drill.komposisi.TWK,
        maxSkor: drill.komposisi.TWK * 5,
        passingGrade: null,
      },
      {
        kategori: 'TIU',
        nama: 'Tes Intelegensia Umum',
        jumlah: drill.komposisi.TIU,
        maxSkor: drill.komposisi.TIU * 5,
        passingGrade: null,
      },
      {
        kategori: 'TKP',
        nama: 'Tes Karakteristik Pribadi',
        jumlah: drill.komposisi.TKP,
        maxSkor: drill.komposisi.TKP * 5,
        passingGrade: null,
      },
    ],
  }
}

export const SKD = {
  id: 'SKD',
  nama: 'Seleksi Kompetensi Dasar',
  durasiMenit: 100,
  totalSoal: 110,
  maxSkor: 550,
  ticketCost: 3,
  bagian: [
    {
      kategori: 'TWK',
      nama: 'Tes Wawasan Kebangsaan',
      jumlah: 30,
      maxSkor: 150,
      passingGrade: 65,
      durasiMenit: 30,
      kuota: {
        Nasionalisme: 6,
        Integritas: 6,
        'Bela Negara': 6,
        'Empat Konsensus Kebangsaan': 6,
        'Bahasa Indonesia': 6,
      },
    },
    {
      kategori: 'TIU',
      nama: 'Tes Intelegensia Umum',
      jumlah: 35,
      maxSkor: 175,
      passingGrade: 80,
      durasiMenit: 35,
      kuota: {
        Silogisme: 4,
        'Penalaran Induktif': 3,
        Analitis: 3,
        Berhitung: 4,
        'Deret Angka': 4,
        'Perbandingan Kuantitatif': 3,
        'Soal Cerita': 4,
        'Analogi Gambar': 3,
        'Serial Gambar': 3,
        'Penalaran Matriks': 4,
      },
    },
    {
      kategori: 'TKP',
      nama: 'Tes Karakteristik Pribadi',
      jumlah: 45,
      maxSkor: 225,
      passingGrade: 166,
      durasiMenit: 35,
      kuota: {
        'Pelayanan Publik': 8,
        'Jejaring Kerja': 8,
        'Sosial Budaya': 7,
        'Adaptasi terhadap Perkembangan TIK': 7,
        Profesionalisme: 8,
        'Anti Radikalisme': 7,
      },
    },
  ],
}

export const SUBTEST_EXAMS = Object.fromEntries(
  SKD.bagian.map((bag) => [
    bag.kategori,
    {
      id: bag.kategori,
      nama: bag.nama,
      durasiMenit: bag.durasiMenit,
      totalSoal: bag.jumlah,
      maxSkor: bag.maxSkor,
      passingGrade: bag.passingGrade,
      ticketCost: TICKET_COSTS[bag.kategori] || 1,
      bagian: [bag],
    },
  ])
)

export const VALID_EXAM_TYPES = ['SKD', 'SKB', 'TWK', 'TIU', 'TKP', 'LATIHAN_SKD']

export function isSubtestExam(type) {
  return type === 'TWK' || type === 'TIU' || type === 'TKP'
}

export function getTicketCost(type) {
  const key = String(type || '').toUpperCase()
  if (key in TICKET_COSTS) return TICKET_COSTS[key]
  return 3
}

/**
 * Wadah registrasi formasi SKB yang fleksibel.
 */
export const SKB_FORMASI = [
  {
    id: 'pranata-komputer',
    nama: 'Pranata Komputer',
    jenjang: 'Ahli Pertama / Terampil',
    deskripsi:
      'Jaringan, Sistem Operasi, Infrastruktur, Keamanan Informasi, Basis Data/SQL, RPL, Analisis SI, SPBE/COBIT/ITIL, Regulasi JF & Data/SIG.',
    status: 'active',
    durasiMenit: 90,
    totalSoal: 100,
    maxSkor: 500,
    kuota: {
      'Jaringan Komputer': 10,
      'Sistem Operasi': 10,
      'Perangkat Keras & Infrastruktur': 10,
      'Keamanan Informasi': 10,
      'Basis Data': 10,
      'Pemrograman & RPL': 10,
      'Analisis & Desain Sistem': 10,
      'Tata Kelola TI & SPBE': 10,
      'Regulasi & Jabatan Fungsional': 10,
      'Data & Multimedia': 10,
    },
  },
]

export const DEFAULT_SKB_FORMASI_ID = 'pranata-komputer'

export function getSkbFormasi(formasiId = DEFAULT_SKB_FORMASI_ID) {
  return (
    SKB_FORMASI.find((f) => f.id === formasiId) ||
    SKB_FORMASI.find((f) => f.id === DEFAULT_SKB_FORMASI_ID)
  )
}

export function buildSkbExamConfig(formasiId = DEFAULT_SKB_FORMASI_ID) {
  const formasi = getSkbFormasi(formasiId)
  return {
    id: 'SKB',
    formasiId: formasi.id,
    nama: 'Seleksi Kompetensi Bidang',
    jabatan: formasi.nama,
    jenjang: formasi.jenjang,
    durasiMenit: formasi.durasiMenit,
    totalSoal: formasi.totalSoal,
    maxSkor: formasi.maxSkor,
    ticketCost: TICKET_COSTS.SKB,
    bagian: [
      {
        kategori: 'SKB',
        nama: `Kompetensi Teknis ${formasi.nama}`,
        jumlah: formasi.totalSoal,
        maxSkor: formasi.maxSkor,
        passingGrade: null,
        kuota: formasi.kuota,
      },
    ],
  }
}

export const SKB = buildSkbExamConfig(DEFAULT_SKB_FORMASI_ID)
export const EXAMS = { SKD, SKB, ...SUBTEST_EXAMS }

export function getExamConfig(type, formasiId) {
  const key = String(type || '').toUpperCase()
  if (key === 'SKD') return SKD
  if (key === 'SKB') return buildSkbExamConfig(formasiId || DEFAULT_SKB_FORMASI_ID)
  if (key === 'LATIHAN_SKD') return buildSkdDrillConfig(formasiId || DEFAULT_SKD_DRILL_ID)
  if (SUBTEST_EXAMS[key]) return SUBTEST_EXAMS[key]
  return null
}

/** Bobot nilai integrasi (pengumuman akhir) */
export const BOBOT_INTEGRASI = { SKD: 0.4, SKB: 0.6 }

/** Skor per jawaban untuk tes benar/salah */
export const SKOR_BENAR = 5

/** Kelompok sub-materi TIU (untuk grafik, sesuai KepmenPANRB 674/2026) */
export const KELOMPOK_TIU = {
  Verbal: ['Silogisme', 'Penalaran Induktif', 'Analitis'],
  Numerik: ['Berhitung', 'Deret Angka', 'Perbandingan Kuantitatif', 'Soal Cerita'],
  Figural: ['Analogi Gambar', 'Serial Gambar', 'Penalaran Matriks'],
}

/** Target kompetitif SKD */
export const TARGET_KOMPETITIF_SKD = 400
