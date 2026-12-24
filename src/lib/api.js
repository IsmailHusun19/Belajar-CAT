/**
 * Klien HTTP menuju Cloudflare Worker API (/api/*)
 * Otomatis menyertakan sinyal perangkat untuk penegakan blokir perangkat.
 */

import { getOrCreateDeviceId, getDeviceFingerprint } from './device.js'

async function request(url, options = {}) {
  const deviceId = getOrCreateDeviceId()
  const deviceFp = await getDeviceFingerprint()

  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'SiapCAT',
      ...(deviceId ? { 'X-Device-ID': deviceId } : {}),
      ...(deviceFp ? { 'X-Device-FP': deviceFp } : {}),
      ...(options.headers || {}),
    },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data?.error || `Permintaan gagal (${res.status})`)
    err.status = res.status
    err.data = data
    throw err
  }
  return data
}

export const api = {
  get: (url, opts) => request(url, { method: 'GET', ...(opts || {}) }),
  post: (url, body, opts) => request(url, { method: 'POST', body: JSON.stringify(body ?? {}), ...(opts || {}) }),
  put: (url, body, opts) => request(url, { method: 'PUT', body: JSON.stringify(body ?? {}), ...(opts || {}) }),
  patch: (url, body, opts) => request(url, { method: 'PATCH', body: JSON.stringify(body ?? {}), ...(opts || {}) }),
  delete: (url, opts) => request(url, { method: 'DELETE', ...(opts || {}) }),
}
