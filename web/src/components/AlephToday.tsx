import { motion } from 'framer-motion'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CORE_UNITS, LETTER_LESSONS, type AlephLesson, type Gloss } from '../content/aleph'
import { firstTimeOnly } from '../lib/motion'
import { canOpen, hasContent, isDone, nextLesson, trackProgress, type TrackState } from '../lib/track'

/** Today during the Aleph starter track: the next lesson on top, then the whole path. */
export default function AlephToday({ track }: { track: TrackState }) {
  const { t, i18n } = useTranslation()
  const lang = (i18n.resolvedLanguage ?? 'en') as keyof Gloss
  const next = nextLesson(track)
  const pct = Math.round(trackProgress(track) * 100)
  const [lockedHint, setLockedHint] = useState(false)
  // The lesson card rises in on the first visit only; coming back from a lesson it is simply there.
  const [rise] = useState(() => firstTimeOnly('aleph-today'))
  // Someone who can already read is offered the letter check until they have finished the letters phase.
  const inLetters = next?.phase === 1
  const label = (l: AlephLesson) => t(l.phase === 1 ? 'aleph.lessonN' : 'aleph.unitN', { n: l.n })

  return (
    <section className="mt-4 space-y-4" aria-label={t('aleph.name')}>
      {next && hasContent(next) ? (
        <motion.div initial={rise ? { opacity: 0, y: 16 } : false} animate={{ opacity: 1, y: 0 }}>
          <Link to={`/lesson/${next.id}`} className="block rounded-3xl bg-gradient-to-br from-sunset to-pomegranate p-5 text-white shadow-lg transition hover:-translate-y-0.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/90">
              🌰 {t('aleph.yourLesson')} · {label(next)}
            </p>
            <h2 className="mt-2 text-2xl font-extrabold">{next.title[lang]}</h2>
            <span className="mt-4 inline-block rounded-full bg-white px-5 py-2 font-bold text-pomegranate">{t('aleph.start')} →</span>
          </Link>
        </motion.div>
      ) : (
        <div className="rounded-3xl bg-white p-5 shadow ring-1 ring-ink/10">
          <p className="text-3xl">🌱</p>
          <p className="mt-2 font-bold">{t('aleph.soon')}</p>
        </div>
      )}

      {inLetters && (
        <Link to="/letter-check" className="block rounded-3xl bg-white p-4 shadow ring-1 ring-ink/10 transition hover:-translate-y-0.5">
          <p className="font-bold">📖 {t('aleph.check.offerTitle')}</p>
          <p className="mt-1 text-sm text-ink/60">{t('aleph.check.offerBody')}</p>
          <span className="mt-2 inline-block text-sm font-bold text-sea">{t('aleph.check.offerCta')} →</span>
        </Link>
      )}

      <div className="rounded-3xl bg-white p-4 shadow ring-1 ring-ink/10">
        <div className="flex items-center justify-between">
          <h2 className="font-extrabold">
            {t('aleph.name')} <span className="text-sm font-semibold text-ink/50">· {t('aleph.free')}</span>
          </h2>
          <span className="text-sm font-bold text-sea">{pct}%</span>
        </div>
        {[
          ['aleph.phase1', LETTER_LESSONS],
          ['aleph.phase2', CORE_UNITS],
        ].map(([title, list]) => (
          <div key={title as string} className="mt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">{t(title as string)}</p>
            <ol className="mt-2 flex flex-wrap gap-2">
              {(list as AlephLesson[]).map((l) => {
                const done = isDone(track, l)
                const open = canOpen(track, l)
                const cls = `grid h-10 w-10 place-items-center rounded-full text-sm font-bold ${done ? 'bg-sea text-white' : open ? 'bg-sunset text-white ring-4 ring-sunset/30' : 'bg-ink/5 text-ink/40'}`
                return (
                  <li key={l.id} title={`${label(l)} · ${l.title[lang]}`}>
                    {open ? (
                      <Link to={`/lesson/${l.id}`} className={cls} aria-label={`${label(l)} · ${l.title[lang]}`}>
                        {done ? '✓' : l.n}
                      </Link>
                    ) : (
                      <button type="button" className={cls} aria-label={`${label(l)} · ${l.title[lang]}`} onClick={() => setLockedHint(l.phase === 2 && inLetters)}>
                        {l.n}
                      </button>
                    )}
                  </li>
                )
              })}
            </ol>
            {lockedHint && title === 'aleph.phase2' && (
              <p className="mt-2 text-sm text-ink/60" role="status">
                {t('aleph.lockedUnits')}{' '}
                <Link to="/letter-check" className="font-bold text-sea underline">
                  {t('aleph.check.offerCta')}
                </Link>
              </p>
            )}
          </div>
        ))}
      </div>
      <p className="text-center text-sm text-ink/50">{t('aleph.noArticles')}</p>
    </section>
  )
}
