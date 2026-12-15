import { describe, expect, it } from 'vitest'
import { LETTER_LESSONS } from '../content/aleph'
import { plain, translitText } from './core'
import { CHECK_PASS, letterCheck, passed } from './letterCheck'

describe('letter check', () => {
  it('asks one word from each letter lesson, with four distinct options', () => {
    const items = letterCheck('a')
    expect(items).toHaveLength(LETTER_LESSONS.length)
    for (const it of items) {
      expect(it.options).toHaveLength(4)
      expect(it.options).toContain(it.answer)
      expect(new Set(it.options.map(plain)).size).toBe(4)
      expect(new Set(it.options.map((o) => translitText(o, 'en').toLowerCase())).size).toBe(4)
    }
  })
  it('covers almost every letter of the alphabet', () => {
    const letters = new Set(letterCheck('a').flatMap((i) => [...plain(i.answer)]))
    expect(letters.size).toBeGreaterThanOrEqual(18)
  })
  it('changes with the seed and passes at 10 of 12', () => {
    for (const seed of ['b', 'c', 'd', 'e']) expect(letterCheck(seed)).toHaveLength(LETTER_LESSONS.length)
    expect(letterCheck('a').map((i) => i.answer)).not.toEqual(letterCheck('b').map((i) => i.answer))
    expect(passed(CHECK_PASS)).toBe(true)
    expect(passed(CHECK_PASS - 1)).toBe(false)
  })
})
