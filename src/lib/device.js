/**
 * Identifikasi perangkat berlapis untuk fitur blokir perangkat oleh Admin:
 * 1. Device ID lokal (UUID persisten di localStorage)
 * 2. Cross-browser hardware fingerprint (GPU WebGL + layar + CPU + zona waktu -> SHA-256)
 *    sehingga tetap terdeteksi meski berpindah browser atau mode Incognito di perangkat sama.
 */

const DEV_ID_KEY = 'cpns-sim:dev-id:v1'
let cachedFpPromise = null

export function getOrCreateDeviceId() {
  try {
    let id = localStorage.getItem(DEV_ID_KEY)
    if (!id) {
      const rand = crypto.randomUUID
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
      id = `dev_${rand}`
      localStorage.setItem(DEV_ID_KEY, id)
    }
    return id
  } catch {
    return ''
  }
}

function getWebGLSignature() {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
    if (!gl) return 'no-webgl'
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR)
    const renderer = ext
      ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER)
    return `${vendor}|${renderer}`
  } catch {
    return 'webgl-err'
  }
}

async function computeHardwareFingerprint() {
  const parts = [
    getWebGLSignature(),
    `${window.screen?.width || 0}x${window.screen?.height || 0}x${window.screen?.colorDepth || 0}`,
    String(Math.round((window.devicePixelRatio || 1) * 100)),
    String(navigator.hardwareConcurrency || 0),
    String(navigator.deviceMemory || 0),
    String(navigator.maxTouchPoints || 0),
    Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    navigator.platform || '',
  ]
  const raw = parts.join('::')

  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40)
  } catch {
    // Fallback hash ringan bila non-secure context
    let h = 2166136261
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    return `fp_${(h >>> 0).toString(16)}`
  }
}

export function getDeviceFingerprint() {
  if (!cachedFpPromise) {
    cachedFpPromise = computeHardwareFingerprint()
  }
  return cachedFpPromise
}
