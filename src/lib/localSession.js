/**
 * Penyimpanan lokal ringan di browser:
 * 1. Sesi ujian aktif (agar saat refresh/putus sinyal, soal, jawaban, ragu-ragu & timer tidak hilang).
 * 2. Identitas aktif & daftar nama yang pernah masuk di perangkat ini.
 */

const SESSION_KEY = 'cpns-sim:session:v2'
const ACTIVE_USER_KEY = 'cpns-sim:activeUser:v2'
const RECENTS_KEY = 'cpns-sim:recentNames:v2'
const STAT_EXCLUDE_KEY = 'cpns-sim:statExclude:v1'

/**
 * ID ujian yang DIKECUALIKAN peserta dari statistik (opt-out), per profil.
 * Default kosong = semua ujian dihitung, jadi perilaku lama tidak berubah.
 */
export function loadStatExclusions(profileKey) {
  if (!profileKey) return []
  try {
    const map = JSON.parse(localStorage.getItem(STAT_EXCLUDE_KEY) || '{}')
    const arr = map?.[profileKey]
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

export function saveStatExclusions(profileKey, ids) {
  if (!profileKey) return
  try {
    const map = JSON.parse(localStorage.getItem(STAT_EXCLUDE_KEY) || '{}')
    map[profileKey] = [...new Set(ids)]
    localStorage.setItem(STAT_EXCLUDE_KEY, JSON.stringify(map))
  } catch {
    // ignore quota errors
  }
}

export function normalizeName(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

export function loadActiveUserKey() {
  try {
    return localStorage.getItem(ACTIVE_USER_KEY) || null
  } catch {
    return null
  }
}

export function saveActiveUserKey(key) {
  try {
    if (key) localStorage.setItem(ACTIVE_USER_KEY, key)
    else localStorage.removeItem(ACTIVE_USER_KEY)
  } catch {
    // ignore quota errors
  }
}

export function loadExamSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.items)) return null
    return parsed
  } catch {
    return null
  }
}

export function saveExamSession(session) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else localStorage.removeItem(SESSION_KEY)
  } catch (err) {
    console.error('[localSession] Gagal menyimpan sesi ujian:', err)
  }
}

export function loadRecentNames() {
  try {
    const raw = localStorage.getItem(RECENTS_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

export function rememberRecentProfile(profile) {
  if (!profile?.key) return loadRecentNames()
  const skd = (profile.attempts || []).filter((a) => a.type === 'SKD')
  const bestSkd = skd.length ? Math.max(...skd.map((a) => a.total)) : null
  const entry = {
    key: profile.key,
    name: profile.name,
    attemptCount: (profile.attempts || []).length,
    bestSkd,
    lastActiveAt: new Date().toISOString(),
  }
  const existing = loadRecentNames().filter((p) => p.key !== profile.key)
  const next = [entry, ...existing].slice(0, 12)
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
  return next
}

export function removeRecentProfile(key) {
  const next = loadRecentNames().filter((p) => p.key !== key)
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
  return next
}
