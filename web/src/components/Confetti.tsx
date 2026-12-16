import { motion, useReducedMotion } from 'framer-motion'
import { useMemo } from 'react'

const COLORS = ['var(--color-sunset)', 'var(--color-pomegranate)', 'var(--color-sea)', 'var(--color-grape)', 'var(--color-lemon)']

/** A one-off burst of confetti over the whole screen (end of a lesson). Nothing moves for reduced motion. */
export default function Confetti({ pieces = 60 }: { pieces?: number }) {
  const reduce = useReducedMotion()
  const bits = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => {
        const r = (k: number) => {
          const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
          return x - Math.floor(x)
        }
        return {
          x: (r(1) - 0.5) * 140, // vw from the centre
          up: 25 + r(2) * 35, // how high the burst throws it (vh)
          delay: r(3) * 0.25,
          spin: (r(4) - 0.5) * 900,
          w: 6 + r(5) * 6,
          round: r(6) > 0.6,
          color: COLORS[i % COLORS.length],
        }
      }),
    [pieces],
  )
  if (reduce) return null
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden" data-testid="confetti">
      {bits.map((b, i) => (
        <motion.span
          key={i}
          className="absolute left-1/2 top-[55%] block"
          style={{ width: b.w, height: b.round ? b.w : b.w * 1.8, background: b.color, borderRadius: b.round ? '50%' : 2 }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{ x: [`0vw`, `${b.x * 0.6}vw`, `${b.x}vw`], y: ['0vh', `-${b.up}vh`, '60vh'], rotate: b.spin, opacity: [1, 1, 0] }}
          transition={{ duration: 2.2, delay: b.delay, ease: ['easeOut', 'easeIn'], times: [0, 0.35, 1] }}
        />
      ))}
    </div>
  )
}
