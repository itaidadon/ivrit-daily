import { describe, expect, it } from 'vitest'
import { scriptOf, translitAvailable, transliterate } from './translit'

const en = (w: string, hint?: string) => transliterate('he', w, 'en', hint)

describe('transliteration', () => {
  it('reads common words from their nikud', () => {
    expect(en('שָׁלוֹם')).toBe('sha-LOM')
    expect(en('אֲנַחְנוּ')).toBe('a-nakh-NU')
    expect(en('מִשְׁפָּחָה')).toBe('mish-pa-KHA')
    expect(en('הוּא')).toBe('hu')
    expect(en('רוּחַ')).toBe('ru-AKH')
    expect(en('יְלָדָיו')).toBe('ye-la-DAV')
    expect(en('כְּנֶסֶת')).toBe('ke-NE-set')
    expect(en('צִ׳יפְּס')).toBe('chips')
    expect(en('כָּל־הַיּוֹם')).toBe('kol ha-YOM')
  })
  it('uses penultimate stress for segolates and duals, or the glossary hint', () => {
    expect(en('בֹּקֶר')).toBe('BO-ker')
    expect(en('מַיִם')).toBe('MA-yim')
    expect(en('פָלָאפֶל', 'FA-la-fel')).toBe('FA-la-fel')
  })
  it('spells sounds for the reader language', () => {
    expect(transliterate('he', 'שָׁלוֹם', 'fr')).toBe('cha-LOM')
    expect(transliterate('he', 'חֲדָשָׁה', 'es')).toBe('ja-da-SHA')
  })
  it('falls back to the hint when a word has no nikud, and leaves numbers alone', () => {
    expect(en('גלובס', 'GLO-bes')).toBe('globes')
    expect(en('2026')).toBe('2026')
  })
  it('is offered only across scripts', () => {
    expect(scriptOf('he')).toBe('Hebr')
    expect(translitAvailable('he', 'en')).toBe(true)
    expect(translitAvailable('he', 'he')).toBe(false)
    expect(translitAvailable('fr', 'en')).toBe(false)
  })
})

describe('kol', () => {
  it('reads כָּל with a prefix as kol/khol', () => {
    expect(en('כָּל')).toBe('kol')
    expect(en('בְּכָל')).toBe('be-KHOL')
    expect(en('הַכֹּל')).toBe('ha-KOL')
  })
})
