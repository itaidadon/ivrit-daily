// Vocabulary vault and spaced reappearance (spec: "Vocabulary vault and spaced reappearance").

export const INTERVALS = [1, 2, 4, 7, 14, 30]

export type WordStatus = 'new' | 'learning' | 'known'
/** seen = met in an article without a lookup (light signal only); recall_* = the daily active-recall review. */
export type Encounter = 'seen' | 'lookup' | 'crossword_solved' | 'crossword_revealed' | 'recall_success' | 'recall_fail'

export interface VaultWord {
  lemma: string // lemma with nikud (stable key until lemma ids exist)
  surface: string
  translit: string
  pos: string
  translation: string
  sentence: string
  articleId: string
  tokenIdx: number
  status: WordStatus
  successes: number
  intervalDays: number
  dueOn: string // YYYY-MM-DD
  timesSeen: number
  savedAt: string
  manualKnown?: boolean
  /** Learner tapped "I know this": goes into the next crossword, and solving it there makes it Known. */
  fastTrack?: boolean
  /** Crossword answer (headword in full spelling) and precise headword clue in the UI language. */
  answer?: string
  clue?: string
  /** Last local change (ISO time), for syncing between devices: newer copy wins. */
  updatedAt?: string
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}
export function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return isoDate(d)
}

/** New until the first success, then Learning. Known is only reached by solving the word in a crossword. */
export function statusFor(successes: number): WordStatus {
  return successes === 0 ? 'new' : 'learning'
}

/** Known needs a crossword solve, either after "I know this" (fast track) or once well spaced (5 successes, 14+ days). */
export function readyForKnown(w: Pick<VaultWord, 'fastTrack' | 'successes' | 'intervalDays'>): boolean {
  return !!w.fastTrack || (w.successes >= 5 && w.intervalDays >= 14)
}

export function newWord(w: Omit<VaultWord, 'status' | 'successes' | 'intervalDays' | 'dueOn' | 'timesSeen' | 'savedAt'>, today: string): VaultWord {
  return { ...w, status: 'new', successes: 0, intervalDays: 1, dueOn: addDays(today, 1), timesSeen: 0, savedAt: today }
}

const nextInterval = (cur: number) => INTERVALS.find((i) => i > cur) ?? INTERVALS[INTERVALS.length - 1]

/** Apply one encounter. Retrieval (recall review, crossword) moves up the 1-2-4-7-14-30 ladder; a lapse resets
 * to 1 day. Merely seeing the word in an article is recognition, a light signal: counted, but no step up. */
export function applyEncounter(w: VaultWord, kind: Encounter, today: string): VaultWord {
  if (kind === 'seen') return { ...w, timesSeen: w.timesSeen + 1 }
  const success = kind === 'recall_success' || kind === 'crossword_solved'
  const successes = success ? w.successes + 1 : w.successes
  const intervalDays = success ? nextInterval(w.intervalDays) : 1
  const next = { ...w, successes, intervalDays, dueOn: addDays(today, intervalDays), timesSeen: w.timesSeen + 1 }
  if (kind === 'crossword_solved' && readyForKnown({ ...next, fastTrack: w.fastTrack })) return { ...next, status: 'known', fastTrack: false }
  if (w.status === 'known' && success) return next // stays known
  return { ...next, status: statusFor(successes), fastTrack: success ? w.fastTrack : false }
}

/** "I know this": not Known yet. The word goes into tomorrow's crossword; solving it there makes it Known. */
export function fastTrack(w: VaultWord, today: string): VaultWord {
  return { ...w, fastTrack: true, dueOn: addDays(today, 1) }
}

/** Due words ranked by how overdue they are (most overdue first). */
export function dueWords(words: VaultWord[], today: string): VaultWord[] {
  return words.filter((w) => w.status !== 'known' && w.dueOn <= today).sort((a, b) => a.dueOn.localeCompare(b.dueOn))
}
