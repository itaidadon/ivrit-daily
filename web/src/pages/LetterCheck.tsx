import { motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import ActionBar from '../components/ActionBar'
import { translitText } from '../lib/core'
import { CHECK_PASS, letterCheck, passed } from '../lib/letterCheck'
import { inTrack } from '../lib/track'
import { useTrack } from '../lib/useTrack'

/** The 1-minute letter check: one word from each letter lesson, found by its sound. Passing marks the letter lessons
 *  as done and opens the survival units. */
export default function LetterCheck() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage ?? 'en'
  const nav = useNavigate()
  const [track, saveTrack] = useTrack()
  const [round, setRound] = useState(0)
  const items = useMemo(() => letterCheck(`${Date.now()}-${round}`), [round])
  const [at, setAt] = useState(-1) // -1: intro, items.length: result
  const [right, setRight] = useState(0)
  const [chosen, setChosen] = useState<string | null>(null)

  if (track === undefined) return null
  if (!inTrack(track)) return <Navigate to="/today" replace />

  const item = items[at]
  const done = at >= items.length
  const pass = passed(right)

  function choose(o: string) {
    if (chosen) return
    setChosen(o)
    if (o === item.answer) setRight((n) => n + 1)
    setTimeout(() => {
      setChosen(null)
      setAt((i) => i + 1)
    }, 700)
  }

  async function finish() {
    if (pass && track) await saveTrack({ ...track, skipLetters: true, updatedAt: new Date().toISOString() })
    nav('/today')
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 py-6">
      <div className="flex items-center gap-3">
        <Link to="/today" className="text-2xl text-ink/50" aria-label={t('aleph.close')}>
          ✕
        </Link>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/10">
          <motion.div className="h-full bg-joy" animate={{ width: `${(Math.max(0, at) / items.length) * 100}%` }} />
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6 text-center">
        {at < 0 && (
          <>
            <div className="text-6xl">📖</div>
            <h1 className="text-3xl font-extrabold">{t('aleph.check.title')}</h1>
            <p className="text-ink/70">{t('aleph.check.intro', { count: items.length, pass: CHECK_PASS })}</p>
          </>
        )}
        {item && (
          <>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">{t('aleph.stepOf', { n: at + 1, total: items.length })}</p>
            <h1 className="text-2xl font-extrabold">{t('aleph.pick', { sound: translitText(item.answer, lang, item.hint) })}</h1>
            <div className="grid w-full grid-cols-2 gap-3" role="radiogroup">
              {item.options.map((o) => {
                const isRight = chosen && o === item.answer
                const missed = chosen === o && o !== item.answer
                return (
                  <button
                    key={o}
                    role="radio"
                    aria-checked={chosen === o}
                    onClick={() => choose(o)}
                    className={`card py-4 transition ${isRight ? 'bg-sea/10 ring-2 ring-sea' : ''} ${missed ? 'opacity-40' : ''}`}
                  >
                    <span lang="he" dir="rtl" className="he he-print text-4xl font-bold">
                      {o}
                    </span>
                  </button>
                )
              })}
            </div>
          </>
        )}
        {done && (
          <>
            <div className="text-6xl">{pass ? '🎉' : '🌱'}</div>
            <h1 className="text-3xl font-extrabold">{t(pass ? 'aleph.check.passTitle' : 'aleph.check.failTitle')}</h1>
            <p className="text-ink/70">{t(pass ? 'aleph.check.passBody' : 'aleph.check.failBody', { right, total: items.length })}</p>
          </>
        )}
      </div>

      <ActionBar>
        {at < 0 ? (
          <button className="btn-primary w-full py-4" onClick={() => setAt(0)}>
            {t('aleph.start')}
          </button>
        ) : done ? (
          <div className="grid gap-3">
            {!pass && (
              <button
                className="btn-ghost w-full py-3"
                onClick={() => {
                  setRound((r) => r + 1)
                  setRight(0)
                  setAt(0)
                }}
              >
                {t('aleph.check.again')}
              </button>
            )}
            <button className="btn w-full bg-joy py-4 text-white shadow-lg" onClick={() => void finish()}>
              {t(pass ? 'aleph.check.toUnits' : 'aleph.finish')}
            </button>
          </div>
        ) : (
          <p className="h-6 text-center font-semibold" aria-live="polite">
            {chosen ? (chosen === item.answer ? `✓ ${t('aleph.correct')}` : t('aleph.check.itWas', { word: item.answer })) : ''}
          </p>
        )}
      </ActionBar>
    </div>
  )
}
