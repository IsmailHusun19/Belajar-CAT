/**
 * Analisis kesiapan CPNS, tren progres, radar kemampuan per materi,
 * dukungan filter SKB multi-formasi, serta identifikasi materi terlemah.
 */

import { SKD, KELOMPOK_TIU, TARGET_KOMPETITIF_SKD, BOBOT_INTEGRASI, DEFAULT_SKB_FORMASI_ID } from '../config/exam.js'

function computeIntegration(skdTotal, skb100) {
  if (skdTotal == null || skb100 == null) return null
  const skd100 = (skdTotal / SKD.maxSkor) * 100
  const integrasi = skd100 * BOBOT_INTEGRASI.SKD + skb100 * BOBOT_INTEGRASI.SKB
  return {
    skd100: Number(skd100.toFixed(2)),
    skb100: Number(skb100.toFixed(2)),
    integrasi: Number(integrasi.toFixed(2)),
  }
}

const ADVICE_MAP = {
  Nasionalisme: 'Perbanyak studi kasus nilai persatuan, komparasi pergerakan nasional, distorsi nasionalisme, dan peran ASN perekat bangsa.',
  Integritas: 'Latih dilema abu-abu ASN, 9 nilai antikorupsi KPK, 7 klasifikasi Tipikor, konflik kepentingan, dan konsistensi keteladanan.',
  'Bela Negara': 'Pahami 5 nilai dasar Bela Negara, ATHG militer/nonmiliter/digital, Sishankamrata, dan bedanya dengan Nasionalisme.',
  'Empat Konsensus Kebangsaan': 'Latih analisis perbandingan antarsila Pancasila, penerapan pasal UUD 1945 & lembaga negara, NKRI, serta Bhinneka Tunggal Ika.',
  'Pilar Negara': 'Review penerapan sila Pancasila, pasal penting UUD 1945 pasca-amandemen, dan konsep NKRI.',
  'Bahasa Indonesia': 'Latih 4 indikator literasi 2026 (memahami, menggunakan, mengevaluasi, merefleksikan), EYD V, kalimat efektif, serta UU 24/2009.',
  'Analogi Verbal': 'Cari hubungan spesifik antar kata/kalimat (sebab-akibat, fungsi, bagian-keseluruhan).',
  Silogisme: 'Kuasai aturan kuantor (semua/sebagian), negasi ganda, modus ponens, tollens, dan kontraposisi.',
  'Penalaran Induktif': 'Tarik generalisasi proporsional dari fakta teks; hindari kata ekstrem dan bedakan penguat vs pelemah argumen.',
  Analitis: 'Buat sketsa cepat blok posisi duduk, tabel 2 dimensi, atau jalur rute graf sebelum memeriksa opsi.',
  Berhitung: 'Latih urutan PEMDAS, konversi pecahan istimewa, persen cepat, dan sifat aljabar a² − b².',
  'Deret Angka': 'Periksa laju perubahan, pola 2–3 larik selang-seling, tanda negatif, rumpang tengah, dan pola tabel.',
  'Perbandingan Kuantitatif': 'Hitung nilai eksak, cek koefisien opsi (aX vs bY), uji nilai negatif/pecahan, serta pahami kecukupan data.',
  'Soal Cerita': 'Pahami perbandingan senilai/berbalik nilai, perjalanan+istirahat, interpretasi tabel cepat, Venn, dan pipa.',
  'Analogi Gambar': 'Lacak 2–3 transformasi serentak: pencerminan, rotasi, mutasi warna, dan jumlah elemen.',
  'Ketidaksamaan Gambar': 'Bedakan hasil rotasi dan hasil pencerminan (kiralitas bentuk asimetris).',
  'Serial Gambar': 'Lacak pergerakan masing-masing komponen (rotasi, lintasan grid, siklus warna) secara terpisah.',
  'Penalaran Matriks': 'Gunakan corong eliminasi 5 parameter (jumlah, warna, posisi, arah, rotasi) per baris, kolom, atau operasi XOR.',
  'Pelayanan Publik': 'Utamakan solusi ramah, cepat, inklusif, tuntas, dan sesuai SOP bagi seluruh lapisan masyarakat.',
  'Jejaring Kerja': 'Pilih sikap kolaboratif lintas unit/instansi, komunikasi terbuka, dan sinergi tujuan bersama.',
  'Sosial Budaya': 'Kedepankan adaptasi budaya lokal, toleransi, empati lintas generasi, dan kerukunan sosial.',
  'Adaptasi terhadap Perkembangan TIK': 'Pilih sikap adaptif mempelajari sistem digital/AI secara etis, menjaga keamanan data, dan membimbing rekan.',
  'Teknologi Informasi dan Komunikasi': 'Pilih opsi yang proaktif mengadopsi teknologi dan membimbing rekan kerja.',
  Profesionalisme: 'Dahulukan tugas utama/mendesak, jaga mutu & kerahasiaan, ambil inisiatif terukur sesuai SOP, dan terbuka pada evaluasi.',
  'Anti Radikalisme': 'Pilih tindakan tabayyun/verifikasi, dialog persuasif moderat, pelaporan berjenjang, dan bedakan kritik sah dari ekstremisme.',
  'Jaringan Komputer': 'Latih perhitungan subnetting CIDR, lapisan OSI, routing, serta segmentasi VLAN.',
  'Sistem Operasi': 'Pahami perintah dasar Linux (chmod, ps, systemctl), manajemen proses, dan memori virtual.',
  'Perangkat Keras & Infrastruktur': 'Review level RAID, virtualisasi vs container, cloud IaaS/PaaS/SaaS, dan Data Center Tier.',
  'Keamanan Informasi': 'Kuasai CIA triad, enkripsi/hashing, OWASP Top 10, firewall/IDS/IPS, dan mitigasi risiko.',
  'Basis Data': 'Perkuat pemahaman SQL JOIN, GROUP BY/HAVING, normalisasi 1NF–3NF, dan transaksi ACID.',
  'Pemrograman & RPL': 'Latih trace algoritma, struktur data, OOP, prinsip SDLC/Agile, dan version control Git.',
  'Analisis & Desain Sistem': 'Bedakan fungsi diagram UML (use case, sequence, class, activity), DFD, dan jenis pengujian.',
  'Tata Kelola TI & SPBE': 'Pelajari 5 domain COBIT, siklus layanan ITIL (Incident vs Problem), dan Perpres 95/2018 SPBE.',
  'Regulasi & Jabatan Fungsional': 'Review PermenPANRB 32/2020 (JF Pranata Komputer), UU PDP 27/2022, dan UU ITE.',
  'Data & Multimedia': 'Pahami konsep SIG (raster vs vektor, overlay/buffer), ETL/Data Warehouse, dan grafis RGB/CMYK.',
}

const SHORT_SKB_LABELS = {
  'Jaringan Komputer': 'Jaringan',
  'Sistem Operasi': 'Sis. Operasi',
  'Perangkat Keras & Infrastruktur': 'Infrastruktur',
  'Keamanan Informasi': 'Keamanan',
  'Basis Data': 'Basis Data',
  'Pemrograman & RPL': 'RPL/Coding',
  'Analisis & Desain Sistem': 'Analisis SI',
  'Tata Kelola TI & SPBE': 'SPBE/ITIL',
  'Regulasi & Jabatan Fungsional': 'Regulasi',
  'Data & Multimedia': 'Data/SIG',
}

function linearSlope(values) {
  const n = values.length
  if (n < 2) return 0
  const meanX = (n - 1) / 2
  const meanY = values.reduce((a, b) => a + b, 0) / n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (i - meanX) * (values[i] - meanY)
    den += (i - meanX) ** 2
  }
  return den === 0 ? 0 : num / den
}

function avg(arr) {
  if (!arr.length) return 0
  return arr.reduce((a, b) => a + b, 0) / arr.length
}

/**
 * Ekstrak daftar formasi SKB unik yang pernah dikerjakan oleh peserta.
 */
export function getAttemptedFormasiList(attempts = []) {
  const map = new Map()
  for (const a of attempts) {
    if (a.type !== 'SKB') continue
    const fid = a.formasiId || DEFAULT_SKB_FORMASI_ID
    const fname = a.formasiNama || 'Pranata Komputer'
    if (!map.has(fid)) {
      map.set(fid, { id: fid, nama: fname, count: 0, bestSkala100: 0 })
    }
    const entry = map.get(fid)
    entry.count += 1
    entry.bestSkala100 = Math.max(entry.bestSkala100, Number(a.skala100 || 0))
  }
  return [...map.values()]
}

export function analyzeUser(attempts = [], skbFormasiFilter = 'ALL') {
  const skdList = attempts.filter((a) => a.type === 'SKD')
  const allSkbList = attempts.filter((a) => a.type === 'SKB')
  const subtestList = attempts.filter((a) => ['TWK', 'TIU', 'TKP'].includes(a.type))
  const drillList = attempts.filter((a) => a.type === 'LATIHAN_SKD')

  const skbList =
    skbFormasiFilter && skbFormasiFilter !== 'ALL'
      ? allSkbList.filter((a) => (a.formasiId || DEFAULT_SKB_FORMASI_ID) === skbFormasiFilter)
      : allSkbList

  const bestSkd = skdList.length ? Math.max(...skdList.map((a) => a.total)) : null
  const bestSkbAttempt = skbList.length
    ? skbList.reduce((best, cur) => {
        const cur100 = Number(cur.skala100 || 0)
        const best100 = Number(best.skala100 || 0)
        if (cur100 > best100) return cur
        if (cur100 === best100 && Number(cur.total || 0) > Number(best.total || 0)) return cur
        return best
      })
    : null
  const bestSkb = bestSkbAttempt ? Number(bestSkbAttempt.total || 0) : null
  const bestSkb100 = bestSkbAttempt ? Number(bestSkbAttempt.skala100 || 0) : null

  const recentSkd = skdList.slice(-3)
  const avgSkd = recentSkd.length ? Math.round(avg(recentSkd.map((a) => a.total))) : null
  const avgTwk = recentSkd.length ? Math.round(avg(recentSkd.map((a) => a.scores.TWK || 0))) : null
  const avgTiu = recentSkd.length ? Math.round(avg(recentSkd.map((a) => a.scores.TIU || 0))) : null
  const avgTkp = recentSkd.length ? Math.round(avg(recentSkd.map((a) => a.scores.TKP || 0))) : null

  const recentSkb = skbList.slice(-3)
  const avgSkb100 = recentSkb.length ? Number(avg(recentSkb.map((a) => a.skala100 || 0)).toFixed(1)) : null

  const pgMap = Object.fromEntries(SKD.bagian.map((b) => [b.kategori, b.passingGrade]))

  // Status kesiapan SKD
  let status = 'Belum Ada Data'
  let tone = 'muted'
  let summary = 'Mulai simulasi SKD pertama Anda untuk mendapatkan analisis kesiapan otomatis.'
  const reasons = []

  if (recentSkd.length > 0) {
    const passCount = recentSkd.filter((a) => a.passed).length
    const belowPg = []
    if (avgTwk < pgMap.TWK) belowPg.push(`TWK (${avgTwk} < PG ${pgMap.TWK})`)
    if (avgTiu < pgMap.TIU) belowPg.push(`TIU (${avgTiu} < PG ${pgMap.TIU})`)
    if (avgTkp < pgMap.TKP) belowPg.push(`TKP (${avgTkp} < PG ${pgMap.TKP})`)

    const marginOk =
      avgTwk >= pgMap.TWK * 1.1 &&
      avgTiu >= pgMap.TIU * 1.1 &&
      avgTkp >= pgMap.TKP * 1.1

    const neededPass = recentSkd.length >= 3 ? 2 : recentSkd.length

    if (belowPg.length === 0 && marginOk && passCount >= neededPass) {
      status = 'Siap CPNS'
      tone = 'ok'
      summary = `Rata-rata ketiga sub-tes SKD berada ≥ 10% di atas passing grade (${passCount}/${recentSkd.length} tes terakhir lulus).`
      reasons.push(`Rata-rata total SKD ${avgSkd} (target kompetitif ${TARGET_KOMPETITIF_SKD}).`)
      if (avgSkd >= TARGET_KOMPETITIF_SKD) {
        reasons.push('Skor berada pada zona kompetitif untuk lolos pemeringkatan 3× formasi.')
      } else {
        reasons.push('Pertahankan konsistensi dan dorong total melewati 400 agar aman di pemeringkatan.')
      }
    } else if (belowPg.length <= 1) {
      status = 'Hampir Siap'
      tone = 'warn'
      const inconsistentPass = belowPg.length === 0 && marginOk && passCount < neededPass
      summary = inconsistentPass
        ? `Rata-rata skor sudah tinggi, namun kelulusan belum konsisten (${passCount}/${recentSkd.length} tes terakhir lulus).`
        : belowPg.length === 0
          ? 'Sudah melewati ambang batas, namun margin terhadap passing grade masih tipis.'
          : `Tinggal memperbaiki 1 sub-tes yang masih di bawah passing grade: ${belowPg[0]}.`
      if (belowPg.length === 1) reasons.push(`Fokus utama: naikkan nilai ${belowPg[0]}.`)
      else if (inconsistentPass) reasons.push('Jaga stabilitas seluruh sub-tes agar selalu lulus PG pada setiap simulasi.')
      else reasons.push('Tingkatkan margin minimal +10% di atas PG pada seluruh sub-tes agar lebih aman.')
      reasons.push(`Tingkat kelulusan PG: ${passCount} dari ${recentSkd.length} percobaan terakhir.`)
    } else {
      status = 'Perlu Latihan'
      tone = 'bad'
      summary = `Masih terdapat ${belowPg.length} sub-tes di bawah passing grade pada rata-rata ${recentSkd.length} tes terakhir.`
      reasons.push(`Di bawah PG: ${belowPg.join(', ')}.`)
      reasons.push('Perbanyak latihan rutin dan tinjau pembahasan pada sub-materi terlemah di bawah.')
    }
  }

  // Tren nilai SKD
  const skdSlope = linearSlope(skdList.map((a) => a.total))
  let trend = { dir: 'flat', label: 'Belum cukup data', slope: 0 }
  if (skdList.length >= 2) {
    if (skdSlope > 4) trend = { dir: 'up', label: `Meningkat (+${skdSlope.toFixed(1)} poin/tes)`, slope: skdSlope }
    else if (skdSlope < -4) trend = { dir: 'down', label: `Menurun (${skdSlope.toFixed(1)} poin/tes)`, slope: skdSlope }
    else trend = { dir: 'flat', label: 'Stabil', slope: skdSlope }
  }

  // Agregasi per sub-materi TERPISAH antara SKD dan SKB (khusus Ujian Simulasi Penuh; latihan satuan tidak masuk statistik)
  // Pemisahan ini mencegah sub-materi SKB mencemari Radar SKD maupun kotak "Analisis Kesiapan SKD".
  const skdSubAgg = {}
  for (const att of skdList) {
    for (const [sub, st] of Object.entries(att.perSub || {})) {
      if (!skdSubAgg[sub]) {
        skdSubAgg[sub] = { key: `${st.kategori}::${sub}`, sub, kategori: st.kategori, skor: 0, max: 0, benar: 0, total: 0 }
      }
      skdSubAgg[sub].skor += st.skor || 0
      skdSubAgg[sub].max += st.max || 0
      skdSubAgg[sub].benar += st.benar || 0
      skdSubAgg[sub].total += st.total || 0
    }
  }

  const skbSubAgg = {}
  for (const att of skbList) {
    for (const [sub, st] of Object.entries(att.perSub || {})) {
      if (!skbSubAgg[sub]) {
        skbSubAgg[sub] = { key: `${st.kategori || 'SKB'}::${sub}`, sub, kategori: st.kategori || 'SKB', skor: 0, max: 0, benar: 0, total: 0 }
      }
      skbSubAgg[sub].skor += st.skor || 0
      skbSubAgg[sub].max += st.max || 0
      skbSubAgg[sub].benar += st.benar || 0
      skbSubAgg[sub].total += st.total || 0
    }
  }

  const toSubMetrics = (agg) =>
    Object.values(agg)
      .filter((x) => x.max > 0)
      .map((x) => ({
        ...x,
        pct: Math.round((x.skor / x.max) * 100),
        advice: ADVICE_MAP[x.sub] || 'Ulangi latihan dan pelajari pembahasan soal yang keliru.',
      }))

  const skdSubMetrics = toSubMetrics(skdSubAgg)
  const skbSubMetrics = toSubMetrics(skbSubAgg)
  const subMetrics = [...skdSubMetrics, ...skbSubMetrics]

  // 3 Sub-materi prioritas di kotak "Analisis Kesiapan SKD" hanya mengambil dari hasil SKD (tidak tercampur SKB)
  const weakest = [...skdSubMetrics].sort((a, b) => a.pct - b.pct).slice(0, 3)

  // Data radar kemampuan SKD (murni dari skdSubAgg agar tidak pernah tercemar subkategori SKB)
  const skdRadar = []
  if (skdList.length > 0) {
    const pctOfSubs = (subs) => {
      let s = 0
      let m = 0
      for (const name of subs) {
        if (skdSubAgg[name]) {
          s += skdSubAgg[name].skor
          m += skdSubAgg[name].max
        }
      }
      return m > 0 ? Math.round((s / m) * 100) : 0
    }
    skdRadar.push(
      { subject: 'TWK', nilai: pctOfSubs([...Object.keys(SKD.bagian[0].kuota), 'Pilar Negara']) },
      { subject: 'TIU Verbal', nilai: pctOfSubs(KELOMPOK_TIU.Verbal) },
      { subject: 'TIU Numerik', nilai: pctOfSubs(KELOMPOK_TIU.Numerik) },
      { subject: 'TIU Figural', nilai: pctOfSubs(KELOMPOK_TIU.Figural) },
      { subject: 'TKP', nilai: pctOfSubs([...Object.keys(SKD.bagian[2].kuota), 'Teknologi Informasi dan Komunikasi']) }
    )
  }

  const skbRadar = Object.entries(skbSubAgg)
    .filter(([, v]) => v.max > 0)
    .slice(0, 10)
    .map(([sub, a]) => ({
      subject: SHORT_SKB_LABELS[sub] || (sub.length > 14 ? `${sub.slice(0, 12)}…` : sub),
      fullName: sub,
      nilai: Math.round((a.skor / a.max) * 100),
    }))

  const skdProgress = skdList.map((a, i) => ({
    label: `Tes #${i + 1}`,
    total: a.total,
    TWK: a.scores.TWK || 0,
    TIU: a.scores.TIU || 0,
    TKP: a.scores.TKP || 0,
    passed: a.passed,
    tanggal: a.finishedAt,
  }))

  const skbProgress = skbList.map((a, i) => ({
    label: `SKB #${i + 1}`,
    skala100: a.skala100,
    total: a.total,
    maxSkor: a.maxSkor || 500,
    formasiNama: a.formasiNama || 'Pranata Komputer',
    tanggal: a.finishedAt,
  }))

  const integration = computeIntegration(bestSkd, bestSkb100)

  let skbStatus = null
  if (avgSkb100 !== null) {
    if (avgSkb100 >= 75) skbStatus = { label: 'Sangat Baik', tone: 'ok' }
    else if (avgSkb100 >= 60) skbStatus = { label: 'Cukup Siap', tone: 'warn' }
    else skbStatus = { label: 'Perlu Penguatan', tone: 'bad' }
  }

  const totalSimulasi = skdList.length + allSkbList.length
  const practiceCount = subtestList.length + drillList.length

  return {
    totalAttempts: totalSimulasi,
    totalSimulasi,
    practiceCount,
    skdCount: skdList.length,
    skbCount: skbList.length,
    allSkbCount: allSkbList.length,
    subtestCount: subtestList.length,
    drillCount: drillList.length,
    attemptedFormasi: getAttemptedFormasiList(attempts),
    bestSkd,
    bestSkb,
    bestSkb100,
    avgSkd,
    avgTwk,
    avgTiu,
    avgTkp,
    avgSkb100,
    skbStatus,
    status,
    tone,
    summary,
    reasons,
    trend,
    weakest,
    subMetrics,
    skdRadar,
    skbRadar,
    skdProgress,
    skbProgress,
    integration,
    pgMap,
  }
}
