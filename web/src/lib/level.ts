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

/** Weighted toward reading: 60% reading, 25% speaking, 15% writing. */
export function startLevel(a: SelfAssessment): number {
  return clampLevel(a.reading * 0.6 + a.speaking * 0.25 + a.writing * 0.15)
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
