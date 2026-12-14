// Data access. Two implementations behind one interface:
//  - SupabaseBackend: real accounts (Google / email), Postgres with row-level security.
//  - LocalBackend: demo mode, everything in localStorage (also used when Supabase isn't configured).
// Learning data is keyed by a random learner code, never by name or email.

import { repairLemma } from './hebrew'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { VaultWord } from './vault'
import { newerTrack, TRACK_KEY, type TrackState } from './track'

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
  /** Onboarding answers: why they learn (one goal) and what has been hard (any number). */
  learningGoal?: string | null
  pains?: string[]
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
  signUpWithPassword(email: string, password: string): Promise<void>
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
  /** Progress in the Aleph starter track (null if the learner never started it). */
  getTrack(): Promise<TrackState | null>
  saveTrack(s: TrackState): Promise<void>
  /** Push device changes and pull other devices' changes (accounts only; no-op offline or in demo). */
  sync?(): Promise<void>
  /** Nickname kept with the sign-in account (identity side), never in learning data. Accounts only. */
  loadNickname?(): Promise<string | null>
  saveNickname?(nickname: string): Promise<void>
}

/** One synced learner item (vault word, read mark, level event or starter-track progress). */
export interface SyncItem {
  kind: 'vault' | 'read' | 'level' | 'track'
  key: string
  data: unknown
  deleted?: boolean
  updated_at: string
}

/** Fired on window after a sync brought in changes from another device. */
export const SYNCED_EVENT = 'ivrit:synced'

export interface LevelEvent {
  /** ISO time of the event; also its sync key (older events without it get one derived from their position). */
  at?: string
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
    learningGoal: null,
    pains: [],
  }
}

// ---------- Local (demo) ----------

const LS_SESSION = 'ivrit.session'
const LS_PROFILE = 'ivrit.profile'
const LS_VAULT = 'ivrit.vault'
const LS_READS = 'ivrit.reads'
const LS_LEVEL = 'ivrit.levelEvents'
const LS_TRACK = 'ivrit.track'
const LS_OUTBOX = 'ivrit.sync.outbox'
const LS_LAST_PULL = 'ivrit.sync.lastPull'
const LS_SYNC_OWNER = 'ivrit.sync.owner'
const LS_CODE_CACHE = 'ivrit.learnerCodeCache'
/** Device-only learner data: cleared when another learner signs in on this device. */
export const LEARNER_KEYS = [LS_VAULT, LS_READS, LS_LEVEL, LS_TRACK]
const levelKey = (e: LevelEvent, i: number) => e.at ?? `${e.date}|${e.articleId}|${e.source}|${i}`

export class LocalBackend implements Backend {
  readonly kind = 'local' as const
  readonly client = null
  /** Called for every local change to learner data (the synced backend queues it for the server). */
  onChange: ((item: SyncItem) => void) | null = null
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
  async signUpWithPassword() {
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
    return { nickname: this.store.getItem('ivrit.nickname'), profile: await this.loadProfile(), vault: await this.listVault(), reads: this.json<Record<string, string[]>>(LS_READS, {}), levelEvents: await this.levelEvents(), track: await this.getTrack() }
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
    const word = { ...w, updatedAt: new Date().toISOString() }
    const all = (await this.listVault()).filter((x) => x.lemma !== w.lemma)
    this.store.setItem(LS_VAULT, JSON.stringify([word, ...all]))
    this.onChange?.({ kind: 'vault', key: word.lemma, data: word, updated_at: word.updatedAt })
  }
  async removeVaultWord(lemma: string) {
    this.store.setItem(LS_VAULT, JSON.stringify((await this.listVault()).filter((x) => x.lemma !== lemma)))
    this.onChange?.({ kind: 'vault', key: lemma, data: { lemma }, deleted: true, updated_at: new Date().toISOString() })
  }
  async readsOn(date: string) {
    return this.json<Record<string, string[]>>(LS_READS, {})[date] ?? []
  }
  async markRead(articleId: string, date: string) {
    const all = this.json<Record<string, string[]>>(LS_READS, {})
    all[date] = [...new Set([...(all[date] ?? []), articleId])]
    this.store.setItem(LS_READS, JSON.stringify(all))
    this.onChange?.({ kind: 'read', key: `${date}|${articleId}`, data: { date, articleId }, updated_at: new Date().toISOString() })
  }
  async readDates() {
    const all = this.json<Record<string, string[]>>(LS_READS, {})
    return Object.keys(all).filter((d) => all[d].length).sort()
  }
  async levelEvents() {
    return this.json<LevelEvent[]>(LS_LEVEL, [])
  }
  async addLevelEvent(e: LevelEvent) {
    const ev = { ...e, at: e.at ?? new Date().toISOString() }
    this.store.setItem(LS_LEVEL, JSON.stringify([...(await this.levelEvents()), ev].slice(-500)))
    this.onChange?.({ kind: 'level', key: ev.at, data: ev, updated_at: ev.at })
  }
  async getTrack() {
    return this.json<TrackState | null>(LS_TRACK, null)
  }
  async saveTrack(s: TrackState) {
    this.store.setItem(LS_TRACK, JSON.stringify(s))
    this.onChange?.({ kind: 'track', key: TRACK_KEY, data: s, updated_at: s.updatedAt })
  }

  /** Every learner item on this device, as sync items (first sync of an account adopts them). */
  async allItems(): Promise<SyncItem[]> {
    const now = new Date().toISOString()
    const vault = (await this.listVault()).map((w): SyncItem => ({ kind: 'vault', key: w.lemma, data: w, updated_at: w.updatedAt ?? now }))
    const reads = Object.entries(this.json<Record<string, string[]>>(LS_READS, {})).flatMap(([date, ids]) =>
      ids.map((articleId): SyncItem => ({ kind: 'read', key: `${date}|${articleId}`, data: { date, articleId }, updated_at: now })),
    )
    const levels = (await this.levelEvents()).map((e, i): SyncItem => ({ kind: 'level', key: levelKey(e, i), data: e, updated_at: e.at ?? now }))
    const track = await this.getTrack()
    const tracks = track ? [{ kind: 'track', key: TRACK_KEY, data: track, updated_at: track.updatedAt } as SyncItem] : []
    return [...vault, ...reads, ...levels, ...tracks]
  }

  /** Merge items from the server; the newer copy of a vault word wins. Returns whether anything changed. */
  applyRemote(items: SyncItem[]): boolean {
    let changed = false
    const vault = this.json<VaultWord[]>(LS_VAULT, [])
    const byLemma = new Map(vault.map((w) => [w.lemma, w]))
    const reads = this.json<Record<string, string[]>>(LS_READS, {})
    const levels = this.json<LevelEvent[]>(LS_LEVEL, [])
    const levelKeys = new Set(levels.map(levelKey))
    let track = this.json<TrackState | null>(LS_TRACK, null)
    for (const it of items) {
      if (it.kind === 'track') {
        const remote = { ...(it.data as TrackState), updatedAt: it.updated_at }
        if (!it.deleted && newerTrack(track, remote) === remote && remote !== track) {
          track = remote
          this.store.setItem(LS_TRACK, JSON.stringify(track))
          changed = true
        }
      } else if (it.kind === 'vault') {
        const local = byLemma.get(it.key)
        if (local?.updatedAt && local.updatedAt >= it.updated_at) continue
        if (it.deleted) {
          if (local) (byLemma.delete(it.key), (changed = true))
        } else {
          byLemma.set(it.key, { ...(it.data as VaultWord), updatedAt: it.updated_at })
          changed = true
        }
      } else if (it.kind === 'read') {
        const { date, articleId } = it.data as { date: string; articleId: string }
        if (!(reads[date] ?? []).includes(articleId)) {
          reads[date] = [...(reads[date] ?? []), articleId]
          changed = true
        }
      } else if (!levelKeys.has(it.key)) {
        levels.push(it.data as LevelEvent)
        levelKeys.add(it.key)
        changed = true
      }
    }
    if (changed) {
      this.store.setItem(LS_VAULT, JSON.stringify([...byLemma.values()]))
      this.store.setItem(LS_READS, JSON.stringify(reads))
      levels.sort((a, b) => (a.at ?? a.date).localeCompare(b.at ?? b.date))
      this.store.setItem(LS_LEVEL, JSON.stringify(levels.slice(-500)))
    }
    return changed
  }

  clearLearnerData() {
    LEARNER_KEYS.forEach((k) => this.store.removeItem(k))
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
  learning_goal?: string | null
  pains?: string[] | null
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
  learning_goal: p.learningGoal ?? null,
  pains: p.pains ?? [],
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
  learningGoal: r.learning_goal ?? null,
  pains: r.pains ?? [],
})

export class SupabaseBackend implements Backend {
  readonly kind = 'supabase' as const
  private local = new LocalBackend()
  private sb: SupabaseClient
  readonly client: SupabaseClient
  constructor(sb: SupabaseClient) {
    this.sb = sb
    this.client = sb
    // Local-first: every change is saved on the device at once, queued, and pushed when online.
    this.local.onChange = (item) => {
      const box = this.outbox()
      box[`${item.kind}:${item.key}`] = item
      localStorage.setItem(LS_OUTBOX, JSON.stringify(box))
      this.scheduleSync()
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => void this.sync())
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void this.sync())
    }
  }

  private outbox(): Record<string, SyncItem> {
    try {
      return JSON.parse(localStorage.getItem(LS_OUTBOX) ?? '{}') as Record<string, SyncItem>
    } catch {
      return {}
    }
  }
  private timer: ReturnType<typeof setTimeout> | null = null
  private scheduleSync() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.sync(), 1500)
  }
  private running: Promise<void> | null = null
  sync(): Promise<void> {
    // one sync at a time; callers during a sync share it
    this.running ??= this.doSync().finally(() => (this.running = null))
    return this.running
  }
  private async doSync() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    const s = await this.getSession().catch(() => null)
    if (s?.kind !== 'account') return
    // Another learner used this device before: their device copy must not leak into this account.
    const owner = localStorage.getItem(LS_SYNC_OWNER)
    if (owner && owner !== s.learnerCode) {
      this.local.clearLearnerData()
      localStorage.removeItem(LS_OUTBOX)
      localStorage.removeItem(LS_LAST_PULL)
    }
    if (owner !== s.learnerCode) {
      // First sync of this account on this device: adopt what's here (e.g. words saved before signing in).
      const box = this.outbox()
      for (const it of await this.local.allItems()) box[`${it.kind}:${it.key}`] ??= it
      localStorage.setItem(LS_OUTBOX, JSON.stringify(box))
      localStorage.setItem(LS_SYNC_OWNER, s.learnerCode)
    }
    // push
    const box = this.outbox()
    const items = Object.values(box)
    for (let i = 0; i < items.length; i += 200) {
      const chunk = items.slice(i, i + 200)
      const { error } = await this.sb.rpc('sync_learner_items', { items: chunk })
      if (error) return // keep the outbox; try again later
      const now = this.outbox()
      for (const it of chunk) if (now[`${it.kind}:${it.key}`]?.updated_at === it.updated_at) delete now[`${it.kind}:${it.key}`]
      localStorage.setItem(LS_OUTBOX, JSON.stringify(now))
    }
    // pull everything the server got since our last pull (server clock, so device clocks don't matter)
    let since = localStorage.getItem(LS_LAST_PULL) ?? '1970-01-01T00:00:00Z'
    let changed = false
    for (;;) {
      const { data, error } = await this.sb
        .from('learner_items')
        .select('kind, key, data, deleted, updated_at, synced_at')
        .gt('synced_at', since)
        .order('synced_at')
        .limit(1000)
      if (error || !data) break
      const pending = this.outbox()
      // a local change not yet pushed wins over what the server has
      changed = this.local.applyRemote((data as (SyncItem & { synced_at: string })[]).filter((r) => !pending[`${r.kind}:${r.key}`])) || changed
      if (data.length) since = (data[data.length - 1] as { synced_at: string }).synced_at
      localStorage.setItem(LS_LAST_PULL, since)
      if (data.length < 1000) break
    }
    if (changed && typeof window !== 'undefined') window.dispatchEvent(new Event(SYNCED_EVENT))
  }

  private async learnerCode(): Promise<string | null> {
    const { data, error: authError } = await this.sb.auth.getSession()
    // A failed token refresh (offline, slow network) is an error, not "signed out": the caller keeps the last session.
    if (authError) throw authError
    if (!data.session) return null
    // The learner code never changes for an auth user, so it is cached: app start needs no round trip.
    const uid = data.session.user.id
    try {
      const c = JSON.parse(localStorage.getItem(LS_CODE_CACHE) ?? 'null') as { uid: string; code: string } | null
      if (c?.uid === uid && c.code) return c.code
    } catch {
      /* bad cache: ask the server */
    }
    // my_learner_code() is a security-definer function; the identity mapping table itself is not readable.
    const { data: code, error } = await this.sb.rpc('my_learner_code')
    if (error) throw error
    if (code) localStorage.setItem(LS_CODE_CACHE, JSON.stringify({ uid, code }))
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
    if (error) throw error
  }
  async signUpWithPassword(email: string, password: string) {
    const { data, error } = await this.sb.auth.signUp({ email, password })
    if (error) throw error
    // No session: Supabase wants the email confirmed first (or, with confirmation on, the email already has an account).
    if (!data.session) throw Object.assign(new Error('confirm email is on'), { code: 'confirm_required' })
  }
  startDemo() {
    return this.local.startDemo()
  }
  async loadNickname() {
    const { data } = await this.sb.auth.getUser()
    const n = data.user?.user_metadata?.nickname
    return typeof n === 'string' && n ? n : null
  }
  async saveNickname(nickname: string) {
    const { error } = await this.sb.auth.updateUser({ data: { nickname } })
    if (error) throw error
  }
  async signOut() {
    await this.sync().catch(() => {})
    // The account's nickname stays with the account, not on a shared device.
    if (await this.isAccount()) localStorage.removeItem('ivrit.nickname')
    await this.sb.auth.signOut({ scope: 'global' })
    await this.local.signOut()
    // The account's copy is on the server; the device copy goes with the session (unless changes couldn't be pushed yet).
    if (!Object.keys(this.outbox()).length) {
      this.local.clearLearnerData()
      ;[LS_SYNC_OWNER, LS_LAST_PULL].forEach((k) => localStorage.removeItem(k))
    }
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
    let { error } = await this.sb.from('profiles').upsert(toRow(p))
    // Before migration 20261211000000_profile_motivation is applied, save without the onboarding answers.
    if (error && /learning_goal|pains/.test(error.message)) {
      const { learning_goal: _g, pains: _p, ...row } = toRow(p)
      ;({ error } = await this.sb.from('profiles').upsert(row))
    }
    if (error) throw error
  }
  async exportData() {
    if (!(await this.isAccount())) return this.local.exportData()
    await this.sync().catch(() => {})
    const { data, error } = await this.sb.rpc('export_my_data')
    if (error) throw error
    // until the server holds learner_items (or while some are still unsynced), include this device's copy
    const out = (data ?? {}) as Record<string, unknown>
    if (!out.learner_items || Object.keys(this.outbox()).length) out.on_this_device = await this.local.exportData()
    return out
  }
  // Learner data is local-first (works offline) and synced to learner_items when online.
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
  async getTrack() {
    return this.local.getTrack()
  }
  async saveTrack(s: TrackState) {
    return this.local.saveTrack(s)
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
