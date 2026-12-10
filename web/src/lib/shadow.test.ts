import { describe, expect, it } from 'vitest'
import { scoreAttempt, sentences, wordKey } from './shadow'

describe('say it back', () => {
  it('splits title and sentences', () => {
    const toks = ['כותרת', 'קצרה', 'משפט', 'ראשון.', 'ומשפט', 'שני!', 'סוף']
    expect(sentences(toks, 2)).toEqual([[0, 1], [2, 3], [4, 5], [6, 6]])
  })
  it('folds nikud, final letters and optional vav/yod', () => {
    expect(wordKey('שָׁלוֹם,')).toBe(wordKey('שלום'))
    expect(wordKey('מיליון')).toBe(wordKey('מליון'))
  })
  it('marks missed and wrong words, keeps the learner mistake visible', () => {
    const a = scoreAttempt(['הַיְּלָדִים', 'הוֹלְכִים', 'לְבֵית', 'הַסֵּפֶר.'], 'הילדים הולכות לבית הספר')
    expect(a.ok).toEqual([true, false, true, true])
    expect(a.score).toBe(0.75)
    expect(scoreAttempt(['שָׁלוֹם', 'לְכֻלָּם'], '').score).toBe(0)
  })
})
