// First-run flow (blueprint: "Ivrit Daily: Onboarding Redesign Blueprint", 2026-12-10).
// Questions first, then a taste of the real reader, then sign-in at the end ("Save your progress").
import type { Profile } from './backend'

export const GOALS = ['live', 'family', 'travel', 'news', 'roots', 'class', 'fun'] as const
export type Goal = (typeof GOALS)[number]
export const GOAL_EMOJI: Record<Goal, string> = { live: '🏡', family: '💬', travel: '✈️', news: '📰', roots: '🕎', class: '🎓', fun: '✨' }

export const PAINS = ['boring', 'nikud', 'forget', 'speak', 'news', 'time', 'tourist'] as const
export type Pain = (typeof PAINS)[number]
export const PAIN_EMOJI: Record<Pain, string> = { boring: '😴', nikud: '🔤', forget: '🧠', speak: '🗣️', news: '📰', time: '⏰', tourist: '🧳' }

/** "How we help": answers to the learner's own picks (up to 3), or a default set when they picked none. */
export function helpFor(pains: Pain[]): Pain[] {
  const picked = PAINS.filter((p) => pains.includes(p))
  return (picked.length ? picked : (['boring', 'forget', 'news'] as Pain[])).slice(0, 3)
}

export type Step = 'name' | 'why' | 'pains' | 'help' | 'self' | 'letters' | 'processing' | 'try' | 'result' | 'save'

export interface FlowOptions {
  /** "I'm completely new to Hebrew": no calibration read, the result is Level 0 and the Aleph track. */
  newbie?: boolean
  /** Reading answered "I'm learning the letters": ask whether they can read the letters yet. */
  askLetters?: boolean
}

/** The save step only shows to someone trying the app without an account, in a build that has accounts. */
export function stepsFor(canSaveToAccount: boolean, o: FlowOptions = {}): Step[] {
  const head: Step[] = ['name', 'why', 'pains', 'help', 'self']
  const mid: Step[] = o.newbie ? [] : [...(o.askLetters ? (['letters'] as Step[]) : []), 'processing', 'try']
  const s: Step[] = [...head, ...mid, 'result']
  return canSaveToAccount ? [...s, 'save'] : s
}

/** Words the demo asks the learner to save. */
export const DEMO_SAVE_TARGET = 3

// A sign-in link leaves the app, so the onboarding result waits on the device until the account exists.
export const PENDING_KEY = 'ivrit.pendingProfile'

export function storePending(p: Profile, store: Storage = localStorage) {
  try {
    store.setItem(PENDING_KEY, JSON.stringify({ ...p, onboarded: true }))
  } catch {
    /* storage blocked: the learner just onboards again after signing in */
  }
}

export function clearPending(store: Storage = localStorage) {
  store.removeItem(PENDING_KEY)
}

/** The onboarding result waiting for a newly signed-in account, re-keyed to the account's learner code. */
export function readPending(learnerCode: string, store: Storage = localStorage): Profile | null {
  const raw = store.getItem(PENDING_KEY)
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as Profile
    return p.onboarded ? { ...p, learnerCode } : null
  } catch {
    return null
  }
}
