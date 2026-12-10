// "Say it back" (shadowing): split an article into sentences and score what the learner said against one.
import { crosswordForm } from './hebrew'

/** Token index ranges [start, end] of the title and of each sentence of the body. */
export function sentences(tokens: string[], titleCount: number): [number, number][] {
  const out: [number, number][] = []
  if (titleCount > 0) out.push([0, titleCount - 1])
  let start = titleCount
  for (let i = titleCount; i < tokens.length; i++) {
    if (/[.!?…]["'״׳)]*$/.test(tokens[i]) || i === tokens.length - 1) {
      out.push([start, i])
      start = i + 1
    }
  }
  return out
}

const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
/** Compare words the way a listener would: no nikud or punctuation, final letters folded, optional vav/yod ignored. */
export function wordKey(w: string): string {
  const plain = crosswordForm(w).replace(/[ךםןףץ]/g, (c) => FINALS[c])
  return plain.length > 2 ? plain[0] + plain.slice(1).replace(/[וי]/g, '') : plain
}

export interface Attempt {
  /** per target word: heard correctly */
  ok: boolean[]
  /** share of target words heard, 0..1 */
  score: number
}

/** Align what was heard with the target (longest common subsequence) and mark each target word. */
export function scoreAttempt(target: string[], heard: string): Attempt {
  const t = target.map(wordKey).filter(Boolean)
  const tIdx = target.map((w, i) => (wordKey(w) ? i : -1)).filter((i) => i >= 0)
  const h = heard.split(/\s+/).map(wordKey).filter(Boolean)
  const dp = Array.from({ length: t.length + 1 }, () => new Array<number>(h.length + 1).fill(0))
  for (let i = t.length - 1; i >= 0; i--)
    for (let j = h.length - 1; j >= 0; j--) dp[i][j] = t[i] === h[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const ok = target.map(() => false)
  let i = 0
  let j = 0
  while (i < t.length && j < h.length) {
    if (t[i] === h[j]) {
      ok[tIdx[i]] = true
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++
    else j++
  }
  // punctuation-only tokens don't count against the learner
  target.forEach((w, k) => !wordKey(w) && (ok[k] = true))
  const counted = tIdx.length || 1
  return { ok, score: tIdx.filter((k) => ok[k]).length / counted }
}

/**
 * Where "Say it back" shows up. Kept in one place so the flow is easy to change while it's being tried out.
 * - afterArticle: a short, skippable step at the end of each article, before the feedback card
 * - sentencesAfterArticle: how many key sentences that step uses
 * - longPress: press and hold any sentence in the reader to practise it
 */
export const SAY_IT_BACK = { afterArticle: true, sentencesAfterArticle: 3, longPress: true, maxWords: 12 }

/**
 * The article's key sentences for the end-of-article step: sentences holding words the learner looked up come
 * first, then short, clear sentences (4 to maxWords words); returned in reading order. The title is skipped.
 */
export function keySentences(tokens: string[], titleCount: number, lookedUp: Set<number>, n = SAY_IT_BACK.sentencesAfterArticle, maxWords = SAY_IT_BACK.maxWords): [number, number][] {
  const body = sentences(tokens, titleCount).filter(([a]) => a >= titleCount)
  const scored = body.map(([a, b], order) => {
    const len = b - a + 1
    let hits = 0
    for (let i = a; i <= b; i++) if (lookedUp.has(i)) hits++
    const fits = len >= 4 && len <= maxWords
    return { r: [a, b] as [number, number], score: hits * 10 + (fits ? 5 : len < 4 ? 0 : -len / 4) - order * 0.1 }
  })
  return scored
    .sort((x, y) => y.score - x.score)
    .slice(0, n)
    .map((s) => s.r)
    .sort((x, y) => x[0] - y[0])
}

/** The sentence range holding token idx. */
export function sentenceOf(tokens: string[], titleCount: number, idx: number): [number, number] | null {
  return sentences(tokens, titleCount).find(([a, b]) => idx >= a && idx <= b) ?? null
}
