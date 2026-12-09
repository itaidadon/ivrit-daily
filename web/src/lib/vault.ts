// Vocabulary vault and spaced reappearance (spec: "Vocabulary vault and spaced reappearance").

export const INTERVALS = [1, 2, 4, 7, 14, 30]

export type WordStatus = 'new' | 'learning' | 'known'
export type Encounter = 'seen' | 'lookup' | 'crossword_solved' | 'crossword_revealed'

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
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}
export function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return isoDate(d)
}

export function statusFor(successes: number, intervalDays: number): WordStatus {
  if (successes >= 5 && intervalDays >= 14) return 'known'
  return successes === 0 ? 'new' : 'learning'
}

export function newWord(w: Omit<VaultWord, 'status' | 'successes' | 'intervalDays' | 'dueOn' | 'timesSeen' | 'savedAt'>, today: string): VaultWord {
  return { ...w, status: 'new', successes: 0, intervalDays: 1, dueOn: addDays(today, 1), timesSeen: 0, savedAt: today }
}

const nextInterval = (cur: number) => INTERVALS.find((i) => i > cur) ?? INTERVALS[INTERVALS.length - 1]

/** Apply one encounter. Success moves up the 1-2-4-7-14-30 ladder; a lapse resets to 1 day. */
export function applyEncounter(w: VaultWord, kind: Encounter, today: string): VaultWord {
  const success = kind === 'seen' || kind === 'crossword_solved'
  const successes = success ? w.successes + 1 : w.successes
  const intervalDays = success ? nextInterval(w.intervalDays) : 1
  return {
    ...w,
    successes,
    intervalDays,
    dueOn: addDays(today, intervalDays),
    timesSeen: w.timesSeen + 1,
    status: w.manualKnown ? 'known' : statusFor(successes, intervalDays),
  }
}

export function markKnown(w: VaultWord): VaultWord {
  return { ...w, status: 'known', manualKnown: true }
}

/** Due words ranked by how overdue they are (most overdue first). */
export function dueWords(words: VaultWord[], today: string): VaultWord[] {
  return words.filter((w) => w.status !== 'known' && w.dueOn <= today).sort((a, b) => a.dueOn.localeCompare(b.dueOn))
}
