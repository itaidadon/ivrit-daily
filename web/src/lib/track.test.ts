import { describe, expect, it } from 'vitest'
import { ALEPH_LESSONS, CORE_UNITS, LETTER_LESSONS } from '../content/aleph'
const stripNikud = (w: string) => w.replace(/[\u0591-\u05c7]/g, '')
import {
  canOpen,
  completeLesson,
  graduate,
  graduationUnlocked,
  inTrack,
  lettersKnown,
  microStoriesPerDay,
  newerTrack,
  nextLesson,
  startTrack,
  trackProgress,
} from './track'

const t0 = new Date('2026-12-14T10:00:00Z')
const later = (min: number) => new Date(t0.getTime() + min * 60_000)
const doneAll = (ids: string[]) => ids.reduce((s, id, i) => completeLesson(s, id, later(i + 1)), startTrack(t0))

describe('Aleph lesson content', () => {
  it('uses only letters met earlier in the track (or earlier in the same lesson)', () => {
    const known = new Set<string>()
    const letters = (w: string) => [...stripNikud(w)].filter((c) => /[א-ת]/.test(c))
    for (const l of ALEPH_LESSONS) {
      for (const st of l.steps) {
        if (st.kind === 'meet') [st.letter, st.final ?? ''].flatMap(letters).forEach((c) => known.add(c))
        else if (st.kind === 'vowel') letters(st.mark).forEach((c) => known.add(c))
        const words = st.kind === 'read' || st.kind === 'done' ? [st.word] : st.kind === 'pick' ? st.options : st.syllables
        for (const w of words) for (const c of letters(w)) expect(known.has(c), `${l.id}: ${w} uses ${c} before it is taught`).toBe(true)
      }
    }
  })

  it('has every pick answer among its options, and every lesson with content ends on a celebration', () => {
    for (const l of ALEPH_LESSONS) {
      for (const st of l.steps) if (st.kind === 'pick') expect(st.options).toContain(st.answer)
      if (l.steps.length) expect(l.steps.at(-1)!.kind).toBe('done')
    }
  })

  it('teaches all 22 letters and 5 final forms across the 12 letter lessons, once each (plus sin, the other sound of ש)', () => {
    const all = LETTER_LESSONS.flatMap((l) => l.letters ?? []).map(stripNikud)
    expect(new Set(all).size).toBe(27)
    expect(all.length).toBe(28)
    expect(LETTER_LESSONS).toHaveLength(12)
    expect(CORE_UNITS).toHaveLength(15)
  })
})

describe('Aleph progress', () => {
  it('starts at the first lesson and opens only the next lesson with content', () => {
    const s = startTrack(t0)
    expect(inTrack(s)).toBe(true)
    expect(nextLesson(s)?.id).toBe('L1')
    expect(canOpen(s, LETTER_LESSONS[0])).toBe(true)
    expect(canOpen(s, LETTER_LESSONS[1])).toBe(false)
    expect(trackProgress(s)).toBe(0)
  })

  it('moves on after a lesson, keeps done lessons open for review, and counts progress', () => {
    const s = completeLesson(startTrack(t0), 'L1', later(5))
    expect(nextLesson(s)?.id).toBe('L2')
    expect(canOpen(s, LETTER_LESSONS[0])).toBe(true)
    expect(trackProgress(s)).toBe(Math.round((1 / 27) * 100) / 100)
    expect(lettersKnown(s)).toEqual(new Set(['ש', 'ל', 'מ', 'ם', 'ה']))
    expect(completeLesson(s, 'L1', later(9))).toBe(s)
  })

  it('skips the letter lessons after the letter check', () => {
    const s = startTrack(t0, true)
    expect(nextLesson(s)?.id).toBe('U1')
    expect(lettersKnown(s).size).toBe(27) // שׂ shares its letter with ש
  })

  it('unlocks micro-stories at core units 5 and 10, and the check after unit 15', () => {
    const letters = LETTER_LESSONS.map((l) => l.id)
    const units = (n: number) => CORE_UNITS.slice(0, n).map((u) => u.id)
    expect(microStoriesPerDay(doneAll([...letters, ...units(4)]))).toBe(0)
    expect(microStoriesPerDay(doneAll([...letters, ...units(5)]))).toBe(1)
    expect(microStoriesPerDay(doneAll([...letters, ...units(10)]))).toBe(3)
    expect(graduationUnlocked(doneAll([...letters, ...units(14)]))).toBe(false)
    const all = doneAll([...letters, ...units(15)])
    expect(graduationUnlocked(all)).toBe(true)
    expect(nextLesson(all)).toBeNull()
    expect(inTrack(graduate(all, later(99)))).toBe(false)
  })

  it('keeps the newer copy when two devices disagree', () => {
    const a = startTrack(t0)
    const b = completeLesson(a, 'L1', later(1))
    expect(newerTrack(a, b)).toBe(b)
    expect(newerTrack(b, a)).toBe(b)
    expect(newerTrack(null, a)).toBe(a)
  })
})
