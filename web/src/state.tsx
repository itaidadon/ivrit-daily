import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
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

export function AppStateProvider({ children, api = backend() }: { children: ReactNode; api?: Backend }) {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfileState] = useState<Profile | null>(null)

  const refresh = useCallback(async () => {
    const s = await api.getSession().catch(() => null)
    setSession(s)
    setProfileState(s ? await api.loadProfile().catch(() => null) : null)
    setReady(true)
  }, [api])

  useEffect(() => {
    void refresh()
    return api.onSessionChange(() => void refresh())
  }, [api, refresh])

  const setProfile = useCallback(
    async (p: Profile) => {
      setProfileState(p)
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
