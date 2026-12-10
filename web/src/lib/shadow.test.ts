import { describe, expect, it } from 'vitest'
import { keySentences, scoreAttempt, sentenceOf, sentences, wordKey } from './shadow'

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

describe('key sentences for the end-of-article step', () => {
  // title (2) + 4 sentences of 5, 2, 14 and 6 words
  const toks = ['כותרת', 'קצרה', ...'א ב ג ד ה.'.split(' '), ...'ו ז.'.split(' '), ...Array.from({ length: 13 }, () => 'מ').concat('ס.'), ...'ע פ צ ק ר ש.'.split(' ')]
  it('prefers sentences with looked-up words, then short clear ones, in reading order', () => {
    const lookedUp = new Set([10]) // inside the long sentence
    const ks = keySentences(toks, 2, lookedUp, 2)
    expect(ks).toEqual([[9, 22], [2, 6]].sort((a, b) => a[0] - b[0]))
    expect(keySentences(toks, 2, new Set(), 2)).toEqual([[2, 6], [23, 28]])
  })
  it('finds the sentence a word belongs to', () => {
    expect(sentenceOf(toks, 2, 8)).toEqual([7, 8])
    expect(sentenceOf(toks, 2, 0)).toEqual([0, 1])
  })
})
