// The 1-minute letter check (spec: "Starter track for complete beginners (Aleph)"): a learner who can already read
// Hebrew letters proves it on one word from each letter lesson and skips straight to the survival units.
import { LETTER_LESSONS } from '../content/aleph'
import { plain, translitText } from './core'
import { shuffle } from './lessonPlan'

export interface CheckItem {
  /** The word to find, shown by its sound (transliteration). */
  answer: string
  hint?: string
  /** Four vowelled words, the answer among them. */
  options: string[]
}

/** Right answers needed to skip the letter lessons. */
export const CHECK_PASS = 10

/** Every word the letter lessons read, with its lesson number. */
function pool(): { word: string; hint?: string; n: number }[] {
  const out: { word: string; hint?: string; n: number }[] = []
  const seen = new Set<string>()
  for (const l of LETTER_LESSONS)
    for (const s of l.steps)
      if (s.kind === 'read' || s.kind === 'done') {
        const hint = s.kind === 'read' ? s.hint : undefined
        const words = s.word.split(/\s+/).map((w) => w.replace(/[^\u05b0-\u05ea]/g, ''))
        words.forEach((w, i) => {
          if (plain(w).length < 2 || seen.has(plain(w))) return
          seen.add(plain(w))
          out.push({ word: w, hint: words.length === 1 ? hint : hint?.split(/\s+/)[i], n: l.n })
        })
      }
  return out
}

const sound = (w: { word: string; hint?: string }) => translitText(w.word, 'en', w.hint).toLowerCase()

/** One question per letter lesson, on a word that lesson teaches; the three wrong options are words of about the same
 *  length, so the learner has to read the letters rather than count them. A new seed gives a new check. */
export function letterCheck(seed: string): CheckItem[] {
  const all = pool()
  const items: CheckItem[] = []
  for (const l of LETTER_LESSONS) {
    // Prefer words that use the most of this lesson's own letters.
    const own = new Set((l.letters ?? []).map(plain))
    const score = (w: string) => new Set([...plain(w)].filter((c) => own.has(c))).size
    const mine = all.filter((w) => w.n === l.n)
    const best = Math.max(0, ...mine.map((w) => score(w.word)))
    const pick = shuffle(mine.filter((w) => score(w.word) === best), `${seed}${l.id}`)[0]
    if (!pick) continue
    const len = plain(pick.word).length
    const others = shuffle(
      // never a word that sounds the same (כ/ק, ת/ט, א/ע), or the sound shown would fit two options
      all.filter((w) => plain(w.word) !== plain(pick.word) && Math.abs(plain(w.word).length - len) <= 1 && sound(w) !== sound(pick)),
      `${seed}${l.id}o`,
    ).slice(0, 3)
    items.push({ answer: pick.word, hint: pick.hint, options: shuffle([pick.word, ...others.map((o) => o.word)], `${seed}${l.id}s`) })
  }
  return items
}

export const passed = (right: number) => right >= CHECK_PASS
