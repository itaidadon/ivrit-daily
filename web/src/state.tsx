import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { clearPending, readPending } from './lib/onboarding'
import { clearCached } from './lib/useCached'
import { cleanNickname, getNickname, setNicknameLocal } from './lib/nickname'
import { backend, SYNCED_EVENT, type Backend, type Profile, type Session } from './lib/backend'

interface AppState {
  ready: boolean
  session: Session | null
  profile: Profile | null
  api: Backend
  setProfile: (p: Profile) => Promise<void>
  /** What the learner asked to be called ('' if not given). */
  nickname: string
  setNickname: (n: string) => void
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

// Last known session, so a slow or failed network check at app start never shows the signed-out screens.
const SESSION_CACHE = 'ivrit.sessionCache'
function cachedSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(SESSION_CACHE) ?? 'null') as Session | null
  } catch {
    return null
  }
}
function cacheSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(SESSION_CACHE, JSON.stringify(s))
    else localStorage.removeItem(SESSION_CACHE)
  } catch {
    /* only a fallback */
  }
}

/** What a returning learner saw last time, so the app can open straight on it while the network check runs. */
function startState() {
  const s = cachedSession()
  const p = s ? cachedProfile(s.learnerCode) : null
  return s && p?.onboarded ? { session: s, profile: p } : null
}

export function AppStateProvider({ children, api = backend() }: { children: ReactNode; api?: Backend }) {
  const [start] = useState(startState)
  const [ready, setReady] = useState(start !== null)
  const [session, setSession] = useState<Session | null>(start?.session ?? null)
  const [profile, setProfileState] = useState<Profile | null>(start?.profile ?? null)
  const [nickname, setNicknameState] = useState(() => getNickname())

  const seq = useRef(0)
  const lastCode = useRef<string | null>(start?.session.learnerCode ?? null)
  const refresh = useCallback(async () => {
    // Several refreshes can overlap (app start + auth events); only the latest one may set state.
    const mine = ++seq.current
    // Error (offline, token refresh failed) is not "signed out": keep the last known session.
    let sessionFailed = false
    const s = await retry(() => api.getSession()).catch(() => ((sessionFailed = true), cachedSession()))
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
      // Signed in at the end of onboarding: a new account takes the level, voice and answers chosen before sign-in.
      if (s.kind === 'account' && !failed) {
        // Kept until saved, so overlapping refreshes (app start + auth event) all see it.
        const pending = readPending(s.learnerCode)
        if (pending && !p) {
          p = pending
          await api.saveProfile(pending).then(() => clearPending(), () => {})
        } else if (pending) clearPending()
      }
    }
    // Nickname: the account's copy wins; a name given before signing up moves to the new account.
    let nick = getNickname()
    if (s?.kind === 'account' && api.loadNickname) {
      const remote = await api.loadNickname().catch(() => null)
      if (remote) nick = remote
      else if (nick) void api.saveNickname?.(nick).catch(() => {})
      setNicknameLocal(nick)
    }
    if (mine !== seq.current) return
    setNicknameState(nick)
    if (!sessionFailed) cacheSession(s)
    // Another learner (or signed out): screens must not show the previous learner's cached data.
    if ((s?.learnerCode ?? null) !== lastCode.current) clearCached()
    lastCode.current = s?.learnerCode ?? null
    // Same learner and same state as shown: keep the objects, so screens don't re-render or redirect.
    setSession((cur) => (cur && s && cur.kind === s.kind && cur.learnerCode === s.learnerCode ? cur : s))
    setProfileState((cur) => (cur && p && JSON.stringify(cur) === JSON.stringify(p) ? cur : p))
    if (p) cacheProfile(p)
    setReady(true)
    if (s?.kind === 'account') void api.sync?.()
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

  const setNickname = useCallback(
    (n: string) => {
      const c = cleanNickname(n)
      setNicknameLocal(c)
      setNicknameState(c)
      if (session?.kind === 'account' && c) void api.saveNickname?.(c).catch(() => {})
    },
    [api, session?.kind],
  )

  const value = useMemo(
    () => ({ ready, session, profile, api, setProfile, nickname, setNickname, refresh }),
    [ready, session, profile, api, setProfile, nickname, setNickname, refresh],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp outside provider')
  return v
}

/** Bumps when a sync brought in changes from another device, so pages can reload their learner data. */
export function useSyncTick() {
  const [n, setN] = useState(0)
  useEffect(() => {
    const on = () => setN((x) => x + 1)
    window.addEventListener(SYNCED_EVENT, on)
    return () => window.removeEventListener(SYNCED_EVENT, on)
  }, [])
  return n
}
