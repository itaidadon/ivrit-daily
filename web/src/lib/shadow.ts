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
