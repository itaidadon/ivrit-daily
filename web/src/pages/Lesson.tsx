import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import type { AlephStep, Gloss } from '../content/aleph'
import { canOpen, completeLesson, LESSON_READ_PREFIX, lessonById } from '../lib/track'
import { transliterate } from '../lib/translit'
import { useTrack } from '../lib/useTrack'
import { isoDate } from '../lib/vault'
import { useApp } from '../state'
import { useAlephPlayer } from '../lib/alephPlayer'

type Player = ReturnType<typeof useAlephPlayer>

type Lang = keyof Gloss

/** One Aleph lesson: a short list of steps (meet a letter, read a word, pick what it says), then a celebration. */
export default function Lesson() {
  const { id = '' } = useParams()
  const { t, i18n } = useTranslation()
  const { api, profile } = useApp()
  const player = useAlephPlayer(profile?.voicePref ?? 'dalit')
  const nav = useNavigate()
  const reduce = useReducedMotion()
  const [track, saveTrack] = useTrack()
  const [at, setAt] = useState(0)
  const [solved, setSolved] = useState(false)
  const lang = (i18n.resolvedLanguage ?? 'en') as Lang
  const lesson = lessonById(id)

  if (track === undefined) return null
  if (!track || !lesson || !canOpen(track, lesson)) return <Navigate to="/today" replace />
  const state = track

  const steps = lesson.steps
  const step = steps[at]
  const last = at === steps.length - 1
  // Phrases are transliterated word by word; a stress hint belongs to the first word.
  const tr = (word: string, hint?: string) =>
    word
      .split(/\s+/)
      .map((w, i) => transliterate('he', w, lang, i === 0 ? hint : undefined))
      .join(' ')
  const needsAnswer = step.kind === 'pick' && !solved

  async function finish() {
    await saveTrack(completeLesson(state, lesson!.id, new Date()))
    // A lesson is the day's activity too: it keeps the streak going.
    await api.markRead(`${LESSON_READ_PREFIX}${lesson!.id}`, isoDate(new Date()))
    nav('/today')
  }

  function next() {
    setSolved(false)
    setAt((i) => Math.min(steps.length - 1, i + 1))
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 py-6">
      <div className="flex items-center gap-3">
        <Link to="/today" className="text-2xl text-ink/50" aria-label={t('aleph.close')}>
          ✕
        </Link>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-label={t('aleph.stepOf', { n: at + 1, total: steps.length })} aria-valuenow={at + 1} aria-valuemax={steps.length}>
          <motion.div className="h-full bg-joy" animate={{ width: `${((at + 1) / steps.length) * 100}%` }} />
        </div>
      </div>
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink/50">
        {t(lesson.phase === 1 ? 'aleph.lessonN' : 'aleph.unitN', { n: lesson.n })} · {lesson.title[lang]}
      </p>

      <AnimatePresence mode="wait">
        <motion.div key={at} initial={reduce ? false : { opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="flex flex-1 flex-col items-center justify-center gap-5 py-6 text-center">
          <StepView step={step} lang={lang} tr={tr} player={player} onSolved={() => setSolved(true)} solved={solved} />
        </motion.div>
      </AnimatePresence>

      {last ? (
        <button className="btn bg-joy py-4 text-white shadow-lg" onClick={() => void finish()}>
          {t('aleph.finish')}
        </button>
      ) : (
        <button className="btn-primary py-4" disabled={needsAnswer} onClick={next}>
          {t('aleph.next')}
        </button>
      )}
    </div>
  )
}

function StepView({ step, lang, tr, player, solved, onSolved }: { step: AlephStep; lang: Lang; tr: (w: string, hint?: string) => string; player: Player; solved: boolean; onSolved: () => void }) {
  const { t } = useTranslation()
  const [meaning, setMeaning] = useState(false)
  const [wrong, setWrong] = useState<Set<string>>(new Set())
  // Words, phrases and the sound to find play once when the step opens (and again on tap).
  const auto = step.kind === 'read' || step.kind === 'done' ? step.word : step.kind === 'pick' ? step.answer : null
  const { ready, play } = player
  useEffect(() => {
    if (ready && auto) play(auto)
  }, [ready, auto, play])

  switch (step.kind) {
    case 'meet':
      return (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-sunset">{t('aleph.meet')}</p>
          <div className="flex items-end justify-center gap-8" lang="he" dir="rtl">
            <figure>
              <span className="he he-print block text-9xl font-bold leading-none">{step.letter}</span>
              <figcaption className="mt-2 text-xs text-ink/50">{t('aleph.printed')}</figcaption>
            </figure>
            <figure>
              <span className="he he-cursive block text-8xl leading-none text-grape">{step.letter}</span>
              <figcaption className="mt-2 text-xs text-ink/50">{t('aleph.handwritten')}</figcaption>
            </figure>
          </div>
          <h1 className="text-3xl font-extrabold">
            {step.name} · <span className="text-sunset">{step.sound === '—' ? t('aleph.silent') : step.sound}</span>
          </h1>
          <Syllables list={step.syllables} tr={tr} player={player} />
          {step.final && (
            <p className="rounded-2xl bg-white px-4 py-2 ring-1 ring-ink/10">
              {t('aleph.finalForm')}:{' '}
              <span lang="he" dir="rtl" className="he he-print text-3xl font-bold">
                {step.final}
              </span>
            </p>
          )}
          {step.note && <p className="text-ink/70">{step.note[lang]}</p>}
        </>
      )
    case 'vowel':
      return (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-sea">{t(step.sign ? 'aleph.sign' : 'aleph.vowel')}</p>
          <h1 className="text-3xl font-extrabold">
            {step.name}
            {step.sound !== '—' && (
              <>
                {' '}
                · <span className="text-sea">{step.sound}</span>
              </>
            )}
          </h1>
          <Syllables list={step.syllables} tr={tr} player={player} big />
          {step.note && <p className="text-ink/70">{step.note[lang]}</p>}
        </>
      )
    case 'read':
      return (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-grape">{t('aleph.read')}</p>
          <Word word={step.word} sub={tr(step.word, step.hint)} player={player} />
          {meaning ? (
            <p className="text-2xl font-bold">{step.meaning[lang]}</p>
          ) : (
            <button className="btn-ghost" onClick={() => setMeaning(true)}>
              {t('aleph.showMeaning')}
            </button>
          )}
        </>
      )
    case 'pick':
      return (
        <>
          <h1 className="text-2xl font-extrabold">{t('aleph.pick', { sound: tr(step.answer, step.hint) })}</h1>
          {player.has(step.answer) && (
            <button className="btn-ghost text-2xl" onClick={() => player.play(step.answer)} aria-label={t('aleph.listen')}>
              🔊
            </button>
          )}
          <div className="grid w-full gap-3" role="radiogroup">
            {step.options.map((o) => {
              const right = solved && o === step.answer
              const out = wrong.has(o)
              return (
                <button
                  key={o}
                  role="radio"
                  aria-checked={right}
                  disabled={solved || out}
                  onClick={() => (o === step.answer ? onSolved() : setWrong(new Set([...wrong, o])))}
                  className={`card py-3 transition ${right ? 'ring-2 ring-sea bg-sea/10' : ''} ${out ? 'opacity-40' : ''}`}
                >
                  <span lang="he" dir="rtl" className="he he-print text-4xl font-bold">
                    {o}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="h-6 font-semibold" aria-live="polite">
            {solved ? `✓ ${t('aleph.correct')}` : wrong.size ? t('aleph.tryAgain') : ''}
          </p>
        </>
      )
    case 'done':
      return (
        <>
          <div className="text-6xl">🎉</div>
          <h1 className="text-3xl font-extrabold">{t('aleph.doneTitle', { word: tr(step.word) })}</h1>
          <Word word={step.word} sub={tr(step.word)} player={player} />
          <p className="text-xl text-ink/70">{step.meaning[lang]}</p>
        </>
      )
  }
}

function Word({ word, sub, player }: { word: string; sub: string; player: Player }) {
  const { t } = useTranslation()
  const words = word.split(/\s+/)
  const on = player.playing?.text === word ? player.playing.word : -1
  return (
    <div>
      <p lang="he" dir="rtl" className="he he-print text-6xl font-bold">
        {words.map((w, i) => (
          <span key={i} className={`rounded-xl px-1 transition-colors ${i === on ? 'bg-lemon/70' : ''}`}>
            {w}
            {i < words.length - 1 ? ' ' : ''}
          </span>
        ))}
      </p>
      <p className="mt-1 font-mono text-lg text-ink/60">{sub}</p>
      {player.has(word) && (
        <button className="btn-ghost mt-3 text-2xl" onClick={() => player.play(word)} aria-label={t('aleph.listen')}>
          🔊
        </button>
      )}
    </div>
  )
}

function Syllables({ list, tr, player, big }: { list: string[]; tr: (w: string) => string; player: Player; big?: boolean }) {
  return (
    <ul className="flex flex-wrap justify-center gap-3">
      {list.map((s) => (
        <li key={s}>
          <button
            className={`rounded-2xl bg-white px-4 py-2 ring-1 ring-ink/10 transition ${player.playing?.text === s ? 'bg-lemon/60 ring-2 ring-lemon' : ''}`}
            onClick={() => player.play(s)}
            disabled={!player.has(s)}
          >
            <span lang="he" dir="rtl" className={`he he-print block font-bold ${big ? 'text-6xl' : 'text-4xl'}`}>
              {s}
            </span>
            <span className="font-mono text-ink/60">
              {player.has(s) ? '🔊 ' : ''}
              {tr(s)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
