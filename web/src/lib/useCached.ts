import { useEffect, useState } from 'react'

// Last value per key for this app session, so going back to a screen shows its data at once
// (no empty or zero state flashing) while a fresh copy loads in the background.
const cache = new Map<string, unknown>()

export function useCached<T>(key: string, load: () => Promise<T>, deps: unknown[]): T | undefined {
  const [value, setValue] = useState<T | undefined>(() => cache.get(key) as T | undefined)
  useEffect(() => {
    let live = true
    void load().then(
      (v) => {
        cache.set(key, v)
        // Only re-render when something changed, so a background refresh never redraws the screen.
        if (live) setValue((cur) => (cur !== undefined && JSON.stringify(cur) === JSON.stringify(v) ? cur : v))
      },
      () => {},
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ...deps])
  return value
}

export function clearCached() {
  cache.clear()
}

/** Put a value we just saved into the cache, so the next screen shows it without a stale copy first. */
export function primeCached<T>(key: string, value: T) {
  cache.set(key, value)
}
