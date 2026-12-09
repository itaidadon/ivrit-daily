// Data access. Two implementations behind one interface:
//  - SupabaseBackend: real accounts (Google / email), Postgres with row-level security.
//  - LocalBackend: demo mode, everything in localStorage (also used when Supabase isn't configured).
// Learning data is keyed by a random learner code, never by name or email.

import { repairLemma } from './hebrew'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { VaultWord } from './vault'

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
  /** Supabase client for shared content (null in a local-only build). */
  readonly client: SupabaseClient | null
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
  listVault(): Promise<VaultWord[]>
  putVaultWord(w: VaultWord): Promise<void>
  removeVaultWord(lemma: string): Promise<void>
  /** Article ids marked read on a given date (YYYY-MM-DD). */
  readsOn(date: string): Promise<string[]>
  markRead(articleId: string, date: string): Promise<void>
  /** Dates (YYYY-MM-DD) with at least one finished article, for the streak. */
  readDates(): Promise<string[]>
  levelEvents(): Promise<LevelEvent[]>
  addLevelEvent(e: LevelEvent): Promise<void>
}

export interface LevelEvent {
  date: string
  articleId: string
  source: 'passive' | 'feedback'
  delta: number
  level: number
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
const LS_VAULT = 'ivrit.vault'
const LS_READS = 'ivrit.reads'
const LS_LEVEL = 'ivrit.levelEvents'

export class LocalBackend implements Backend {
  readonly kind = 'local' as const
  readonly client = null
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
    return { profile: await this.loadProfile(), vault: await this.listVault(), reads: this.json<Record<string, string[]>>(LS_READS, {}), levelEvents: await this.levelEvents() }
  }
  private json<T>(k: string, fallback: T): T {
    const raw = this.store.getItem(k)
    return raw ? (JSON.parse(raw) as T) : fallback
  }
  async listVault() {
    // Repair words saved while a lemma could be a bare prefix (שֶׁ for שֶׁהַמַּצָּב).
    return this.json<VaultWord[]>(LS_VAULT, []).map((w) => ({ ...w, lemma: repairLemma(w.lemma, w.surface) }))
  }
  async putVaultWord(w: VaultWord) {
    const all = (await this.listVault()).filter((x) => x.lemma !== w.lemma)
    this.store.setItem(LS_VAULT, JSON.stringify([w, ...all]))
  }
  async removeVaultWord(lemma: string) {
    this.store.setItem(LS_VAULT, JSON.stringify((await this.listVault()).filter((x) => x.lemma !== lemma)))
  }
  async readsOn(date: string) {
    return this.json<Record<string, string[]>>(LS_READS, {})[date] ?? []
  }
  async markRead(articleId: string, date: string) {
    const all = this.json<Record<string, string[]>>(LS_READS, {})
    all[date] = [...new Set([...(all[date] ?? []), articleId])]
    this.store.setItem(LS_READS, JSON.stringify(all))
  }
  async readDates() {
    const all = this.json<Record<string, string[]>>(LS_READS, {})
    return Object.keys(all).filter((d) => all[d].length).sort()
  }
  async levelEvents() {
    return this.json<LevelEvent[]>(LS_LEVEL, [])
  }
  async addLevelEvent(e: LevelEvent) {
    this.store.setItem(LS_LEVEL, JSON.stringify([...(await this.levelEvents()), e].slice(-500)))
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
  readonly client: SupabaseClient
  constructor(sb: SupabaseClient) {
    this.sb = sb
    this.client = sb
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
    const device = (await this.local.exportData()) as Record<string, unknown>
    return { ...(data as object), device: { vault: device.vault, reads: device.reads, levelEvents: device.levelEvents } }
  }
  // Until the pipeline writes articles and lemmas to Postgres (milestone 3), the vault and
  // read marks for seed articles live on the device, also for signed-in learners.
  listVault() {
    return this.local.listVault()
  }
  putVaultWord(w: VaultWord) {
    return this.local.putVaultWord(w)
  }
  removeVaultWord(lemma: string) {
    return this.local.removeVaultWord(lemma)
  }
  readsOn(date: string) {
    return this.local.readsOn(date)
  }
  markRead(articleId: string, date: string) {
    return this.local.markRead(articleId, date)
  }
  readDates() {
    return this.local.readDates()
  }
  levelEvents() {
    return this.local.levelEvents()
  }
  addLevelEvent(e: LevelEvent) {
    return this.local.addLevelEvent(e)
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
