import { describe, expect, it } from 'vitest'
import { buildGlossary, loadToday, pickVersion } from './content'

describe('content', () => {
  it('picks the learner half level, else closest below, else lowest', () => {
    const vs = [{ level: 2 }, { level: 4.5 }, { level: 7 }]
    expect(pickVersion(vs, 4.7)?.level).toBe(4.5)
    expect(pickVersion(vs, 6.9)?.level).toBe(4.5)
    expect(pickVersion(vs, 8.2)?.level).toBe(7)
    expect(pickVersion(vs, 1.2)?.level).toBe(2)
  })
  it('builds glossary tuples by token index', () => {
    const g = buildGlossary(
      [{ idx: 1, translit: 'sha-LOM', pos: 'interj', lemmas: { lemma_nikud: 'שָׁלוֹם' } }],
      [{ idx: 1, ui_lang: 'en', gloss: 'hello' }, { idx: 1, ui_lang: 'fr', gloss: 'bonjour' }],
    )
    expect(g).toEqual([null, ['שָׁלוֹם', 'sha-LOM', 'interj', 'hello', 'bonjour', '']])
  })
  it('falls back to the seed preview without a backend', async () => {
    expect((await loadToday(null, '2026-12-09', 3))[0].id).toMatch(/^seed-/)
  })
})
