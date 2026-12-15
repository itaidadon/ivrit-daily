import { describe, expect, it } from 'vitest'
import { checkStroke, resample, strokeStart, type Stroke } from './strokes'

// A simple two-stroke shape like ד: a roof drawn right to left, then a leg drawn down.
const roof: Stroke = [{ x: 80, y: 20 }, { x: 20, y: 20 }]
const leg: Stroke = [{ x: 70, y: 20 }, { x: 70, y: 85 }]
const model = [roof, leg]
const wobble = (s: Stroke, dy = 4): Stroke => resample(s, 10).map((p, i) => ({ x: p.x, y: p.y + (i % 2 ? dy : -dy) }))

describe('checking a traced stroke', () => {
  it('accepts a slightly wobbly stroke in the right place and direction', () => {
    expect(checkStroke(model, 0, wobble(roof))).toBe('ok')
    expect(checkStroke(model, 1, wobble(leg))).toBe('ok')
  })

  it('says when a stroke is drawn backwards', () => {
    expect(checkStroke(model, 0, [...roof].reverse())).toBe('direction')
    expect(checkStroke(model, 1, [...leg].reverse())).toBe('direction')
  })

  it('says when a later stroke is drawn first', () => {
    expect(checkStroke(model, 0, leg)).toBe('order')
  })

  it('rejects a stroke far from the letter, and anything after the last stroke', () => {
    expect(checkStroke(model, 0, [{ x: 10, y: 90 }, { x: 40, y: 60 }])).toBe('off')
    expect(checkStroke(model, 2, roof)).toBe('off')
  })

  it('checks only the position of a dot', () => {
    const dot: Stroke = [{ x: 50, y: 50 }]
    expect(checkStroke([dot], 0, [{ x: 53, y: 48 }, { x: 52, y: 50 }])).toBe('ok')
    expect(checkStroke([dot], 0, [{ x: 90, y: 90 }])).toBe('off')
  })

  it('finds where a stroke starts and which way it goes', () => {
    const s = strokeStart(roof)
    expect(s.at).toEqual({ x: 80, y: 20 })
    expect(Math.abs(s.angle)).toBeCloseTo(180)
    expect(strokeStart(leg).angle).toBeCloseTo(90)
  })
})
