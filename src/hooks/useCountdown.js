import { useEffect, useRef, useState } from 'react'

/**
 * Timer ujian mendukung dua mode:
 * - isTimed = true : hitung mundur berbasis timestamp (endsAt), otomatis panggil onExpire saat 0.
 * - isTimed = false: tanpa batas waktu (tidak pernah auto-submit), hanya menghitung waktu berjalan (elapsedSec).
 */
export function useExamTimer({
  isTimed = true,
  endsAt,
  baseElapsedSec = 0,
  startedLocalAt = null,
  sessionKey = '',
  onExpire,
}) {
  const startedRunRef = useRef(Date.now())
  const firedRef = useRef(false)
  const onExpireRef = useRef(onExpire)
  onExpireRef.current = onExpire

  const hasValidAnchor = Number.isFinite(Number(startedLocalAt)) && Number(startedLocalAt) > 0

  const [remainingSec, setRemainingSec] = useState(() =>
    isTimed && endsAt ? Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)) : 0
  )
  const [elapsedSec, setElapsedSec] = useState(() =>
    hasValidAnchor
      ? Math.max(Math.floor(baseElapsedSec || 0), Math.floor((Date.now() - Number(startedLocalAt)) / 1000))
      : Math.max(0, Math.floor(baseElapsedSec || 0))
  )

  useEffect(() => {
    startedRunRef.current = Date.now()
    firedRef.current = false
    const base = Math.max(0, Math.floor(baseElapsedSec || 0))
    const anchor = hasValidAnchor ? Number(startedLocalAt) : null

    const tick = () => {
      const now = Date.now()
      const nextElapsed = anchor
        ? Math.max(base, Math.floor((now - anchor) / 1000))
        : base + Math.max(0, Math.floor((now - startedRunRef.current) / 1000))
      setElapsedSec(nextElapsed)

      if (isTimed && endsAt) {
        const left = Math.max(0, Math.ceil((endsAt - now) / 1000))
        setRemainingSec(left)
        if (left <= 0 && !firedRef.current) {
          firedRef.current = true
          onExpireRef.current?.()
        }
      } else {
        setRemainingSec(0)
      }
    }

    tick()
    const id = setInterval(tick, 500)
    return () => clearInterval(id)
  }, [isTimed, endsAt, baseElapsedSec, startedLocalAt, hasValidAnchor, sessionKey])

  return { remainingSec, elapsedSec }
}

// Alias kompatibilitas
export function useCountdown(endsAt, onExpire) {
  const { remainingSec } = useExamTimer({ isTimed: Boolean(endsAt), endsAt, onExpire })
  return remainingSec
}
