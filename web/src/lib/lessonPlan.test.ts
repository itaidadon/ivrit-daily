import { describe, expect, it } from 'vitest'
import { LETTER_LESSONS, type AlephStep } from '../content/aleph'
import { CURSIVE_STROKES } from '../content/cursiveStrokes'
import { planBonus, planLesson, tiles } from './lessonPlan'
import { checkStroke } from './strokes'

const stripNikud = (w: string) => w.replace(/[֑-ׇ]/g, '')
const of = <K extends AlephStep['kind']>(steps: AlephStep[], kind: K) => steps.filter((s): s is Extract<AlephStep, { kind: K }> => s.kind === kind)

describe('lesson plan', () => {
  it('has cursive strokes for every letter and final form taught', () => {
    const taught = new Set(LETTER_LESSONS.flatMap((l) => l.letters ?? []).map(stripNikud))
    for (const c of taught) expect(CURSIVE_STROKES[c]?.length, c).toBeGreaterThan(0)
  })

  it('accepts each guide stroke traced as shown, and catches it traced backwards', () => {
    for (const [c, strokes] of Object.entries(CURSIVE_STROKES)) {
      const model = strokes.map((s) => s.map(([x, y]) => ({ x, y })))
      model.forEach((s, i) => {
        expect(checkStroke(model, i, s), `${c} stroke ${i + 1}`).toBe('ok')
        expect(checkStroke(model, i, [...s].reverse()), `${c} stroke ${i + 1} backwards`).toBe('direction')
      })
    }
  })

  it('asks the learner to write every letter once, right after meeting it', () => {
    const plans = LETTER_LESSONS.map((l) => planLesson(l))
    const written = plans.flatMap((p) => of(p, 'write').map((s) => s.letter))
    expect(new Set(written).size).toBe(written.length)
    expect(new Set(written)).toEqual(new Set(Object.keys(CURSIVE_STROKES)))
    for (const p of plans)
      p.forEach((s, i) => {
        if (s.kind === 'write') expect(['meet', 'write']).toContain(p[i - 1].kind)
      })
  })

  it('makes every lesson longer, with practice before the celebration', () => {
    for (const l of LETTER_LESSONS) {
      const p = planLesson(l)
      expect(p.length, l.id).toBeGreaterThan(l.steps.length + 2)
      expect(p.at(-1)!.kind).toBe('done')
      expect(of(p, 'hear').length, l.id).toBeGreaterThan(0)
    }
    // No warm-up before the very first lesson: there is nothing to review yet.
    expect(planLesson(LETTER_LESSONS[0])[0].kind).toBe('meet')
    expect(planLesson(LETTER_LESSONS[1])[0].kind).toBe('hear')
  })

  it('only asks about letters already met, with the answer among the options', () => {
    LETTER_LESSONS.forEach((l, n) => {
      const known = new Set(LETTER_LESSONS.slice(0, n + 1).flatMap((x) => x.letters ?? []).map(stripNikud))
      for (const s of of(planLesson(l), 'hear')) {
        expect(s.options).toContain(s.letter)
        expect(new Set(s.options).size).toBe(s.options.length)
        for (const o of s.options) expect(known.has(o), `${l.id}: ${o}`).toBe(true)
      }
      for (const s of of(planLesson(l), 'match')) expect(s.options.map((o) => o.en)).toContain(s.meaning.en)
      for (const s of of(planLesson(l), 'build')) expect(s.tiles.join('')).toBe(s.word)
    })
  })

  it('offers up to 5 extra words per lesson, read then quizzed', () => {
    for (const l of LETTER_LESSONS) {
      const b = planBonus(l)
      expect(l.bonus?.length ?? 0, l.id).toBeLessThanOrEqual(5)
      expect(of(b, 'read').map((s) => s.word)).toEqual((l.bonus ?? []).map((x) => x.word))
      for (const s of of(b, 'match')) expect(s.options.map((o) => o.en)).toContain(s.meaning.en)
    }
    expect(LETTER_LESSONS.slice(2).every((l) => l.bonus?.length === 5)).toBe(true)
  })

  it('splits a word into letters with their vowels', () => {
    expect(tiles('שָׁלוֹם')).toEqual(['שָׁ', 'ל', 'וֹ', 'ם'])
    expect(tiles('תּוֹדָה')).toEqual(['תּ', 'וֹ', 'דָ', 'ה'])
  })
})
