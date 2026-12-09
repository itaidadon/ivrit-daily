import { describe, expect, it } from 'vitest'
import { SEED_ARTICLES } from '../content/seed'
import { activeTokenAt, sentenceAround, type Timing } from './articles'
import { tokenize } from './hebrew'

const T: Timing[] = [[0, 0.5], [0.6, 1.0], [1.4, 2.0]]

describe('karaoke timing', () => {
  it('finds the spoken token by binary search, holding through pauses', () => {
    expect(activeTokenAt(T, 0)).toBe(0)
    expect(activeTokenAt(T, 0.55)).toBe(0)
    expect(activeTokenAt(T, 0.7)).toBe(1)
    expect(activeTokenAt(T, 1.2)).toBe(1)
    expect(activeTokenAt(T, 1.5)).toBe(2)
    expect(activeTokenAt(T, 5)).toBe(-1)
    expect(activeTokenAt([[0.2, 0.4]], 0.1)).toBe(-1)
  })
  it('finds the sentence around a word', () => {
    const toks = ['שלום!', 'היום', 'אנחנו', 'אוכלים.', 'זה', 'טעים.']
    expect(sentenceAround(toks, 2)).toBe('היום אנחנו אוכלים.')
    expect(sentenceAround(toks, 5)).toBe('זה טעים.')
  })
})

describe('seed articles', () => {
  it('have one gloss and one timing per token for both voices', () => {
    for (const a of SEED_ARTICLES) {
      const n = tokenize(a.title).length + tokenize(a.body).length
      expect(a.glossary).toHaveLength(n)
      expect(a.glossary.every(Boolean)).toBe(true)
      expect(a.audio.dalit.timings).toHaveLength(n)
      expect(a.audio.itamar.timings).toHaveLength(n)
    }
  })
})
