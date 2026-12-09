import { describe, expect, it } from 'vitest'
import { crosswordForm, hasNikud, repairLemma, stripNikud, tokenize } from './hebrew'

describe('hebrew helpers', () => {
  it('strips nikud but keeps letters', () => {
    expect(stripNikud('שָׁלוֹם')).toBe('שלום')
    expect(hasNikud('שָׁלוֹם')).toBe(true)
    expect(hasNikud('שלום')).toBe(false)
  })
  it('tokenizes on whitespace and separates punctuation', () => {
    const t = tokenize('שָׁלוֹם! "מָעוֹז צוּר". ')
    expect(t).toHaveLength(3)
    expect(t[0]).toMatchObject({ word: 'שָׁלוֹם', trail: '!', idx: 0 })
    expect(t[1]).toMatchObject({ lead: '"', word: 'מָעוֹז' })
    expect(t[2]).toMatchObject({ word: 'צוּר', trail: '".' })
  })
  it('makes crossword answers plain with final letters kept', () => {
    expect(crosswordForm('לְבַשֵּׁל,')).toBe('לבשל')
    expect(crosswordForm('מָקוֹם')).toBe('מקום')
  })
})

describe('repairLemma', () => {
  it('replaces a bare prefix with the base word', () => {
    expect(repairLemma('שֶׁ', 'שֶׁהַמַּצָּב')).toBe('מַצָּב')
    expect(repairLemma('מַצָּב', 'שֶׁהַמַּצָּב')).toBe('מַצָּב')
    expect(repairLemma('שֶׁ', 'שֶׁ')).toBe('שֶׁ')
  })
})
