import { describe, expect, it } from 'vitest'
import { defaultProfile, fromRow, LocalBackend, toRow } from './backend'

describe('LocalBackend (demo mode)', () => {
  it('creates a random learner code, saves and deletes everything', async () => {
    localStorage.clear()
    localStorage.setItem('ivrit.uiLang', 'fr')
    const b = new LocalBackend(localStorage)
    const s = await b.startDemo()
    expect(s.learnerCode).toMatch(/^[0-9a-f-]{36}$/)
    const p = { ...defaultProfile(s.learnerCode, 'fr'), level: 3.2, onboarded: true }
    await b.saveProfile(p)
    expect(await b.loadProfile()).toEqual(p)
    await b.deleteAllData()
    expect(await b.getSession()).toBeNull()
    expect(await b.loadProfile()).toBeNull()
    expect(localStorage.getItem('ivrit.uiLang')).toBe('fr')
  })
  it('round-trips profile rows without identity fields', () => {
    const p = defaultProfile('00000000-0000-4000-8000-000000000000', 'es')
    const row = toRow(p)
    expect(Object.keys(row)).not.toContain('email')
    expect(fromRow(row)).toEqual(p)
  })
})
