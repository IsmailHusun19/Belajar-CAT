export const norm = (s) => String(s ?? '').trim().toUpperCase().replace(/\s+/g, ' ')

export function toNum(v) {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : null
}

/**
 * Pecah teks kualifikasi pendidikan menjadi item-item.
 * Pemisah `|` atau `/` hanya dihitung di luar tanda kurung (sama seperti SSCASN).
 */
export function splitPendidikan(text) {
  const out = []
  let depth = 0
  let cur = ''
  for (const ch of String(text ?? '')) {
    if (ch === '(') depth++
    else if (ch === ')') depth = Math.max(0, depth - 1)
    if ((ch === '|' || ch === '/') && depth === 0) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out.map((s) => s.trim()).filter(Boolean)
}

export function jenjangJurusan(item) {
  const t = norm(item)
  const i = t.indexOf(' ')
  return i === -1 ? { jenjang: t, jurusan: '' } : { jenjang: t.slice(0, i), jurusan: t.slice(i + 1).trim() }
}

export function jenjangOf(item) {
  return jenjangJurusan(item).jenjang
}

/**
 * Sanitasi HTML persyaratan (tahan nested-tag bypass seperti <scr<script>ipt>):
 * 1. Escape seluruh HTML menjadi entitas aman terlebih dahulu.
 * 2. Pulihkan HANYA tag format teks sederhana tanpa atribut apapun.
 */
const ALLOWED_RE = /&lt;(\/?)(b|strong|i|em|u|br|p|ul|ol|li)(?:\s*\/)?&gt;/gi
export function safeHtml(s) {
  const escaped = String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
  return escaped
    .replace(ALLOWED_RE, (_, slash, tag) => `<${slash}${tag.toLowerCase()}>`)
    .replace(/\r?\n/g, '<br>')
}

const nf = new Intl.NumberFormat('id-ID')
export const fmtNum = (n) => (n === null || n === undefined ? '-' : nf.format(n))

export function fmtRupiah(n) {
  return n === null || n === undefined ? '-' : `Rp ${nf.format(n)}`
}

export function fmtGaji(min, max) {
  if (!min && !max) return '-'
  if (min && max && min !== max) return `${fmtRupiah(min)} – ${fmtRupiah(max)}`
  return fmtRupiah(min || max)
}

export function fmtGajiShort(n) {
  if (!n) return '-'
  if (n >= 1e6) return `Rp ${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
  return fmtRupiah(n)
}

export function fmtUsia(min, max) {
  if (min == null && max == null) return '-'
  if (min != null && max != null) return `${min} – ${max} tahun`
  return min != null ? `min. ${min} tahun` : `maks. ${max} tahun`
}

export function fmtDate(d) {
  if (!d) return '-'
  try {
    return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d))
  } catch {
    return String(d)
  }
}

export function fmtDateOnly(d) {
  if (!d) return '-'
  try {
    return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date(`${d}T00:00:00`))
  } catch {
    return String(d)
  }
}

export function fmtRasio(rasio) {
  if (rasio === null || rasio === undefined || !Number.isFinite(Number(rasio))) return '-'
  const x = Number(rasio)
  return `1 : ${x < 10 ? x.toLocaleString('id-ID', { maximumFractionDigits: 1 }) : Math.round(x).toLocaleString('id-ID')}`
}

/**
 * Terjemahkan angka rasio pelamar/kuota menjadi kategori Ringan / Sedang / Ketat + persentase peluang.
 * Contoh: rasio 6.7 -> peluang 15% -> { short: 'Sedang', pctLabel: '15%', compact: 'Sedang · 15%', tone: 'cyan', desc: 'Persaingan Sedang · Peluang ±15%' }
 */
export function getPersainganInfo(rasio) {
  if (rasio === null || rasio === undefined || !Number.isFinite(Number(rasio))) return null
  const x = Number(rasio)
  const rawPct = x <= 0 ? 100 : Math.min(100, (1 / x) * 100)
  const pctLabel =
    rawPct >= 99.5
      ? '100%'
      : rawPct >= 10
        ? `${Math.round(rawPct)}%`
        : rawPct >= 1
          ? `${rawPct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`
          : rawPct >= 0.1
            ? `${rawPct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`
            : '< 0,1%'

  if (x <= 5) {
    return {
      short: 'Ringan',
      pctLabel,
      compact: `Ringan · ${pctLabel}`,
      tone: 'ok',
      desc: `Persaingan Ringan · Peluang ${pctLabel}`,
    }
  }
  if (x <= 20) {
    return {
      short: 'Sedang',
      pctLabel,
      compact: `Sedang · ${pctLabel}`,
      tone: 'cyan',
      desc: `Persaingan Sedang · Peluang ${pctLabel}`,
    }
  }
  return {
    short: 'Ketat',
    pctLabel,
    compact: `Ketat · ${pctLabel}`,
    tone: x > 50 ? 'bad' : 'warn',
    desc: `Persaingan Ketat · Peluang ${pctLabel}`,
  }
}

export const collator = new Intl.Collator('id', { sensitivity: 'base', numeric: true })

export function parseSearchQuery(q) {
  const include = []
  const exclude = []
  const re = /(-?)"([^"]+)"|(-?)(\S+)/g
  let m
  while ((m = re.exec(String(q || '').toLowerCase()))) {
    const neg = m[1] || m[3]
    const term = (m[2] ?? m[4] ?? '').trim()
    if (!term || term === '-') continue
    ;(neg ? exclude : include).push(term)
  }
  return { include, exclude }
}
