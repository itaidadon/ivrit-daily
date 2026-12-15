// Progress through Aleph, the free starter track (spec: "Starter track for complete beginners (Aleph)").
// Stored local-first like the vault and synced as one learner item (kind 'track', key 'aleph').
import { ALEPH_LESSONS, CORE_UNITS, type AlephLesson } from '../content/aleph'

export interface TrackState {
  startedAt: string
  /** Ids of finished lessons (L1..L12) and units (U1..U15). */
  done: string[]
  /** Passed the letter check at the start: the letter lessons count as done. */
  skipLetters: boolean
  /** Set when the graduation check is passed; the learner then reads level 1.0 articles. */
  graduatedAt: string | null
  updatedAt: string
}

export const TRACK_KEY = 'aleph'
/** Read marks for finished lessons use this prefix, so lessons count toward the streak but not as articles. */
export const LESSON_READ_PREFIX = 'aleph-'
export const isLessonRead = (id: string) => id.startsWith(LESSON_READ_PREFIX)

export function startTrack(now: Date, skipLetters = false): TrackState {
  const at = now.toISOString()
  return { startedAt: at, done: [], skipLetters, graduatedAt: null, updatedAt: at }
}

/** The bare letter: שׂ and שׁ are both ש. */
const baseLetter = (ch: string) => ch.replace(/[\u0591-\u05c7]/g, '')

export const inTrack = (s: TrackState | null | undefined): s is TrackState => !!s && !s.graduatedAt

export function lessonById(id: string): AlephLesson | undefined {
  return ALEPH_LESSONS.find((l) => l.id === id)
}

export function isDone(s: TrackState, l: AlephLesson): boolean {
  return s.done.includes(l.id) || (s.skipLetters && l.phase === 1)
}

/** The next lesson to do, in order; null once every lesson is done. */
export function nextLesson(s: TrackState): AlephLesson | null {
  return ALEPH_LESSONS.find((l) => !isDone(s, l)) ?? null
}

/** A lesson can be opened when it has content and every lesson before it is done (or it is done itself). */
/** A lesson has content once its steps (phase 1) or its words and scene (phase 2) are written. */
export const hasContent = (l: AlephLesson) => l.steps.length > 0 || !!l.core

export function canOpen(s: TrackState, l: AlephLesson): boolean {
  if (!hasContent(l)) return false
  if (isDone(s, l)) return true
  return nextLesson(s)?.id === l.id
}

export function completeLesson(s: TrackState, id: string, now: Date): TrackState {
  if (s.done.includes(id)) return s
  return { ...s, done: [...s.done, id], updatedAt: now.toISOString() }
}

/** Share of the track done, 0..1 (drives the Level 0 progress bar). */
export function trackProgress(s: TrackState): number {
  const n = ALEPH_LESSONS.filter((l) => isDone(s, l)).length
  return Math.round((n / ALEPH_LESSONS.length) * 100) / 100
}

/** Letters (without vowel marks) the learner has met; all of them after the letter check. */
export function lettersKnown(s: TrackState, lessons: AlephLesson[] = ALEPH_LESSONS): Set<string> {
  const out = new Set<string>()
  for (const l of lessons) if (l.phase === 1 && isDone(s, l)) for (const ch of l.letters ?? []) out.add(baseLetter(ch))
  return out
}

export function unitsDone(s: TrackState): number {
  return CORE_UNITS.filter((u) => isDone(s, u)).length
}

/** Evergreen micro-stories a day: one from core unit 5, three from unit 10. */
export function microStoriesPerDay(s: TrackState): 0 | 1 | 3 {
  const n = unitsDone(s)
  return n >= 10 ? 3 : n >= 5 ? 1 : 0
}

/** The graduation check unlocks after the last core unit (or earlier on request, see the Lesson screen). */
export const graduationUnlocked = (s: TrackState) => unitsDone(s) === CORE_UNITS.length

export function graduate(s: TrackState, now: Date): TrackState {
  const at = now.toISOString()
  return { ...s, graduatedAt: at, updatedAt: at }
}

/** Two copies of the track from different devices: the newer wins. */
export function newerTrack(a: TrackState | null, b: TrackState | null): TrackState | null {
  if (!a) return b
  if (!b) return a
  return b.updatedAt > a.updatedAt ? b : a
}
