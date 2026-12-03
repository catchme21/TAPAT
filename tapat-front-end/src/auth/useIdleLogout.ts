import { useEffect, useRef } from 'react'

export const IDLE_MS = 15 * 60 * 1000

// Signs the user out after IDLE_MS without mouse, keyboard, scroll or touch activity.
export function useIdleLogout(active: boolean, onTimeout: () => void) {
  const callback = useRef(onTimeout)
  useEffect(() => {
    callback.current = onTimeout
  })

  useEffect(() => {
    if (!active) return
    let last = Date.now()
    const reset = () => {
      last = Date.now()
    }
    const check = () => {
      if (Date.now() - last >= IDLE_MS) callback.current()
    }
    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(check, 15000)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      events.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [active])
}
