import type { MotionProps } from 'framer-motion'

/**
 * Moving between steps (onboarding, lessons): the new step slides in a little, fully visible from the first frame.
 * No fade-out / fade-in: waiting for the old step to vanish left the screen empty for a moment, which read as a flash.
 */
export function stepEnter(reduce: boolean | null): Pick<MotionProps, 'initial' | 'animate' | 'transition'> {
  return { initial: reduce ? false : { x: 24 }, animate: { x: 0 }, transition: { duration: 0.18, ease: 'easeOut' } }
}

/** Show an element's entrance animation only the first time it appears in this app session, not on every return. */
const seen = new Set<string>()
export function firstTimeOnly(key: string): boolean {
  if (seen.has(key)) return false
  seen.add(key)
  return true
}
