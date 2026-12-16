import { describe, expect, it } from 'vitest'
import { firstTimeOnly, stepEnter } from './motion'

describe('motion helpers', () => {
  it('steps never start invisible, so moving between them cannot blank the screen', () => {
    const m = stepEnter(false)
    expect(m.initial).toEqual({ x: 24 })
    expect(JSON.stringify(m)).not.toContain('opacity')
    expect(stepEnter(true).initial).toBe(false)
  })
  it('plays an entrance only the first time per key', () => {
    expect(firstTimeOnly('t-a')).toBe(true)
    expect(firstTimeOnly('t-a')).toBe(false)
    expect(firstTimeOnly('t-b')).toBe(true)
  })
})
