import { describe, expect, it } from 'vitest'
import { streak } from './stats'

describe('streak', () => {
  it('counts back from today, or from yesterday before today is read', () => {
    expect(streak(['2026-12-07', '2026-12-08', '2026-12-09'], '2026-12-09')).toBe(3)
    expect(streak(['2026-12-07', '2026-12-08'], '2026-12-09')).toBe(2)
    expect(streak(['2026-12-05', '2026-12-08', '2026-12-09'], '2026-12-09')).toBe(2)
    expect(streak(['2026-12-06'], '2026-12-09')).toBe(0)
  })
})
