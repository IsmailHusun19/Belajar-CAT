/**
 * Utilitas perhitungan & parsing jumlah pelamar per instansi (dibagikan antara Worker & Admin UI).
 */

const ALIASES = {
  KEMENHUT: 'Kementerian Kehutanan',
  KLHK: 'Kementerian Kehutanan',
  KEMENKES: 'Kementerian Kesehatan',
  KEMENIMIPAS: 'Kementerian Imigrasi dan Pemasyarakatan',
  IMIPAS: 'Kementerian Imigrasi dan Pemasyarakatan',
  BPS: 'Badan Pusat Statistik',
  KEMENAG: 'Kementerian Agama',
  MA: 'Mahkamah Agung RI',
  MARI: 'Mahkamah Agung RI',
  KEMENDIKDASMEN: 'Kementerian Pendidikan Dasar dan Menengah',
  KEMENTAN: 'Kementerian Pertanian',
  KKP: 'Kementerian Kelautan dan Perikanan',
  BPKP: 'Badan Pengawasan Keuangan dan Pembangunan',
  KEMENKEU: 'Kementerian Keuangan',
  KEJAGUNG: 'Kejaksaan Republik Indonesia',
  KEJAKSAAN: 'Kejaksaan Republik Indonesia',
  BGN: 'Badan Gizi Nasional',
  KEMENKUM: 'Kementerian Hukum',
  KEMENDUKBANGGA: 'Kementerian Kependudukan Dan Pembangunan Keluarga/Badan Kependudukan Dan Keluarga Berencana Nasional',
  BKKBN: 'Kementerian Kependudukan Dan Pembangunan Keluarga/Badan Kependudukan Dan Keluarga Berencana Nasional',
  KEMENHAM: 'Kementerian Hak Asasi Manusia',
  KEMENKOP: 'Kementerian Koperasi',
  BPK: 'Badan Pemeriksa Keuangan',
  POLRI: 'Kepolisian Negara',
  BIN: 'Badan Intelijen Negara',
  KEMLU: 'Kementerian Luar Negeri',
  KEMENLU: 'Kementerian Luar Negeri',
  BSSN: 'Badan Siber dan Sandi Negara',
}

const STOP = new Set(['DAN', 'RI', 'REPUBLIK', 'INDONESIA', 'NEGARA', 'THE', 'DI'])
const GENERIC = new Set(['KEMENTERIAN', 'BADAN', 'LEMBAGA', 'KANTOR', 'NASIONAL', 'PUSAT'])
const normName = (s) =>
  String(s ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
const tokens = (s) => normName(s).split(' ').filter((t) => t && !STOP.has(t) && !GENERIC.has(t))
const initials = (s) =>
  normName(s)
    .split(' ')
    .filter((t) => t && t !== 'DAN')
    .map((t) => t[0])
    .join('')

export function matchInstansi(text, names) {
  const raw = normName(text)
  if (!raw) return null
  const compact = raw.replace(/ /g, '')
  const exact = names.find((n) => normName(n) === raw)
  if (exact) return exact
  for (const word of [compact, ...raw.split(' ')]) {
    const a = ALIASES[word]
    if (a && names.includes(a)) return a
  }
  const byInit = names.filter((n) => initials(n) === compact)
  if (byInit.length === 1) return byInit[0]
  const tt = new Set(tokens(text))
  if (!tt.size) return null
  let best = null
  let bestScore = 0
  for (const n of names) {
    const nt = tokens(n)
    if (!nt.length) continue
    const hit = nt.filter((t) => tt.has(t)).length
    const coverage = hit / nt.length
    const precision = hit / tt.size
    if (coverage < 0.75 || precision < 0.5) continue
    const score = coverage + precision
    if (score > bestScore) {
      bestScore = score
      best = n
    }
  }
  return best
}

export function parseCount(s) {
  const m = String(s).match(/(\d{1,3}(?:[.,\s]\d{3})+|\d+)(?:\s*(rb|ribu|k))?/i)
  if (!m) return null
  let n = Number(m[1].replace(/[.,\s]/g, ''))
  if (m[2]) n *= 1000
  return Number.isFinite(n) ? n : null
}

const BULAN = {
  januari: 1, jan: 1, februari: 2, feb: 2, maret: 3, mar: 3, april: 4, apr: 4, mei: 5, juni: 6, jun: 6,
  juli: 7, jul: 7, agustus: 8, agu: 8, agt: 8, ags: 8, september: 9, sep: 9, sept: 9, oktober: 10, okt: 10,
  november: 11, nov: 11, desember: 12, des: 12,
}
const pad2 = (n) => String(n).padStart(2, '0')

export function detectRekapTime(text) {
  const t = String(text)
  let m = t.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})(?:[^\n\d]{0,25}?(\d{1,2})[.:](\d{2}))?/)
  let tanggal = null
  let jam = null
  if (m && BULAN[m[2].toLowerCase()]) {
    tanggal = `${m[3]}-${pad2(BULAN[m[2].toLowerCase()])}-${pad2(m[1])}`
    if (m[4]) jam = `${pad2(m[4])}:${m[5]}`
  } else if ((m = t.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\D{0,15}?(\d{1,2})[.:](\d{2}))?/))) {
    tanggal = `${m[3]}-${pad2(m[2])}-${pad2(m[1])}`
    if (m[4]) jam = `${pad2(m[4])}:${m[5]}`
  }
  return tanggal ? { tanggal, jam } : null
}

const NUM_RE = /\d{1,3}(?:[.,]\d{3})+|\d+(?:\s*(?:rb|ribu|k)\b)?/gi
const isYear = (s) => /^(19|20)\d\d$/.test(s)

export function parsePaste(text, names) {
  const out = []
  for (const line0 of String(text).split(/\r?\n/)) {
    const line = line0.replace(/^\s*\d{1,3}(?:[.)]\s*|\s+)(?=[A-Za-z])/, '').trim()
    if (!line) continue
    const nums = [...line.matchAll(NUM_RE)]
      .map((m) => ({ text: m[0], index: m.index, end: m.index + m[0].length, n: parseCount(m[0]) }))
      .filter((x) => x.n !== null && !isYear(x.text.trim()))

    let pelamar = null
    let submit = null
    let used = []
    if (nums.length >= 2) {
      const [a, b] = nums.slice(-2)
      const between = line.slice(a.end, b.index)
      const after = line.slice(b.end)
      const tabular = /^[\s|;\t:/,-]*$/.test(between) && /^\s*(orang|pelamar|submit)?\s*$/i.test(after)
      if ((tabular || /submit|selesai/i.test(line)) && a.n >= b.n && a.n >= 10) {
        pelamar = a.n
        submit = b.n
        used = [a, b]
      }
    }
    if (pelamar === null) {
      const big = nums.filter((x) => x.n >= 10).sort((x, y) => y.n - x.n)[0]
      if (big) {
        pelamar = big.n
        used = [big]
      }
    }
    let name = line
    for (const u of [...used].sort((x, y) => y.index - x.index)) name = name.slice(0, u.index) + ' ' + name.slice(u.end)
    name = name.replace(/pelamar|pendaftar|orang|submit|dan|:|–|-|=|\|/gi, ' ')
    out.push({ line: line0.trim(), pelamar, submit, instansi: matchInstansi(name, names), nameText: name.replace(/\s+/g, ' ').trim() })
  }
  return out
}

export const DEFAULT_PELAMAR_SETTINGS = { tutup: '2026-12-21', basis: 'pelamar' }

export const PELAMAR_BASIS = {
  pelamar: { label: 'Pelamar (rekap terakhir)', short: 'pelamar' },
  submit: { label: 'Submit (rekap terakhir)', short: 'submit' },
  proyeksiPelamar: { label: 'Perkiraan pelamar saat pendaftaran ditutup', short: 'perkiraan pelamar saat tutup' },
  proyeksiSubmit: { label: 'Perkiraan submit saat pendaftaran ditutup', short: 'perkiraan submit saat tutup' },
}

function normalizeJamWib(raw) {
  const m = String(raw || '')
    .trim()
    .replace('.', ':')
    .match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (!m) return '12:00:00'
  const hh = Math.min(23, Math.max(0, Number(m[1]))).toString().padStart(2, '0')
  const mm = Math.min(59, Math.max(0, Number(m[2]))).toString().padStart(2, '0')
  const ss = Math.min(59, Math.max(0, Number(m[3] || 0))).toString().padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

export const snapshotTime = (e) => {
  const t = Date.parse(`${e?.tanggal || ''}T${normalizeJamWib(e?.jam)}+07:00`)
  return Number.isFinite(t) ? t : 0
}
const DAY = 864e5

function ratePerDay(history, key) {
  const pts = history.filter((h) => h[key] !== null && h[key] !== undefined).slice(-5)
  if (pts.length < 2) return null
  const t0 = snapshotTime(pts[0])
  const xs = pts.map((p) => (snapshotTime(p) - t0) / DAY)
  if (xs[xs.length - 1] - xs[0] < 0.25) return null
  const ys = pts.map((p) => Number(p[key]))
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length
  const my = ys.reduce((a, b) => a + b, 0) / ys.length
  let num = 0
  let den = 0
  for (let i = 0; i < xs.length; i++) {
    num += (xs[i] - mx) * (ys[i] - my)
    den += (xs[i] - mx) ** 2
  }
  return den ? Math.max(0, num / den) : null
}

const project = (value, rate, fromT, toT) =>
  value === null || rate === null ? null : Math.round(value + rate * Math.max(0, (toT - fromT) / DAY))

export function computeInstansiStats(entries, settings = DEFAULT_PELAMAR_SETTINGS, kebutuhanMap = null) {
  const cfg = { ...DEFAULT_PELAMAR_SETTINGS, ...(settings || {}) }
  const rawTutupT = Date.parse(`${cfg.tutup || DEFAULT_PELAMAR_SETTINGS.tutup}T23:59:59+07:00`)
  const tutupT = Number.isFinite(rawTutupT)
    ? rawTutupT
    : Date.parse(`${DEFAULT_PELAMAR_SETTINGS.tutup}T23:59:59+07:00`)
  const nowT = Math.min(Date.now(), tutupT)
  const groups = new Map()
  for (const e of entries || []) {
    if (!e?.instansi) continue
    if (!groups.has(e.instansi)) groups.set(e.instansi, [])
    groups.get(e.instansi).push({
      id: e.id,
      instansi: e.instansi,
      pelamar: Number(e.pelamar),
      submit: e.submit === null || e.submit === undefined || e.submit === '' ? null : Number(e.submit),
      tanggal: e.tanggal,
      jam: e.jam || '',
      sumber: e.sumber || '',
      updatedAt: e.updated_at || e.updatedAt || null,
    })
  }
  const out = new Map()
  for (const [instansi, list] of groups) {
    const history = [...list].sort((a, b) => snapshotTime(a) - snapshotTime(b))
    const latest = history[history.length - 1]
    const lastT = snapshotTime(latest)
    const lastSubmit = [...history].reverse().find((h) => h.submit !== null && h.submit !== undefined) ?? null
    const rate = { pelamar: ratePerDay(history, 'pelamar'), submit: ratePerDay(history, 'submit') }
    const stat = {
      instansi,
      history,
      latest,
      pelamar: latest.pelamar,
      submit: lastSubmit?.submit ?? null,
      rate,
      now: {
        pelamar: project(latest.pelamar, rate.pelamar, lastT, nowT),
        submit: lastSubmit ? project(lastSubmit.submit, rate.submit, snapshotTime(lastSubmit), nowT) : null,
      },
      tutup: {
        pelamar: project(latest.pelamar, rate.pelamar, lastT, tutupT),
        submit: lastSubmit ? project(lastSubmit.submit, rate.submit, snapshotTime(lastSubmit), tutupT) : null,
      },
    }
    const keb = kebutuhanMap ? Number(kebutuhanMap.get(instansi) || 0) : null
    const bv = basisValue(stat, cfg.basis)
    stat.kebutuhan = keb
    stat.basisValue = bv.value
    stat.basisFallback = bv.fallback
    stat.rasio = keb && keb > 0 && bv.value !== null ? bv.value / keb : null
    out.set(instansi, stat)
  }
  return out
}

export function basisValue(st, basis = 'pelamar') {
  if (!st) return { value: null, fallback: false }
  switch (basis) {
    case 'submit':
      return { value: st.submit, fallback: false }
    case 'proyeksiPelamar':
      return st.tutup.pelamar !== null ? { value: st.tutup.pelamar, fallback: false } : { value: st.latest.pelamar, fallback: true }
    case 'proyeksiSubmit':
      return st.tutup.submit !== null ? { value: st.tutup.submit, fallback: false } : { value: st.submit, fallback: true }
    default:
      return { value: st.latest.pelamar, fallback: false }
  }
}
