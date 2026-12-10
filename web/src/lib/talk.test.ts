import { describe, expect, it } from 'vitest'
import { firstSeen, markUsed, talkAllowance, talkUnlocked, usedDays } from './talk'

function mem(): Storage {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size } }
}

describe('talk allowance', () => {
  it('gives one talk a day in the first week, then Plus only', () => {
    expect(talkAllowance({ firstSeen: '2026-12-10', today: '2026-12-10', usedDays: [], isPlus: false })).toBe('ok')
    expect(talkAllowance({ firstSeen: '2026-12-10', today: '2026-12-10', usedDays: ['2026-12-10'], isPlus: false })).toBe('usedToday')
    expect(talkAllowance({ firstSeen: '2026-12-10', today: '2026-12-16', usedDays: ['2026-12-10'], isPlus: false })).toBe('ok')
    expect(talkAllowance({ firstSeen: '2026-12-10', today: '2026-12-17', usedDays: [], isPlus: false })).toBe('plusOnly')
    expect(talkAllowance({ firstSeen: '2026-12-01', today: '2026-12-17', usedDays: ['2026-12-17'], isPlus: true })).toBe('ok')
  })
  it('remembers the first day and the days used', () => {
    const s = mem()
    expect(firstSeen('2026-12-10', s)).toBe('2026-12-10')
    expect(firstSeen('2026-12-12', s)).toBe('2026-12-10')
    markUsed('2026-12-10', s)
    markUsed('2026-12-10', s)
    expect(usedDays(s)).toEqual(['2026-12-10'])
  })
})

describe('talk unlock', () => {
  it('opens only when every article of the day is read', () => {
    expect(talkUnlocked(['a', 'b', 'c'], ['a', 'b'])).toBe(false)
    expect(talkUnlocked(['a', 'b', 'c'], ['c', 'a', 'b', 'x'])).toBe(true)
    expect(talkUnlocked([], [])).toBe(false)
  })
})
