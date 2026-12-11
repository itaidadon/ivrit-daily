import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

export interface TourStep {
  /** CSS selector of the button or area to point at */
  target: string
  text: string
}

/** Coach marks: one step at a time, a glowing blue ring around the target and a card pointing at it.
 * The ring doesn't catch clicks, so the learner can try the highlighted control before moving on. */
export default function ReaderTour({ steps, hidden, onDone, onStep }: { steps: TourStep[]; hidden?: boolean; onDone: () => void; onStep?: (target: string | null) => void }) {
  const { t } = useTranslation()
  const [n, setN] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const step = steps[n]
  useEffect(() => {
    onStep?.(step.target)
    return () => onStep?.(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.target])

  useEffect(() => {
    document.querySelector(step.target)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    // Follow the target as the page scrolls or re-lays out (nikud, script and size all change the text).
    let raf = 0
    const tick = () => {
      const r = document.querySelector(step.target)?.getBoundingClientRect() ?? null
      setRect((old) => (old && r && old.x === r.x && old.y === r.y && old.width === r.width && old.height === r.height ? old : r))
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [step.target])

  if (hidden || !rect) return null
  const pad = 6
  const vh = window.innerHeight
  const below = rect.bottom < vh * 0.55
  const arrowX = Math.min(Math.max(rect.left + rect.width / 2, 32), window.innerWidth - 32)
  const last = n === steps.length - 1

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed z-50 animate-tour-glow rounded-2xl border-[3px] border-sky transition-all duration-300"
        style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
      />
      <motion.div
        key={n}
        role="dialog"
        aria-label={t('reader.tourStep', { n: n + 1, total: steps.length })}
        initial={{ opacity: 0, y: below ? -8 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="fixed inset-x-4 z-50 mx-auto max-w-md rounded-3xl bg-white p-4 shadow-2xl"
        style={below ? { top: rect.bottom + pad + 14 } : { bottom: vh - rect.top + pad + 14 }}
      >
        <span
          aria-hidden
          className="absolute h-4 w-4 rotate-45 bg-white"
          style={{ left: arrowX - 16 - 8, ...(below ? { top: -8 } : { bottom: -8 }) }}
        />
        <div className="flex items-start justify-between gap-3">
          <p className="text-base leading-snug">{step.text}</p>
          <button onClick={onDone} className="-mt-1 -mr-1 px-2 text-xl text-ink/40" aria-label={t('reader.tourClose')}>
            ×
          </button>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs text-ink/50">{t('reader.tourStep', { n: n + 1, total: steps.length })}</span>
          <div className="flex gap-2">
            {n > 0 && (
              <button className="btn-ghost px-4 py-2 text-sm" onClick={() => setN(n - 1)}>
                {t('reader.tourBack')}
              </button>
            )}
            <button className="btn bg-joy px-5 py-2 text-sm text-white" onClick={() => (last ? onDone() : setN(n + 1))}>
              {last ? t('reader.tourDone') : t('reader.tourNext')}
            </button>
          </div>
        </div>
      </motion.div>
    </>
  )
}
