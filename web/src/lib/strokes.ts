/** Checking a letter traced with a finger, one stroke at a time.
 *
 *  A letter's strokes are polylines in a 100 x 100 box (x to the right, y down), in the order they
 *  are written, each point list running in the direction of the pen. The learner draws one stroke;
 *  we compare it with the stroke expected next and say whether it was right, drawn backwards, one
 *  of the other strokes (wrong order), or not close to any stroke. */

export type Point = { x: number; y: number }
export type Stroke = Point[]
export type StrokeResult = 'ok' | 'direction' | 'order' | 'off'

/** How far (in box units, on average) a drawn stroke may stray from the model and still count. */
export const TOLERANCE = 14
const SAMPLES = 24

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function length(s: Stroke): number {
  let n = 0
  for (let i = 1; i < s.length; i++) n += dist(s[i - 1], s[i])
  return n
}

/** Evenly spaced points along a stroke, so strokes drawn at different speeds compare fairly. */
export function resample(s: Stroke, n = SAMPLES): Stroke {
  if (s.length === 0) return []
  if (s.length === 1) return Array.from({ length: n }, () => ({ ...s[0] }))
  const step = length(s) / (n - 1)
  if (step === 0) return Array.from({ length: n }, () => ({ ...s[0] }))
  const out: Stroke = [{ ...s[0] }]
  let carried = 0
  for (let i = 1; i < s.length && out.length < n; i++) {
    let a = s[i - 1]
    const b = s[i]
    let seg = dist(a, b)
    while (carried + seg >= step && out.length < n) {
      const t = (step - carried) / seg
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      out.push(p)
      seg -= step - carried
      a = p
      carried = 0
    }
    carried += seg
  }
  while (out.length < n) out.push({ ...s[s.length - 1] })
  return out
}

/** Average distance between matching points of two strokes, after resampling both. */
export function strokeDistance(a: Stroke, b: Stroke): number {
  const ra = resample(a)
  const rb = resample(b)
  return ra.reduce((sum, p, i) => sum + dist(p, rb[i]), 0) / ra.length
}

const reversed = (s: Stroke) => [...s].reverse()

/** Dots and very short strokes have no useful direction: only their position counts. */
const isDot = (s: Stroke) => length(s) < 8

/** Judge one drawn stroke against the letter's strokes, given how many were already drawn right. */
export function checkStroke(model: Stroke[], doneCount: number, drawn: Stroke, tol = TOLERANCE): StrokeResult {
  const want = model[doneCount]
  if (!want || drawn.length === 0) return 'off'
  if (isDot(want)) {
    const c = want[0]
    if (drawn.every((p) => dist(p, c) <= tol)) return 'ok'
  } else {
    // Short strokes can sit within the tolerance both ways round: the closer way decides.
    const fwd = strokeDistance(drawn, want)
    const back = strokeDistance(drawn, reversed(want))
    if (fwd <= tol && fwd <= back) return 'ok'
    if (back <= tol) return 'direction'
  }
  const later = model.slice(doneCount + 1)
  if (later.some((s) => strokeDistance(drawn, s) <= tol || strokeDistance(drawn, reversed(s)) <= tol)) return 'order'
  return 'off'
}

/** Where a stroke starts, and the direction it heads, for the start dot and arrow on the guide. */
export function strokeStart(s: Stroke): { at: Point; angle: number } {
  const r = resample(s, 8)
  const a = r[0]
  const b = r[Math.min(2, r.length - 1)]
  return { at: a, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI }
}

const f = (n: number) => n.toFixed(1)

/** SVG path for a stroke, for drawing the guide and animating the pen: a smooth curve through its points
 *  (Catmull-Rom as cubic Béziers), so the guide looks handwritten rather than angular. */
export function strokePath(s: Stroke): string {
  if (s.length < 3) return s.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)} ${f(p.y)}`).join(' ')
  let d = `M${f(s[0].x)} ${f(s[0].y)}`
  for (let i = 0; i < s.length - 1; i++) {
    const p0 = s[Math.max(0, i - 1)]
    const p1 = s[i]
    const p2 = s[i + 1]
    const p3 = s[Math.min(s.length - 1, i + 2)]
    d += ` C${f(p1.x + (p2.x - p0.x) / 6)} ${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)} ${f(p2.y)}`
  }
  return d
}

/** Straight segments, for the learner's own ink (many close points, no smoothing needed). */
export const inkPath = (s: Stroke) => s.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)} ${f(p.y)}`).join(' ')
