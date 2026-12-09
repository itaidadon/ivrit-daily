import { addDays } from './vault'

/** Consecutive reading days ending today, or ending yesterday if today has no read yet. */
export function streak(dates: string[], today: string): number {
  const set = new Set(dates)
  let d = set.has(today) ? today : addDays(today, -1)
  let n = 0
  while (set.has(d)) {
    n++
    d = addDays(d, -1)
  }
  return n
}
