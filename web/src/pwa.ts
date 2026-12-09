// Service worker: a new deploy takes over as soon as it is downloaded and the page reloads once
// (autoUpdate), so phones never keep running an old build. We also look for a new deploy when the
// app comes back to the foreground and every 30 minutes.
import { registerSW } from 'virtual:pwa-register'

if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return
      const check = () => void reg.update().catch(() => {})
      setInterval(check, 30 * 60 * 1000)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
  })
}
