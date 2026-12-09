// Daily crossword generator (spec: "Daily crossword").
// Words are placed in logical order: an "across" word runs from column c to c+len-1, and the grid is
// rendered with dir="rtl", so column 0 is the rightmost cell and Hebrew reads naturally.

import { crosswordForm } from './hebrew'

export interface ClueInput {
  answer: string // Hebrew, any form; normalised with crosswordForm
  clue: string // translation in the UI language
  lemma: string // vault key, for credit
}

export type Dir = 'across' | 'down'

export interface Placed {
  answer: string
  clue: string
  lemma: string
  row: number
  col: number
  dir: Dir
  number: number
}

export interface Puzzle {
  rows: number
  cols: number
  words: Placed[]
}

/** Small deterministic PRNG so the same day gives the same puzzle. */
export function seeded(seed: string): () => number {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

type Cell = string | undefined
const key = (r: number, c: number) => `${r},${c}`

function canPlace(grid: Map<string, Cell>, w: string, r: number, c: number, dir: Dir): number {
  const dr = dir === 'down' ? 1 : 0
  const dc = dir === 'across' ? 1 : 0
  // cells just before and after the word must be empty
  if (grid.get(key(r - dr, c - dc)) || grid.get(key(r + dr * w.length, c + dc * w.length))) return -1
  let crossings = 0
  for (let i = 0; i < w.length; i++) {
    const rr = r + dr * i
    const cc = c + dc * i
    const cur = grid.get(key(rr, cc))
    if (cur) {
      if (cur !== w[i]) return -1
      crossings++
    } else {
      // side neighbours must be empty, or we'd create accidental words
      if (grid.get(key(rr + dc, cc + dr)) || grid.get(key(rr - dc, cc - dr))) return -1
    }
  }
  return crossings
}

function put(grid: Map<string, Cell>, w: string, r: number, c: number, dir: Dir) {
  for (let i = 0; i < w.length; i++) grid.set(key(r + (dir === 'down' ? i : 0), c + (dir === 'across' ? i : 0)), w[i])
}

/**
 * Build a connected crossword from candidate words. Longest words first; each later word must cross an
 * existing one. Words that don't fit are skipped. Returns at most `max` words.
 */
export function generate(inputs: ClueInput[], seed: string, max = 8): Puzzle {
  const rand = seeded(seed)
  const seen = new Set<string>()
  const cands = inputs
    .map((i) => ({ ...i, answer: crosswordForm(i.answer) }))
    .filter((i) => i.answer.length >= 2 && i.answer.length <= 10 && !seen.has(i.answer) && seen.add(i.answer))
    .map((i) => ({ i, r: rand() }))
    .sort((a, b) => b.i.answer.length - a.i.answer.length || a.r - b.r)
    .map((x) => x.i)
  if (!cands.length) return { rows: 0, cols: 0, words: [] }

  const grid = new Map<string, Cell>()
  const placed: Omit<Placed, 'number'>[] = []
  const first = cands[0]
  put(grid, first.answer, 0, 0, 'across')
  placed.push({ ...first, row: 0, col: 0, dir: 'across' })

  for (const cand of cands.slice(1)) {
    if (placed.length >= max) break
    let best: { r: number; c: number; dir: Dir; score: number } | null = null
    for (const p of placed) {
      const dir: Dir = p.dir === 'across' ? 'down' : 'across'
      for (let i = 0; i < p.answer.length; i++) {
        for (let j = 0; j < cand.answer.length; j++) {
          if (p.answer[i] !== cand.answer[j]) continue
          const pr = p.row + (p.dir === 'down' ? i : 0)
          const pc = p.col + (p.dir === 'across' ? i : 0)
          const r = dir === 'down' ? pr - j : pr
          const c = dir === 'across' ? pc - j : pc
          const crossings = canPlace(grid, cand.answer, r, c, dir)
          if (crossings < 1) continue
          const score = crossings + rand() * 0.5
          if (!best || score > best.score) best = { r, c, dir, score }
        }
      }
    }
    if (best) {
      put(grid, cand.answer, best.r, best.c, best.dir)
      placed.push({ ...cand, row: best.r, col: best.c, dir: best.dir })
    }
  }

  // normalise to a 0-based box
  const minR = Math.min(...placed.map((p) => p.row))
  const minC = Math.min(...placed.map((p) => p.col))
  const maxR = Math.max(...placed.map((p) => p.row + (p.dir === 'down' ? p.answer.length - 1 : 0)))
  const maxC = Math.max(...placed.map((p) => p.col + (p.dir === 'across' ? p.answer.length - 1 : 0)))
  const shifted = placed.map((p) => ({ ...p, row: p.row - minR, col: p.col - minC }))

  // number starts in reading order (top to bottom, then right to left = low col first in RTL rendering)
  const starts = [...new Set(shifted.map((p) => key(p.row, p.col)))].sort((a, b) => {
    const [ar, ac] = a.split(',').map(Number)
    const [br, bc] = b.split(',').map(Number)
    return ar - br || ac - bc
  })
  const words = shifted.map((p) => ({ ...p, number: starts.indexOf(key(p.row, p.col)) + 1 }))
  return { rows: maxR - minR + 1, cols: maxC - minC + 1, words }
}

/** Solution letters keyed "r,c". */
export function solution(p: Puzzle): Map<string, string> {
  const m = new Map<string, string>()
  for (const w of p.words) for (let i = 0; i < w.answer.length; i++) m.set(key(w.row + (w.dir === 'down' ? i : 0), w.col + (w.dir === 'across' ? i : 0)), w.answer[i])
  return m
}

export function cellsOf(w: Placed): string[] {
  return [...w.answer].map((_, i) => key(w.row + (w.dir === 'down' ? i : 0), w.col + (w.dir === 'across' ? i : 0)))
}

/** Final forms are interchangeable with regular forms when checking answers (ך=כ, ם=מ, ן=נ, ף=פ, ץ=צ). */
const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
export const sameLetter = (a: string, b: string) => (FINALS[a] ?? a) === (FINALS[b] ?? b)

export function wordSolved(w: Placed, entries: Map<string, string>): boolean {
  return cellsOf(w).every((k, i) => {
    const e = entries.get(k)
    return !!e && sameLetter(e, w.answer[i])
  })
}

/** Pick today's candidates: due vault words first, then today's key words, deduped. */
export function pickCandidates(due: ClueInput[], todays: ClueInput[], n = 14): ClueInput[] {
  const out: ClueInput[] = []
  const seen = new Set<string>()
  for (const c of [...due, ...todays]) {
    const f = crosswordForm(c.answer)
    if (seen.has(f)) continue
    seen.add(f)
    out.push(c)
    if (out.length >= n) break
  }
  return out
}
