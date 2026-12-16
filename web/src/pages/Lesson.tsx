import { motion, useReducedMotion } from 'framer-motion'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import type { AlephStep, Gloss } from '../content/aleph'
import { canOpen, completeLesson, LESSON_READ_PREFIX, lessonById } from '../lib/track'
import { useTrack } from '../lib/useTrack'
import { stepEnter } from '../lib/motion'
import { isoDate } from '../lib/vault'
import { useApp } from '../state'
import { useAlephPlayer } from '../lib/alephPlayer'
import { planBonus, planLesson, shuffle } from '../lib/lessonPlan'
import TraceLetter from '../components/TraceLetter'
import { SPEAKERS, type Scene } from '../content/alephCore'
import { letterVaultWords, translitText, unitVaultWords } from '../lib/core'
import ShadowSheet from '../components/ShadowSheet'
import ActionBar from '../components/ActionBar'
import RuledLetters from '../components/RuledLetters'
import Confetti from '../components/Confetti'
import { transcriber } from '../lib/stt'
import { roleplaysDone } from '../lib/talk'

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
  // Steps answered so far, so going back to one doesn't ask for it again.
  const [answered, setAnswered] = useState<Set<number>>(new Set())
  const solved = answered.has(at)
  const lang = (i18n.resolvedLanguage ?? 'en') as Lang
  const lesson = lessonById(id)
  const [extra, setExtra] = useState(false)
  const steps = useMemo(() => (lesson ? [...planLesson(lesson), ...(extra ? planBonus(lesson) : [])] : []), [lesson, extra])
  const onSolved = useCallback(() => setAnswered((s) => new Set([...s, at])), [at])
  // Load the lesson's clips up front so a tap on a letter or word sounds right away.
  const { preload } = player
  useEffect(() => {
    if (lesson) preload(JSON.stringify([steps, lesson.bonus ?? []]))
  }, [preload, steps, lesson])

  if (track === undefined) return null
  if (!track || !lesson || !canOpen(track, lesson)) return <Navigate to="/today" replace />
  const state = track

  const step = steps[at]
  const last = at === steps.length - 1
  // Phrases and scene lines are transliterated word by word, each with its stress hint (given, or the taught word's).
  const tr = (word: string, hint?: string) => translitText(word, lang, hint)
  const needsAnswer = ['pick', 'write', 'hear', 'match', 'build'].includes(step.kind) && !solved

  const transcribe = transcriber(api.client)
  // The end-of-unit role-play with the tutor: free, once per unit, online with a backend only.
  const canRoleplay = !!lesson.core && !!api.client && navigator.onLine !== false && !roleplaysDone().includes(lesson.id)

  async function finish(to = '/today') {
    // Every word a lesson teaches goes into the vault as New, for the review and the crossword: a unit's core words,
    // a letter lesson's words (and its extra words when the learner did them).
    {
      const today = isoDate(new Date())
      const have = new Set((await api.listVault()).map((w) => w.lemma))
      // Letter lessons finished before their words went to the vault (2026-12-16) are filled in too.
      const earlier = state.done.map(lessonById).filter((l): l is NonNullable<typeof l> => !!l && l.phase === 1 && l.id !== lesson!.id)
      const words = [
        ...(lesson!.core ? unitVaultWords(lesson!, lang, today) : letterVaultWords(lesson!, lang, today, extra)),
        ...earlier.flatMap((l) => letterVaultWords(l, lang, today)),
      ]
      for (const w of words)
        if (!have.has(w.lemma)) {
          have.add(w.lemma)
          await api.putVaultWord(w)
        }
    }
    await saveTrack(completeLesson(state, lesson!.id, new Date()))
    // A lesson is the day's activity too: it keeps the streak going.
    await api.markRead(`${LESSON_READ_PREFIX}${lesson!.id}`, isoDate(new Date()))
    nav(to)
  }

  function back() {
    setAt((i) => Math.max(0, i - 1))
  }

  function next() {
    setAt((i) => Math.min(steps.length - 1, i + 1))
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 py-6">
      <div className="flex items-center gap-3">
        <Link to="/today" className="text-2xl text-ink/50" aria-label={t('aleph.close')}>
          ✕
        </Link>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-label={t('aleph.stepOf', { n: at + 1, total: steps.length })} aria-valuenow={at + 1} aria-valuemax={steps.length}>
          <motion.div className="h-full bg-joy" initial={false} animate={{ width: `${((at + 1) / steps.length) * 100}%` }} />
        </div>
      </div>
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink/50">
        {t(lesson.phase === 1 ? 'aleph.lessonN' : 'aleph.unitN', { n: lesson.n })} · {lesson.title[lang]}
      </p>

      <motion.div key={at} {...stepEnter(reduce)} className="flex flex-1 flex-col items-center justify-center gap-5 py-6 text-center">
        <StepView step={step} lang={lang} tr={tr} player={player} onSolved={onSolved} solved={solved} unitWords={lesson.core?.words.length} transcribe={transcribe} />
      </motion.div>

      <ActionBar>
      {last ? (
        <div className="grid gap-3">
          {!extra && lesson.bonus?.length ? (
            <button
              className="btn-ghost py-3"
              onClick={() => {
                setExtra(true)
                setAt((i) => i + 1)
              }}
            >
              {t('aleph.moreWords', { count: lesson.bonus.length })}
            </button>
          ) : null}
          {canRoleplay && (
            <div className="rounded-3xl bg-white p-4 text-center shadow ring-1 ring-ink/10">
              <p className="font-bold">💬 {t('aleph.roleplayOffer')}</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {(['a', 'b'] as const).map((who) => (
                  <button key={who} className="btn-primary py-3" onClick={() => void finish(`/roleplay/${lesson.id}?as=${who}`)}>
                    {t('aleph.playAs', { name: SPEAKERS[who].latin })}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button className={canRoleplay ? 'btn-ghost py-3' : 'btn bg-joy py-4 text-white shadow-lg'} disabled={needsAnswer} onClick={() => void finish()}>
            {t('aleph.finish')}
          </button>
          {at > 0 && (
            <button className="justify-self-center text-sm text-ink/60 underline" onClick={back}>
              {t('aleph.back')}
            </button>
          )}
        </div>
      ) : (
        <div className="flex gap-3">
          {at > 0 && (
            <button className="btn-ghost px-5 py-4" onClick={back}>
              {t('aleph.back')}
            </button>
          )}
          <button className="btn-primary flex-1 py-4" disabled={needsAnswer} onClick={next}>
            {t('aleph.next')}
          </button>
        </div>
      )}
      </ActionBar>
    </div>
  )
}

function Choices<T>({ options, answer, solved, onSolved, keyOf, render }: { options: T[]; answer: T; solved: boolean; onSolved: () => void; keyOf: (o: T) => string; render: (o: T) => React.ReactNode }) {
  const { t } = useTranslation()
  const [wrong, setWrong] = useState<Set<string>>(new Set())
  return (
    <>
      <div className="grid w-full gap-3" role="radiogroup">
        {options.map((o) => {
          const k = keyOf(o)
          const right = solved && k === keyOf(answer)
          const out = wrong.has(k)
          return (
            <button
              key={k}
              role="radio"
              aria-checked={right}
              disabled={solved || out}
              onClick={() => (k === keyOf(answer) ? onSolved() : setWrong(new Set([...wrong, k])))}
              className={`card py-3 transition ${right ? 'ring-2 ring-sea bg-sea/10' : ''} ${out ? 'opacity-40' : ''}`}
            >
              {render(o)}
            </button>
          )
        })}
      </div>
      <p className="h-6 font-semibold" aria-live="polite">
        {solved ? `✓ ${t('aleph.correct')}` : wrong.size ? t('aleph.tryAgain') : ''}
      </p>
    </>
  )
}

/** Tap the word's letters in reading order (right to left). A wrong tile is refused; a right one joins the word. */
function Build({ word, tiles, solved, onSolved }: { word: string; tiles: string[]; solved: boolean; onSolved: () => void }) {
  const { t } = useTranslation()
  const order = useMemo(() => {
    const ix = shuffle(tiles.map((_, i) => i), word)
    return ix.every((v, i) => v === i) ? ix.reverse() : ix
  }, [tiles, word])
  const [used, setUsed] = useState<number[]>([])
  const [miss, setMiss] = useState(false)
  function tap(i: number) {
    // Two tiles may look the same (same letter and vowel): either one is right.
    if (tiles[i] !== tiles[used.length]) return setMiss(true)
    setMiss(false)
    const next = [...used, i]
    setUsed(next)
    if (next.length === tiles.length) onSolved()
  }
  return (
    <>
      <p lang="he" dir="rtl" className="he he-print min-h-16 min-w-32 rounded-2xl bg-white px-4 py-2 text-5xl font-bold ring-1 ring-ink/10">
        {tiles.slice(0, used.length).join('')}
      </p>
      <div className="flex flex-wrap justify-center gap-3" dir="rtl">
        {order.map((i) => (
          <button key={i} disabled={solved || used.includes(i)} onClick={() => tap(i)} className={`card px-4 py-2 transition ${used.includes(i) ? 'opacity-30' : ''}`}>
            <span lang="he" dir="rtl" className="he he-print text-4xl font-bold">
              {tiles[i]}
            </span>
          </button>
        ))}
      </div>
      <p className="h-6 font-semibold" aria-live="polite">
        {solved ? `✓ ${t('aleph.correct')}` : miss ? t('aleph.tryAgain') : ''}
      </p>
    </>
  )
}

function StepView({ step, lang, tr, player, solved, onSolved, unitWords, transcribe }: { step: AlephStep; lang: Lang; tr: (w: string, hint?: string) => string; player: Player; solved: boolean; onSolved: () => void; unitWords?: number; transcribe: ((b: Blob) => Promise<string>) | null }) {
  const { t } = useTranslation()
  const [meaning, setMeaning] = useState(false)
  const [wrong, setWrong] = useState<Set<string>>(new Set())
  // Words, phrases and the sound to find play once when the step opens (and again on tap).
  const auto = step.kind === 'read' || step.kind === 'word' || step.kind === 'done' || step.kind === 'match' || step.kind === 'build' ? step.word : step.kind === 'pick' ? step.answer : null
  const { ready, play } = player
  useEffect(() => {
    if (ready && auto) play(auto)
  }, [ready, auto, play])

  switch (step.kind) {
    case 'meet':
      return (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-sunset">{t('aleph.meet')}</p>
          <RuledLetters letter={step.letter} printed={t('aleph.printed')} handwritten={t('aleph.handwritten')} />
          <h1 className="text-3xl font-extrabold">
            {step.name} · <span className="text-sunset">{step.sound === '—' ? t('aleph.silent') : step.sound}</span>
          </h1>
          <Syllables list={step.syllables} tr={tr} player={player} />
          {step.final && (
            <p className="rounded-2xl bg-white px-4 py-2 ring-1 ring-ink/10">
              {t('aleph.finalForm')}:{' '}
              <span lang="he" dir="rtl" className="he he-print text-3xl font-bold">
                {step.final}
              </span>{' '}
              <span lang="he" dir="rtl" className="he he-cursive text-3xl text-grape" aria-label={t('aleph.handwritten')}>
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
    case 'write':
      return (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-grape">{t('aleph.write')}</p>
          <h1 className="text-2xl font-extrabold">{t(step.final ? 'aleph.writeFinalTitle' : 'aleph.writeTitle', { name: step.name })}</h1>
          {step.final && <p className="-mt-3 text-ink/70">{t('aleph.writeFinalNote', { name: step.name })}</p>}
          <TraceLetter letter={step.letter} onDone={onSolved} />
        </>
      )
    case 'hear':
      return (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-sea">{t('aleph.practice')}</p>
          <h1 className="text-2xl font-extrabold">{step.prompt.sound ? t('aleph.hearSound', { sound: step.prompt.sound }) : t('aleph.hearName', { name: step.prompt.name })}</h1>
          <Choices
            options={step.options}
            answer={step.letter}
            solved={solved}
            onSolved={onSolved}
            keyOf={(o) => o}
            render={(o) => (
              <span lang="he" dir="rtl" className="he he-print text-5xl font-bold">
                {o}
              </span>
            )}
          />
        </>
      )
    case 'match':
      return (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-sea">{t('aleph.matchTitle')}</p>
          <Word word={step.word} sub={solved ? tr(step.word, step.hint) : ''} player={player} />
          <Choices options={step.options} answer={step.meaning} solved={solved} onSolved={onSolved} keyOf={(o) => o.en} render={(o) => <span className="text-xl font-bold">{o[lang]}</span>} />
        </>
      )
    case 'build':
      return (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-sea">{t('aleph.practice')}</p>
          <h1 className="text-2xl font-extrabold">{t('aleph.buildTitle', { sound: tr(step.word, step.hint), meaning: step.meaning[lang] })}</h1>
          {player.has(step.word) && (
            <button className="btn-ghost text-2xl" onClick={() => player.play(step.word)} aria-label={t('aleph.listen')}>
              🔊
            </button>
          )}
          <Build word={step.word} tiles={step.tiles} solved={solved} onSolved={onSolved} />
        </>
      )
    case 'word':
      return (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-sunset">{t('aleph.newWord')}</p>
          <Word word={step.word} sub={tr(step.word, step.hint)} player={player} />
          <p className="text-2xl font-bold">{step.meaning[lang]}</p>
        </>
      )
    case 'scene':
      return <SceneView scene={step.scene} lang={lang} tr={tr} player={player} />
    case 'say':
      return <SayBack scene={step.scene} lines={step.lines} lang={lang} tr={tr} player={player} transcribe={transcribe} />
    case 'done':
      return (
        <>
          <Confetti />
          <motion.div className="text-6xl" initial={{ scale: 0.3, rotate: -20 }} animate={{ scale: [0.3, 1.3, 1], rotate: [-20, 10, 0] }} transition={{ duration: 0.7 }}>
            🎉
          </motion.div>
          <h1 className="text-3xl font-extrabold">{unitWords ? t('aleph.unitDone', { count: unitWords }) : t('aleph.doneTitle', { word: tr(step.word) })}</h1>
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
      <p lang="he" dir="rtl" className={`he he-print font-bold ${word.length > 18 ? 'text-3xl' : word.length > 9 ? 'text-5xl' : 'text-6xl'}`}>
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

/** The unit's scene: a short dialogue between Maayane (Dalit's voice) and Yoni (Itamar's), played line by line with the
 *  spoken word highlighted. Tap a line to hear it again and see what it means. */
function SceneView({ scene, lang, tr, player }: { scene: Scene; lang: Lang; tr: (w: string) => string; player: Player }) {
  const { t } = useTranslation()
  const [shown, setShown] = useState<Set<number>>(new Set())
  const [all, setAll] = useState(false)
  const [line, setLine] = useState(-1)
  const { ready, play, stop } = player
  const playFrom = useCallback(
    (i: number, chain: boolean) => {
      const l = scene.lines[i]
      if (!l) return setLine(-1)
      setLine(i)
      play(l.he, { voice: SPEAKERS[l.who].voice, onEnd: () => (chain ? playFrom(i + 1, true) : setLine(-1)) })
    },
    [scene, play],
  )
  // The whole scene plays once when it opens.
  useEffect(() => {
    if (ready) playFrom(0, true)
    return () => stop()
  }, [ready, playFrom, stop])

  return (
    <div className="w-full text-start">
      <p className="text-center text-xs font-semibold uppercase tracking-wide text-grape">{t('aleph.scene')}</p>
      <p className="mt-1 text-center text-ink/70">{scene.setting[lang]}</p>
      <ol className="mt-4 space-y-3">
        {scene.lines.map((l, i) => {
          const sp = SPEAKERS[l.who]
          const words = l.he.split(/\s+/)
          const on = player.playing?.text === l.he && line === i ? player.playing.word : -1
          const open = all || shown.has(i)
          return (
            <li key={i} className={`flex ${l.who === 'a' ? 'justify-start' : 'justify-end'}`} dir="rtl">
              <button
                className={`max-w-[85%] rounded-3xl px-4 py-2 text-start shadow-sm ring-1 transition ${l.who === 'a' ? 'bg-white ring-ink/10' : 'bg-sea/10 ring-sea/20'} ${line === i ? 'ring-2 ring-lemon' : ''}`}
                onClick={() => {
                  setShown(new Set(shown).add(i))
                  playFrom(i, false)
                }}
              >
                <span className="block text-xs font-semibold text-ink/50" dir="ltr">
                  {sp.latin}
                </span>
                <span lang="he" className="he he-print block text-2xl font-bold">
                  {words.map((w, k) => (
                    <span key={k} className={`rounded-lg px-0.5 transition-colors ${k === on ? 'bg-lemon/70' : ''}`}>
                      {w}{' '}
                    </span>
                  ))}
                </span>
                <span className="block font-mono text-sm text-ink/60" dir="ltr">
                  {tr(l.he)}
                </span>
                {open && (
                  <span className="mt-1 block text-ink/80" dir="ltr">
                    {l.gloss[lang]}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ol>
      <div className="mt-4 flex justify-center gap-3">
        {player.has(scene.lines[0].he) && (
          <button className="btn-ghost" onClick={() => playFrom(0, true)}>
            🔊 {t('aleph.playScene')}
          </button>
        )}
        <button className="btn-ghost" onClick={() => setAll(!all)}>
          {t(all ? 'aleph.hideMeanings' : 'aleph.showMeanings')}
        </button>
      </div>
    </div>
  )
}

/** Say it back on a few scene lines: hear each line in its speaker's voice, say it, see which words came through.
 *  Skippable (Next stays on); needs the speech-to-text function, so it is offline-aware. */
function SayBack({ scene, lines, lang, tr, player, transcribe }: { scene: Scene; lines: number[]; lang: Lang; tr: (w: string) => string; player: Player; transcribe: ((b: Blob) => Promise<string>) | null }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [scores, setScores] = useState<number[] | null>(null)
  // The chosen lines as one token list, with each line's token range.
  const { tokens, ranges } = useMemo(() => {
    const tk: string[] = []
    const rs: [number, number][] = []
    for (const i of lines) {
      const ws = scene.lines[i].he.split(/\s+/)
      rs.push([tk.length, tk.length + ws.length - 1])
      tk.push(...ws)
    }
    return { tokens: tk, ranges: rs }
  }, [scene, lines])
  const avg = scores?.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) : null
  return (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-grape">{t('aleph.sayTitle')}</p>
      <h1 className="text-2xl font-extrabold">{t('aleph.sayIntro', { count: lines.length })}</h1>
      <ul className="w-full space-y-2 text-start">
        {lines.map((i) => (
          <li key={i} className="rounded-2xl bg-white px-4 py-2 ring-1 ring-ink/10">
            <span className="block text-xs font-semibold text-ink/50">{SPEAKERS[scene.lines[i].who].latin}</span>
            <span lang="he" dir="rtl" className="he he-print block text-xl font-bold">
              {scene.lines[i].he}
            </span>
            <span className="block font-mono text-sm text-ink/60">{tr(scene.lines[i].he)}</span>
            <span className="block text-sm text-ink/70">{scene.lines[i].gloss[lang]}</span>
          </li>
        ))}
      </ul>
      {avg != null ? <p className="text-xl font-bold text-sea">{t('aleph.sayScore', { pct: avg })}</p> : null}
      {transcribe ? (
        <button className="btn-primary px-6 py-3" onClick={() => setOpen(true)}>
          🎤 {t(scores ? 'aleph.sayAgain' : 'aleph.sayStart')}
        </button>
      ) : (
        <p className="text-sm text-ink/60">{t('aleph.sayOffline')}</p>
      )}
      {open && (
        <ShadowSheet
          tokens={tokens}
          titleCount={0}
          nikud
          script="print"
          ranges={ranges}
          playRange={(a) => {
            const k = ranges.findIndex(([x]) => x === a)
            const l = scene.lines[lines[k]]
            if (l) player.play(l.he, { voice: SPEAKERS[l.who].voice })
          }}
          transcribe={transcribe}
          closeLabel={t('aleph.skip')}
          onClose={(s) => {
            setOpen(false)
            if (s.length) setScores(s)
          }}
        />
      )}
    </>
  )
}
