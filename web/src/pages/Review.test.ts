import { describe, expect, it } from 'vitest'
import { gapped, recalled } from './Review'

describe('active recall review', () => {
  const w = { surface: 'בַּשּׁוּק', answer: 'שוק', lemma: 'שׁוּק', sentence: 'קָנִיתִי לֶחֶם בַּשּׁוּק.' }
  it('accepts the form from the sentence, the dictionary form, or the word without its prefix', () => {
    expect(recalled(w, 'בשוק')).toBe(true)
    expect(recalled(w, 'שוק')).toBe(true)
    expect(recalled(w, 'אני חושב שזה שוק')).toBe(true)
    expect(recalled(w, 'לחם')).toBe(false)
    expect(recalled(w, '')).toBe(false)
  })
  it('blanks the word in its sentence', () => {
    expect(gapped(w)).toBe('קָנִיתִי לֶחֶם ＿＿＿.')
    expect(gapped({ surface: 'x', sentence: '' })).toBe('')
  })
})
