/**
 * Utilitas pengacakan (Fisher-Yates) dan helper ringan.
 */

export function shuffle(arr) {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

/**
 * Mendukung 3 format gambar soal/opsi:
 * 1. String SVG mentah (<svg ...>...</svg>) -> diubah ke data URI SVG
 * 2. Data URI base64 (data:image/png;base64,..., jpeg, webp, svg+xml) -> dipakai langsung
 * 3. URL gambar (https://... atau /...) -> dipakai langsung
 */
export function resolveImageSrc(img) {
  if (!img || typeof img !== 'string') return null
  const trimmed = img.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed
  }
  if (trimmed.startsWith('<svg')) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(trimmed)}`
  }
  return null
}

// Alias kompatibilitas
export const svgToDataUri = resolveImageSrc

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return [h, m, sec].map((v) => String(v).padStart(2, '0')).join(':')
}

export function formatDurationHuman(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0))
  const m = Math.floor(s / 60)
  const sec = s % 60
  if (m === 0) return `${sec} detik`
  return `${m} menit ${sec} dtk`
}

export function formatDateShort(iso) {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}
