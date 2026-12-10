import { describe, expect, it } from 'vitest'
import { defaultProfile } from './backend'
import { clearPending, helpFor, readPending, stepsFor, storePending } from './onboarding'

describe('onboarding flow', () => {
  it('asks to save progress only when trying without an account in an accounts build', () => {
    expect(stepsFor(true).at(-1)).toBe('save')
    expect(stepsFor(false)).not.toContain('save')
    expect(stepsFor(false).indexOf('try')).toBeGreaterThan(stepsFor(false).indexOf('self'))
  })

  it('answers the learner’s own pains, at most 3, in list order', () => {
    expect(helpFor(['time', 'boring'])).toEqual(['boring', 'time'])
    expect(helpFor(['boring', 'nikud', 'forget', 'speak'])).toHaveLength(3)
    expect(helpFor([])).toEqual(['boring', 'forget', 'news'])
  })

  it('hands the onboarding result to the new account, re-keyed to its learner code', () => {
    localStorage.clear()
    storePending({ ...defaultProfile('device-code', 'fr'), level: 3.2 })
    const p = readPending('account-code')!
    expect(p).toMatchObject({ learnerCode: 'account-code', level: 3.2, uiLang: 'fr', onboarded: true })
    clearPending()
    expect(readPending('account-code')).toBeNull()
  })
})

describe('nickname', () => {
  it('is tidied and capped', async () => {
    const { cleanNickname } = await import('./nickname')
    expect(cleanNickname('  Noa   Levi ')).toBe('Noa Levi')
    expect(cleanNickname('x'.repeat(50))).toHaveLength(30)
  })
  it('is the first onboarding step', () => {
    expect(stepsFor(false)[0]).toBe('name')
  })
})
