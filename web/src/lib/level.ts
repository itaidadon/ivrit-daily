// Level model from the spec ("Level model and milestones").
// One continuous level 1.00–8.99; the whole number is the milestone.

export const MIN_LEVEL = 1.0
export const MAX_LEVEL = 8.99

export type MilestoneId =
  | 'nevet'
  | 'shuk'
  | 'falafel'
  | 'matkot'
  | 'headline'
  | 'kibbutz'
  | 'sabraTraining'
  | 'sabra'

export interface Milestone {
  n: number
  id: MilestoneId
  emoji: string
  cefr: string
  words: [number, number]
  nikudDefault: boolean
}

export const MILESTONES: Milestone[] = [
  { n: 1, id: 'nevet', emoji: '🌱', cefr: 'Pre-A1', words: [40, 60], nikudDefault: true },
  { n: 2, id: 'shuk', emoji: '🧺', cefr: 'A1', words: [60, 90], nikudDefault: true },
  { n: 3, id: 'falafel', emoji: '🧆', cefr: 'A1+', words: [90, 130], nikudDefault: true },
  { n: 4, id: 'matkot', emoji: '🏓', cefr: 'A2', words: [130, 180], nikudDefault: true },
  { n: 5, id: 'headline', emoji: '📰', cefr: 'B1', words: [180, 240], nikudDefault: true },
  { n: 6, id: 'kibbutz', emoji: '🌾', cefr: 'B1+', words: [240, 300], nikudDefault: true },
  { n: 7, id: 'sabraTraining', emoji: '🌵', cefr: 'B2', words: [300, 380], nikudDefault: false },
  { n: 8, id: 'sabra', emoji: '🏆', cefr: 'C1', words: [380, 450], nikudDefault: false },
]

const round2 = (x: number) => Math.round(x * 100) / 100
export const clampLevel = (x: number) => round2(Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, x)))

export function milestoneFor(level: number): Milestone {
  const n = Math.min(8, Math.max(1, Math.floor(clampLevel(level))))
  return MILESTONES[n - 1]
}

/** Share of the way through the current milestone, 0..1 (drives the progress bar). */
export function milestoneProgress(level: number): number {
  const l = clampLevel(level)
  return round2(l - Math.floor(l))
}

/** Self-assessment sliders run 1..8 (same scale as milestones). */
export interface SelfAssessment {
  reading: number
  speaking: number
  writing: number
}

/**
 * Reading-led (Itai, 2026-12-09): start half a level below the reading slider, since the articles test reading
 * and starting a little easy feels good. Speaking and writing nudge it by at most ±0.5.
 */
export function startLevel(a: SelfAssessment): number {
  const other = (a.speaking + a.writing) / 2
  const nudge = Math.max(-0.5, Math.min(0.5, (other - a.reading) * 0.25))
  return clampLevel(a.reading - 0.5 + nudge)
}

export type Feedback = 'easy' | 'right' | 'hard'

/**
 * Calibration read shifts the start level by up to ±1.0.
 * tapShare = share of words the learner tapped as unknown (0..1).
 */
export function calibrate(level: number, answer: Feedback, tapShare: number): number {
  let delta = 0
  if (answer === 'easy') delta = tapShare < 0.03 ? 1.0 : 0.5
  else if (answer === 'hard') delta = tapShare > 0.15 ? -1.0 : -0.5
  else if (tapShare > 0.15) delta = -0.25
  else if (tapShare < 0.02) delta = 0.25
  return clampLevel(level + delta)
}

/** Version shown to the learner: level rounded down to the nearest half (1.0 … 8.5). */
export function versionLevel(level: number): number {
  return Math.min(8.5, Math.floor(clampLevel(level) * 2) / 2)
}

export function nikudDefaultFor(level: number): boolean {
  return milestoneFor(level).nikudDefault
}

// ---------- level movement (spec: "How the level moves") ----------

export const PASSIVE_DAILY_CAP = 0.1

export interface LevelChange {
  level: number
  delta: number
  source: 'passive' | 'feedback'
}

/**
 * New level after one article.
 * - "too easy" +0.25 / "too hard" -0.30 at once (explicit, not capped).
 * - "just right": few taps (<3% of words) +0.02..+0.04; many taps (>10%) -0.03.
 * - Passive gains are capped at +0.10 a day (passiveToday = passive gain already earned today).
 * - Passive signals never drop the level below the start of the current milestone.
 */
export function levelAfterArticle(level: number, feedback: Feedback, tapShare: number, passiveToday: number): LevelChange {
  if (feedback === 'easy') return { level: clampLevel(level + 0.25), delta: round2(clampLevel(level + 0.25) - level), source: 'feedback' }
  if (feedback === 'hard') return { level: clampLevel(level - 0.3), delta: round2(clampLevel(level - 0.3) - level), source: 'feedback' }
  let delta = 0
  if (tapShare < 0.01) delta = 0.04
  else if (tapShare < 0.02) delta = 0.03
  else if (tapShare < 0.03) delta = 0.02
  else if (tapShare > 0.1) delta = -0.03
  if (delta > 0) delta = Math.max(0, Math.min(delta, round2(PASSIVE_DAILY_CAP - passiveToday)))
  let next = clampLevel(level + delta)
  if (delta < 0) next = Math.max(next, Math.floor(level))
  return { level: next, delta: round2(next - level), source: 'passive' }
}
