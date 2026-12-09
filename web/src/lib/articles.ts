// Article model as the reader consumes it (from the seed now, from Postgres + R2 after milestone 3).

export type Category = 'news' | 'culture' | 'cuisine'
/** [lemma with nikud, transliteration (stress in capitals), part of speech, en, fr, es] */
export type Gloss = [string, string, string, string, string, string]
/** [start seconds, end seconds] for each whitespace token, title first then body. */
export type Timing = [number, number]

export interface Headword {
  plain: string
  clue: Partial<Record<'en' | 'fr' | 'es', string>>
}

export interface Article {
  id: string
  category: Category
  level: number
  minutes: number
  title: string
  body: string
  titleTranslation: Record<'en' | 'fr' | 'es', string>
  /** True for sample text that is not a real report. */
  sample?: boolean
  glossary: (Gloss | null)[]
  /** Per token: the headword's full spelling and a precise headword clue (vault + crossword). */
  headwords?: (Headword | null)[]
  audio: Record<'dalit' | 'itamar', { url: string; timings: Timing[] }>
  sources: { name: string; url: string }[]
}

export const CATEGORY_STYLE: Record<Category, { bg: string; emoji: string }> = {
  news: { bg: 'from-sky to-sea', emoji: '📰' },
  culture: { bg: 'from-grape to-pomegranate', emoji: '🎭' },
  cuisine: { bg: 'from-sunset to-lemon', emoji: '🥙' },
}

/** Index of the token being spoken at time t (seconds), or -1. Binary search over start times. */
export function activeTokenAt(timings: Timing[], t: number): number {
  let lo = 0
  let hi = timings.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (timings[mid][0] <= t) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  if (ans === -1) return -1
  // Between words (a pause) keep the last word lit until the next starts, but not after the end of the clip.
  const last = timings[timings.length - 1]
  return t > last[1] + 0.3 ? -1 : ans
}

export function glossFor(g: Gloss | null, lang: string): string {
  if (!g) return ''
  return lang === 'fr' ? g[4] : lang === 'es' ? g[5] : g[3]
}

/** Sentence (token index range) containing token idx, used to store the context of a saved word. */
export function sentenceAround(tokens: string[], idx: number): string {
  const end = (i: number) => /[.!?]["']?$/.test(tokens[i])
  let a = idx
  while (a > 0 && !end(a - 1)) a--
  let b = idx
  while (b < tokens.length - 1 && !end(b)) b++
  return tokens.slice(a, b + 1).join(' ')
}
