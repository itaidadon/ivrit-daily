import { motion, useReducedMotion } from 'framer-motion'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

// "שָׁלוֹם" split into letter clusters (letter + its nikud), in reading order.
const SHALOM = ['שָׁ', 'ל', 'וֹ', 'ם']
const BG_LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת'.split('')
const COLORS = ['#ffd23f', '#ffffff', '#ffe1d1', '#c9f6f9']

function rand(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

export default function Welcome() {
  const { t } = useTranslation()
  const nav = useNavigate()
  const reduce = useReducedMotion()
  const bg = useMemo(
    () =>
      BG_LETTERS.map((l, i) => ({
        l,
        left: rand(i) * 100,
        top: rand(i + 50) * 100,
        size: 18 + rand(i + 99) * 40,
        dur: 6 + rand(i + 7) * 8,
        color: COLORS[i % COLORS.length],
      })),
    [],
  )
  const points = t('welcome.points', { returnObjects: true }) as string[]

  return (
    <div className="relative flex min-h-full flex-col overflow-hidden bg-joy text-white">
      {/* drifting letters */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {bg.map((b, i) => (
          <motion.span
            key={i}
            className="absolute font-bold opacity-20"
            style={{ left: `${b.left}%`, top: `${b.top}%`, fontSize: b.size, color: b.color }}
            animate={reduce ? undefined : { y: [0, -24, 0], rotate: [0, 8, 0] }}
            transition={{ duration: b.dur, repeat: Infinity, ease: 'easeInOut' }}
          >
            {b.l}
          </motion.span>
        ))}
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 pt-16 text-center">
        <div className="he mb-2 flex gap-1 text-7xl font-extrabold drop-shadow-lg" style={{ fontFamily: 'var(--font-print)' }} aria-label="שָׁלוֹם">
          {SHALOM.map((c, i) => (
            <motion.span
              key={i}
              initial={reduce ? false : { opacity: 0, x: (rand(i + 3) - 0.5) * 400, y: (rand(i + 11) - 0.5) * 500, rotate: (rand(i) - 0.5) * 180, scale: 0.4 }}
              animate={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 70, damping: 12, delay: 0.15 * i }}
            >
              {c}
            </motion.span>
          ))}
        </div>
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 20, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 1.1, duration: 0.6 }}
          className="flex flex-col items-center"
        >
          <div className="mt-2 flex items-center gap-3">
            <img src="/favicon.svg" alt="" className="h-12 w-12 rounded-2xl ring-4 ring-white/40" />
            <h1 className="text-4xl font-extrabold tracking-tight">{t('app.name')}</h1>
          </div>
          <p className="mt-3 text-lg text-white/90">{t('app.tagline')}</p>
        </motion.div>

        <motion.ul
          initial={reduce ? false : 'hidden'}
          animate="show"
          variants={{ show: { transition: { staggerChildren: 0.15, delayChildren: 1.5 } } }}
          className="mt-10 space-y-3 text-left"
        >
          {points.map((p, i) => (
            <motion.li
              key={i}
              variants={{ hidden: { opacity: 0, x: -20 }, show: { opacity: 1, x: 0 } }}
              className="flex items-start gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur"
            >
              <span className="text-xl">{['📰', '🎧', '💎'][i]}</span>
              <span>{p}</span>
            </motion.li>
          ))}
        </motion.ul>
      </div>

      <motion.div
        initial={reduce ? false : { opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 2.1 }}
        className="relative z-10 mx-auto w-full max-w-md space-y-3 px-6 pb-10 pt-6"
      >
        <button className="btn w-full bg-white text-lg text-pomegranate shadow-xl" onClick={() => nav('/language')}>
          {t('welcome.cta')}
        </button>
        <button className="w-full py-2 text-white/90 underline-offset-4 hover:underline" onClick={() => nav('/signin')}>
          {t('welcome.haveAccount')}
        </button>
      </motion.div>
    </div>
  )
}
