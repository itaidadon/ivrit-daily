// "Talk about it": the spoken tutor chat after an article. Pure helpers (gate + request) so they can be tested.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Timing } from './articles'

/** Learner turns per conversation (the tutor closes after about three questions). */
export const MAX_LEARNER_TURNS = 6
/** Free learners: one talk a day during their first FREE_DAYS days, then Plus only. */
export const FREE_DAYS = 7

const FIRST_SEEN = 'ivrit.firstSeen'
const TALK_DAYS = 'ivrit.talk.days'

export interface TutorTurn {
  reply_he: string
  reply_tr: string
  recast_he: string
  recast_note: string
  suggestion_he: string
  suggestion_tr: string
  used_words: string[]
  done: boolean
  /** base64 mp3, or null when the voice failed (the text still shows) */
  audio: string | null
  timings: Timing[]
}

export interface HistoryItem {
  role: 'tutor' | 'learner'
  he: string
}

export type Allowance = 'ok' | 'usedToday' | 'plusOnly'

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
}

/** May this learner start a talk today? */
export function talkAllowance(opts: { firstSeen: string; today: string; usedDays: string[]; isPlus: boolean }): Allowance {
  if (opts.isPlus) return 'ok'
  if (daysBetween(opts.firstSeen, opts.today) >= FREE_DAYS) return 'plusOnly'
  return opts.usedDays.includes(opts.today) ? 'usedToday' : 'ok'
}

/** The first day this device saw the learner (set once). */
export function firstSeen(today: string, store: Storage = localStorage): string {
  const v = store.getItem(FIRST_SEEN)
  if (v) return v
  store.setItem(FIRST_SEEN, today)
  return today
}

export function usedDays(store: Storage = localStorage): string[] {
  try {
    return JSON.parse(store.getItem(TALK_DAYS) ?? '[]') as string[]
  } catch {
    return []
  }
}

export function markUsed(today: string, store: Storage = localStorage) {
  const d = usedDays(store)
  if (!d.includes(today)) store.setItem(TALK_DAYS, JSON.stringify([...d, today].slice(-30)))
}

/** Plus does not exist yet: everyone is on the free tier. */
export const IS_PLUS = false

export function tutorClient(sb: SupabaseClient | null) {
  if (!sb) return null
  return async (body: {
    article?: { title: string; text: string }
    /** Aleph end-of-unit role-play (instead of an article): see lib/core.ts roleplayFor. */
    roleplay?: Roleplay
    level: number
    ui_lang: string
    voice: string
    due_words: string[]
    history: HistoryItem[]
  }): Promise<TutorTurn> => {
    const { data, error } = await sb.functions.invoke('tutor', { body })
    if (error) throw error
    return data as TutorTurn
  }
}

/** Talk about it opens once every article on Today has been read (then the learner picks one). */
export function talkUnlocked(todayIds: string[], readIds: string[]): boolean {
  return todayIds.length > 0 && todayIds.every((id) => readIds.includes(id))
}

export interface Roleplay {
  setting: string
  scene: string
  tutor_role: string
  learner_role: string
  tutor_gender: string
  learner_gender: string
  words: string[]
}

/** Learner answers in an Aleph role-play (the tutor closes after the third). */
export const ROLEPLAY_TURNS = 3
const ROLEPLAYS = 'ivrit.roleplay.done'

/** Units whose role-play this learner already did on this device (it is free, once per unit). */
export function roleplaysDone(store: Storage = localStorage): string[] {
  try {
    return JSON.parse(store.getItem(ROLEPLAYS) ?? '[]') as string[]
  } catch {
    return []
  }
}
export function markRoleplay(unit: string, store: Storage = localStorage) {
  const d = roleplaysDone(store)
  if (!d.includes(unit)) store.setItem(ROLEPLAYS, JSON.stringify([...d, unit]))
}
