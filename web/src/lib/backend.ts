// Data access. Two implementations behind one interface:
//  - SupabaseBackend: real accounts (Google / email), Postgres with row-level security.
//  - LocalBackend: demo mode, everything in localStorage (also used when Supabase isn't configured).
// Learning data is keyed by a random learner code, never by name or email.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export type NikudPref = 'auto' | 'on' | 'off'
export type ScriptPref = 'print' | 'cursive'
export type VoicePref = 'dalit' | 'itamar'

export interface Profile {
  learnerCode: string
  uiLang: string
  packId: 'he'
  level: number
  selfReading: number
  selfSpeaking: number
  selfWriting: number
  nikudPref: NikudPref
  scriptPref: ScriptPref
  voicePref: VoicePref
  speed: number
  dailyGoal: 1 | 3 | 5
  reminderTime: string | null
  timezone: string
  onboarded: boolean
}

export interface Session {
  kind: 'account' | 'demo'
  learnerCode: string
}

export interface Backend {
  readonly kind: 'supabase' | 'local'
  getSession(): Promise<Session | null>
  onSessionChange(cb: (s: Session | null) => void): () => void
  signInWithGoogle(): Promise<void>
  signInWithMagicLink(email: string): Promise<void>
  signInWithPassword(email: string, password: string): Promise<void>
  startDemo(): Promise<Session>
  signOut(): Promise<void>
  loadProfile(): Promise<Profile | null>
  saveProfile(p: Profile): Promise<void>
  exportData(): Promise<unknown>
  deleteAllData(): Promise<void>
}

export function defaultProfile(learnerCode: string, uiLang: string): Profile {
  return {
    learnerCode,
    uiLang,
    packId: 'he',
    level: 1,
    selfReading: 1,
    selfSpeaking: 1,
    selfWriting: 1,
    nikudPref: 'auto',
    scriptPref: 'print',
    voicePref: 'dalit',
    speed: 1,
    dailyGoal: 3,
    reminderTime: null,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    onboarded: false,
  }
}

// ---------- Local (demo) ----------

const LS_SESSION = 'ivrit.session'
const LS_PROFILE = 'ivrit.profile'

export class LocalBackend implements Backend {
  readonly kind = 'local' as const
  private listeners = new Set<(s: Session | null) => void>()
  private store: Storage
  constructor(store: Storage = localStorage) {
    this.store = store
  }

  private emit(s: Session | null) {
    this.listeners.forEach((cb) => cb(s))
  }
  async getSession() {
    const raw = this.store.getItem(LS_SESSION)
    return raw ? (JSON.parse(raw) as Session) : null
  }
  onSessionChange(cb: (s: Session | null) => void) {
    this.listeners.add(cb)
    return () => void this.listeners.delete(cb)
  }
  private unsupported(): never {
    throw new Error('Accounts are not configured in this build; use demo mode.')
  }
  async signInWithGoogle() {
    this.unsupported()
  }
  async signInWithMagicLink() {
    this.unsupported()
  }
  async signInWithPassword() {
    this.unsupported()
  }
  async startDemo() {
    const s: Session = { kind: 'demo', learnerCode: crypto.randomUUID() }
    this.store.setItem(LS_SESSION, JSON.stringify(s))
    this.emit(s)
    return s
  }
  async signOut() {
    this.store.removeItem(LS_SESSION)
    this.emit(null)
  }
  async loadProfile() {
    const raw = this.store.getItem(LS_PROFILE)
    return raw ? (JSON.parse(raw) as Profile) : null
  }
  async saveProfile(p: Profile) {
    this.store.setItem(LS_PROFILE, JSON.stringify(p))
  }
  async exportData() {
    return { profile: await this.loadProfile() }
  }
  async deleteAllData() {
    Object.keys(this.store)
      .filter((k) => k.startsWith('ivrit.') && k !== 'ivrit.uiLang')
      .forEach((k) => this.store.removeItem(k))
    this.emit(null)
  }
}

// ---------- Supabase ----------

type ProfileRow = {
  user_id: string
  ui_lang: string
  pack_id: string
  level: number
  self_reading: number
  self_speaking: number
  self_writing: number
  nikud_pref: NikudPref
  script_pref: ScriptPref
  voice_pref: VoicePref
  speed: number
  daily_goal: number
  reminder_time: string | null
  timezone: string
  onboarded: boolean
}

export const toRow = (p: Profile): ProfileRow => ({
  user_id: p.learnerCode,
  ui_lang: p.uiLang,
  pack_id: p.packId,
  level: p.level,
  self_reading: p.selfReading,
  self_speaking: p.selfSpeaking,
  self_writing: p.selfWriting,
  nikud_pref: p.nikudPref,
  script_pref: p.scriptPref,
  voice_pref: p.voicePref,
  speed: p.speed,
  daily_goal: p.dailyGoal,
  reminder_time: p.reminderTime,
  timezone: p.timezone,
  onboarded: p.onboarded,
})

export const fromRow = (r: ProfileRow): Profile => ({
  learnerCode: r.user_id,
  uiLang: r.ui_lang,
  packId: 'he',
  level: Number(r.level),
  selfReading: r.self_reading,
  selfSpeaking: r.self_speaking,
  selfWriting: r.self_writing,
  nikudPref: r.nikud_pref,
  scriptPref: r.script_pref,
  voicePref: r.voice_pref,
  speed: Number(r.speed),
  dailyGoal: (r.daily_goal as 1 | 3 | 5) ?? 3,
  reminderTime: r.reminder_time,
  timezone: r.timezone,
  onboarded: r.onboarded,
})

export class SupabaseBackend implements Backend {
  readonly kind = 'supabase' as const
  private local = new LocalBackend()
  private sb: SupabaseClient
  constructor(sb: SupabaseClient) {
    this.sb = sb
  }

  private async learnerCode(): Promise<string | null> {
    const { data } = await this.sb.auth.getSession()
    if (!data.session) return null
    // my_learner_code() is a security-definer function; the identity mapping table itself is not readable.
    const { data: code, error } = await this.sb.rpc('my_learner_code')
    if (error) throw error
    return code as string
  }

  async getSession(): Promise<Session | null> {
    const code = await this.learnerCode()
    if (code) return { kind: 'account', learnerCode: code }
    return this.local.getSession()
  }
  onSessionChange(cb: (s: Session | null) => void) {
    const { data } = this.sb.auth.onAuthStateChange(() => {
      void this.getSession().then(cb)
    })
    const off = this.local.onSessionChange(cb)
    return () => {
      data.subscription.unsubscribe()
      off()
    }
  }
  async signInWithGoogle() {
    const { error } = await this.sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) throw error
  }
  async signInWithMagicLink(email: string) {
    const { error } = await this.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })
    if (error) throw error
  }
  async signInWithPassword(email: string, password: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password })
    if (error) {
      // First time with a password: create the account.
      if (error.message.toLowerCase().includes('invalid login')) {
        const { error: e2 } = await this.sb.auth.signUp({ email, password })
        if (e2) throw e2
        return
      }
      throw error
    }
  }
  startDemo() {
    return this.local.startDemo()
  }
  async signOut() {
    await this.sb.auth.signOut({ scope: 'global' })
    await this.local.signOut()
  }
  private async isAccount() {
    return (await this.getSession())?.kind === 'account'
  }
  async loadProfile() {
    if (!(await this.isAccount())) return this.local.loadProfile()
    const { data, error } = await this.sb.from('profiles').select('*').maybeSingle()
    if (error) throw error
    return data ? fromRow(data as ProfileRow) : null
  }
  async saveProfile(p: Profile) {
    if (!(await this.isAccount())) return this.local.saveProfile(p)
    const { error } = await this.sb.from('profiles').upsert(toRow(p))
    if (error) throw error
  }
  async exportData() {
    if (!(await this.isAccount())) return this.local.exportData()
    const { data, error } = await this.sb.rpc('export_my_data')
    if (error) throw error
    return data
  }
  async deleteAllData() {
    if (!(await this.isAccount())) return this.local.deleteAllData()
    const { error } = await this.sb.functions.invoke('delete-account', { method: 'POST' })
    if (error) throw error
    await this.sb.auth.signOut({ scope: 'global' }).catch(() => {})
    await this.local.deleteAllData()
  }
}

// ---------- factory ----------

let instance: Backend | null = null
export function backend(): Backend {
  if (instance) return instance
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  instance = url && key ? new SupabaseBackend(createClient(url, key)) : new LocalBackend()
  return instance
}
export function setBackendForTests(b: Backend) {
  instance = b
}
