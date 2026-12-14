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
  it('uses only official lesson letters and vowel signs that were taught earlier', () => {
    const known = new Set<string>()
    const marks = new Set<string>()
    const letters = (w: string) => [...stripNikud(w)].filter((c) => /[א-ת]/.test(c))
    // Vowel points, dagesh and sheva; the shin/sin dot belongs to the letter itself.
    const signs = (w: string) => [...w].filter((c) => /[\u05b0-\u05bc\u05c7]/.test(c))
    for (const l of ALEPH_LESSONS) {
      // A lesson may use its own letters from the start; nothing else that wasn't taught before.
      for (const c of (l.letters ?? []).flatMap(letters)) known.add(c)
      for (const st of l.steps) {
        if (st.kind === 'meet') {
          for (const c of [st.letter, st.final ?? ''].flatMap(letters)) {
            expect(known.has(c), `${l.id}: meets ${c}, which is not in this lesson's letters or an earlier one`).toBe(true)
          }
          expect(st.sound.length, `${l.id}: ${st.name} has no sound`).toBeGreaterThan(0)
        }
        if (st.kind === 'vowel') signs(st.mark).forEach((m) => marks.add(m))
        const words = st.kind === 'read' || st.kind === 'done' ? [st.word] : st.kind === 'pick' ? st.options : st.kind === 'meet' || st.kind === 'vowel' ? st.syllables : []
        for (const w of words) {
          for (const c of letters(w)) expect(known.has(c), `${l.id}: ${w} uses the letter ${c} before it is taught`).toBe(true)
          for (const m of signs(w)) expect(marks.has(m), `${l.id}: ${w} uses the sign U+${m.charCodeAt(0).toString(16)} before it is taught`).toBe(true)
        }
      }
      // The optional extra words may use everything taught by the end of the lesson.
      for (const { word } of l.bonus ?? []) {
        for (const c of letters(word)) expect(known.has(c), `${l.id} bonus: ${word} uses the letter ${c}`).toBe(true)
        for (const m of signs(word)) expect(marks.has(m), `${l.id} bonus: ${word} uses the sign U+${m.charCodeAt(0).toString(16)}`).toBe(true)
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
    expect(lettersKnown(s)).toEqual(new Set(['ש', 'ל', 'ו', 'מ', 'ם', 'ה']))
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
