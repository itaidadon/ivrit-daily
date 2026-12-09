import { describe, expect, it } from 'vitest'
import { cellsOf, generate, pickCandidates, sameLetter, solution, wordSolved } from './crossword'

const W = (answer: string, clue = answer) => ({ answer, clue, lemma: answer })
const words = [W('שָׁלוֹם', 'peace'), W('לֶחֶם', 'bread'), W('מַיִם', 'water'), W('בַּיִת', 'house'), W('סֵפֶר', 'book'), W('יָם', 'sea'), W('תַּלְמִיד', 'student')]

describe('crossword', () => {
  it('is deterministic per seed and strips nikud', () => {
    const a = generate(words, '2026-12-09')
    const b = generate(words, '2026-12-09')
    expect(a).toEqual(b)
    expect(a.words.every((w) => /^[א-ת]+$/.test(w.answer))).toBe(true)
  })

  it('places connected, consistent words', () => {
    const p = generate(words, 'x')
    expect(p.words.length).toBeGreaterThanOrEqual(3)
    const sol = solution(p) // throws no conflict: every shared cell has one letter
    for (const w of p.words) cellsOf(w).forEach((k, i) => expect(sol.get(k)).toBe(w.answer[i]))
    // every word except the first crosses another
    for (const w of p.words.slice(1)) {
      const mine = new Set(cellsOf(w))
      expect(p.words.some((o) => o !== w && cellsOf(o).some((k) => mine.has(k)))).toBe(true)
    }
    for (const w of p.words) {
      const [r, c] = cellsOf(w).at(-1)!.split(',').map(Number)
      expect(r).toBeLessThan(p.rows)
      expect(c).toBeLessThan(p.cols)
    }
  })

  it('treats final letters as equal and checks words', () => {
    expect(sameLetter('ם', 'מ')).toBe(true)
    const p = generate([W('לחם'), W('חלב')], 's')
    const w = p.words[0]
    const entries = new Map(cellsOf(w).map((k, i) => [k, i === w.answer.length - 1 ? 'מ' : w.answer[i]]))
    expect(wordSolved(w, entries)).toBe(true)
  })

  it('prefers due words and dedupes', () => {
    const c = pickCandidates([W('יָם')], [W('ים'), W('לחם')])
    expect(c.map((x) => x.answer)).toEqual(['יָם', 'לחם'])
  })
})
