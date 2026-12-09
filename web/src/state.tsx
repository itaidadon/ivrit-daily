import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { backend, type Backend, type Profile, type Session } from './lib/backend'

interface AppState {
  ready: boolean
  session: Session | null
  profile: Profile | null
  api: Backend
  setProfile: (p: Profile) => Promise<void>
  refresh: () => Promise<void>
}

const Ctx = createContext<AppState | null>(null)

async function retry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn()
    } catch (e) {
      if (i >= tries) throw e
      await new Promise((r) => setTimeout(r, 400 * i))
    }
  }
}

const PROFILE_CACHE = 'ivrit.profileCache'
function cachedProfile(learnerCode: string): Profile | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_CACHE) ?? 'null') as Profile | null
    return p?.learnerCode === learnerCode ? p : null
  } catch {
    return null
  }
}
function cacheProfile(p: Profile) {
  try {
    localStorage.setItem(PROFILE_CACHE, JSON.stringify(p))
  } catch {
    /* storage full or blocked: the cache is only a fallback */
  }
}

export function AppStateProvider({ children, api = backend() }: { children: ReactNode; api?: Backend }) {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfileState] = useState<Profile | null>(null)

  const seq = useRef(0)
  const refresh = useCallback(async () => {
    // Several refreshes can overlap (app start + auth events); only the latest one may set state.
    const mine = ++seq.current
    const s = await retry(() => api.getSession()).catch(() => null)
    let p: Profile | null = null
    let failed = false
    if (s) {
      try {
        p = await retry(() => api.loadProfile())
      } catch {
        failed = true
      }
      // A network hiccup must never send a returning learner back to onboarding: use the last known profile.
      if (failed || !p) p = cachedProfile(s.learnerCode) ?? p
    }
    if (mine !== seq.current) return
    setSession(s)
    setProfileState(p)
    if (p) cacheProfile(p)
    setReady(true)
  }, [api])

  useEffect(() => {
    void refresh()
    return api.onSessionChange(() => void refresh())
  }, [api, refresh])

  const setProfile = useCallback(
    async (p: Profile) => {
      setProfileState(p)
      cacheProfile(p)
      await api.saveProfile(p)
    },
    [api],
  )

  const value = useMemo(() => ({ ready, session, profile, api, setProfile, refresh }), [ready, session, profile, api, setProfile, refresh])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp outside provider')
  return v
}
