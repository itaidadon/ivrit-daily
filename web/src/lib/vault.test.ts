import { describe, expect, it } from 'vitest'
import { addDays, applyEncounter, dueWords, fastTrack, newWord, type VaultWord } from './vault'

const base = { lemma: 'רְחוֹב', surface: 'רְחוֹב', translit: 're-CHOV', pos: 'noun', translation: 'street', sentence: '', articleId: 'a', tokenIdx: 0 }
const D = '2026-12-09'

describe('vault spacing', () => {
  it('schedules a new word for tomorrow', () => {
    const w = newWord(base, D)
    expect(w).toMatchObject({ status: 'new', intervalDays: 1, dueOn: '2026-12-10' })
  })
  it('climbs 1-2-4-7-14-30 on successes and becomes known', () => {
    let w = newWord(base, D)
    const seen: number[] = []
    for (let i = 0; i < 6; i++) {
      w = applyEncounter(w, i % 2 ? 'crossword_solved' : 'recall_success', D)
      seen.push(w.intervalDays)
    }
    expect(seen).toEqual([2, 4, 7, 14, 30, 30])
    expect(w.status).toBe('known')
    expect(w.dueOn).toBe(addDays(D, 30))
  })
  it('counts seeing a word in an article only as a light signal', () => {
    const w: VaultWord = { ...newWord(base, D), successes: 2, intervalDays: 4, dueOn: '2026-12-11' }
    expect(applyEncounter(w, 'seen', D)).toMatchObject({ successes: 2, intervalDays: 4, dueOn: '2026-12-11', timesSeen: 1 })
  })
  it('resets to 1 day on a lookup, a failed recall or a revealed crossword word', () => {
    let w: VaultWord = { ...newWord(base, D), successes: 3, intervalDays: 7, status: 'learning' }
    w = applyEncounter(w, 'lookup', D)
    expect(w).toMatchObject({ intervalDays: 1, successes: 3, status: 'learning' })
    expect(applyEncounter(w, 'crossword_revealed', D).intervalDays).toBe(1)
    expect(applyEncounter({ ...w, intervalDays: 7 }, 'recall_fail', D).intervalDays).toBe(1)
  })
  it('lists due words most overdue first and skips known ones', () => {
    const a = { ...newWord(base, D), lemma: 'a', dueOn: '2026-12-05' }
    const b = { ...newWord(base, D), lemma: 'b', dueOn: '2026-12-01' }
    const c: VaultWord = { ...newWord(base, D), lemma: 'c', dueOn: '2026-11-01', status: 'known' }
    const later = { ...newWord(base, D), lemma: 'd', dueOn: '2026-12-20' }
    expect(dueWords([a, b, c, later], D).map((w) => w.lemma)).toEqual(['b', 'a'])
  })
  it('becomes known only through the crossword', () => {
    let w: VaultWord = { ...newWord(base, D), successes: 6, intervalDays: 14, status: 'learning' }
    expect(applyEncounter(w, 'seen', D).status).toBe('learning')
    expect(applyEncounter(w, 'crossword_solved', D).status).toBe('known')
    w = fastTrack(newWord(base, D), D)
    expect(w).toMatchObject({ fastTrack: true, status: 'new', dueOn: '2026-12-10' })
    expect(dueWords([w], '2026-12-10')).toHaveLength(1)
    expect(applyEncounter(w, 'crossword_revealed', D)).toMatchObject({ status: 'new', fastTrack: false })
    expect(applyEncounter(w, 'crossword_solved', D)).toMatchObject({ status: 'known', fastTrack: false })
  })
})
