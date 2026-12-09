import { describe, expect, it } from 'vitest'
import { calibrate, clampLevel, milestoneFor, milestoneProgress, nikudDefaultFor, startLevel, versionLevel } from './level'

describe('level model', () => {
  it('weights self-assessment 60/25/15 toward reading', () => {
    expect(startLevel({ reading: 4, speaking: 2, writing: 2 })).toBe(3.2)
    expect(startLevel({ reading: 1, speaking: 1, writing: 1 })).toBe(1)
    expect(startLevel({ reading: 8, speaking: 8, writing: 8 })).toBe(8)
  })
  it('clamps to 1.00–8.99', () => {
    expect(clampLevel(0.2)).toBe(1)
    expect(clampLevel(12)).toBe(8.99)
  })
  it('calibration moves at most ±1.0', () => {
    expect(calibrate(3, 'easy', 0)).toBe(4)
    expect(calibrate(3, 'easy', 0.1)).toBe(3.5)
    expect(calibrate(3, 'hard', 0.3)).toBe(2)
    expect(calibrate(3, 'hard', 0.05)).toBe(2.5)
    expect(calibrate(3, 'right', 0.05)).toBe(3)
    expect(calibrate(1, 'hard', 0.5)).toBe(1)
  })
  it('maps level to milestone, progress and nikud default', () => {
    expect(milestoneFor(1).id).toBe('nevet')
    expect(milestoneFor(4.7).id).toBe('matkot')
    expect(milestoneFor(8.99).id).toBe('sabra')
    expect(milestoneProgress(4.37)).toBe(0.37)
    expect(nikudDefaultFor(6.9)).toBe(true)
    expect(nikudDefaultFor(7.0)).toBe(false)
  })
  it('picks the shared version rounded down to the half level', () => {
    expect(versionLevel(3.74)).toBe(3.5)
    expect(versionLevel(3.2)).toBe(3)
    expect(versionLevel(8.99)).toBe(8.5)
  })
})
