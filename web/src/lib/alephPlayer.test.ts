import { describe, expect, it } from 'vitest'
import { pickClip, startAt, wordAt } from './alephPlayer'

describe('Aleph lesson audio', () => {
  it('uses the learner’s voice, else the other one', () => {
    const m = { 'מָה': { itamar: { url: 'i', timings: [] as [number, number][] } } }
    expect(pickClip(m, 'מָה', 'itamar')?.url).toBe('i')
    expect(pickClip(m, 'מָה', 'dalit')?.url).toBe('i')
    expect(pickClip(m, 'שָׁם', 'dalit')).toBeUndefined()
  })

  it('finds the word being spoken from the word timings', () => {
    const t: [number, number][] = [
      [0.1, 0.5],
      [0.7, 1.2],
    ]
    expect(wordAt(t, 0)).toBe(-1)
    expect(wordAt(t, 0.3)).toBe(0)
    expect(wordAt(t, 0.9)).toBe(1)
    expect(wordAt(t, 2)).toBe(-1)
  })
})

describe('startAt', () => {
  it('skips the silence before the first word', () => {
    expect(startAt([[0.42, 0.9]])).toBeCloseTo(0.37)
    expect(startAt([[0.02, 0.5]])).toBe(0)
    expect(startAt([])).toBe(0)
  })
})
