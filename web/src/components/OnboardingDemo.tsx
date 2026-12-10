import { AnimatePresence } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import HebrewText from './HebrewText'
import WordSheet from './WordSheet'
import { activeTokenAt, glossFor, sentenceAround, type Article } from '../lib/articles'
import type { VoicePref } from '../lib/backend'
import { tokenize } from '../lib/hebrew'
import { DEMO_SAVE_TARGET } from '../lib/onboarding'
import { isoDate, newWord, type VaultWord } from '../lib/vault'

interface Props {
  article: Article
  voice: VoicePref
  onVoice: (v: VoicePref) => void
  /** Token indexes the learner looked up (they feed the starting level). */
  tapped: Set<number>
  onTapped: (s: Set<number>) => void
  saved: VaultWord[]
  onSave: (w: VaultWord) => void
}

/** Onboarding's taste of the app: the real reader in miniature (listen with karaoke, tap a word, save it). */
export default function OnboardingDemo({ article, voice, onVoice, tapped, onTapped, saved, onSave }: Props) {
  const { t, i18n } = useTranslation()
  const lang = (i18n.resolvedLanguage ?? 'en') as 'en' | 'fr' | 'es'
  const audio = useRef<HTMLAudioElement>(null)
  const stopAt = useRef<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [sheet, setSheet] = useState<number | null>(null)
  const track = article.audio[voice] ?? article.audio.dalit
  const titleLen = useMemo(() => tokenize(article.title).length, [article])
  const allTokens = useMemo(() => [...tokenize(article.title), ...tokenize(article.body)].map((x) => x.display), [article])
  const active = playing || time > 0 ? activeTokenAt(track.timings, time) : -1
  const savedLemmas = useMemo(() => new Set(saved.map((w) => w.lemma)), [saved])
  const marked = useMemo(() => new Set(article.glossary.flatMap((g, i) => (g && savedLemmas.has(g[0]) ? [i] : []))), [article, savedLemmas])
  const left = Math.max(0, DEMO_SAVE_TARGET - saved.length)

  useEffect(() => {
    if (!playing) return
    let raf = 0
    const tick = () => {
      const el = audio.current
      if (el) {
        setTime(el.currentTime)
        if (stopAt.current != null && el.currentTime >= stopAt.current) {
          el.pause()
          stopAt.current = null
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  // Switching voice starts the new voice from the top.
  useEffect(() => {
    setTime(0)
    setPlaying(false)
  }, [voice])

  function toggle() {
    const el = audio.current
    if (!el) return
    stopAt.current = null
    if (el.paused) void el.play().catch(() => setPlaying(false))
    else el.pause()
  }

  function onTap(idx: number) {
    onTapped(new Set(tapped).add(idx))
    setSheet(idx)
  }

  function playWord(idx: number) {
    const el = audio.current
    const tm = track.timings[idx]
    if (!el || !tm) return
    el.currentTime = tm[0]
    stopAt.current = tm[1] + 0.05
    void el.play().catch(() => {})
  }

  function save(idx: number) {
    const g = article.glossary[idx]
    if (!g) return
    const surface = tokenize(allTokens[idx])[0]?.word ?? allTokens[idx]
    onSave(
      newWord(
        {
          lemma: g[0] || surface,
          surface,
          translit: g[1],
          pos: g[2],
          translation: glossFor(g, lang),
          sentence: sentenceAround(allTokens, idx),
          articleId: article.id,
          tokenIdx: idx,
          answer: article.headwords?.[idx]?.plain,
          clue: article.headwords?.[idx]?.clue[lang],
        },
        isoDate(new Date()),
      ),
    )
    setSheet(null)
  }

  return (
    <div className="card">
      <audio
        ref={audio}
        src={track.url}
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <div className="mb-3 flex items-center gap-2">
        <button className="btn bg-joy px-4 py-2 text-white shadow-lg" onClick={toggle} aria-label={playing ? t('reader.pause') : t('reader.play')}>
          {playing ? '⏸' : '▶'} {t('onboarding.listen')}
        </button>
        <div role="radiogroup" aria-label={t('onboarding.voiceTitle')} className="ml-auto flex gap-1">
          {(['dalit', 'itamar'] as const).map((v) => (
            <button key={v} role="radio" aria-checked={voice === v} onClick={() => onVoice(v)} className={`rounded-full px-3 py-1 text-sm ${voice === v ? 'bg-sea text-white' : 'bg-ink/5 text-ink/70'}`}>
              {v === 'dalit' ? '👩' : '👨'} {t(v === 'dalit' ? 'onboarding.voiceDalit' : 'onboarding.voiceItamar')}
            </button>
          ))}
        </div>
      </div>
      <HebrewText as="h1" text={article.title} nikud script="print" className="mb-2 text-2xl font-bold" active={active} marked={marked} onTap={onTap} />
      <HebrewText text={article.body} nikud script="print" offset={titleLen} className="text-2xl" active={active} marked={marked} onTap={onTap} />
      <p className="mt-3 text-sm font-semibold text-sea" aria-live="polite">
        {left > 0 ? t('onboarding.saveLeft', { count: left }) : t('onboarding.saveDone')}
      </p>
      <AnimatePresence>
        {sheet !== null && (
          <WordSheet
            word={tokenize(allTokens[sheet])[0]?.word ?? allTokens[sheet]}
            gloss={article.glossary[sheet] ?? null}
            saved={!!article.glossary[sheet] && savedLemmas.has(article.glossary[sheet]![0])}
            onSave={() => save(sheet)}
            onPlay={() => playWord(sheet)}
            onClose={() => setSheet(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
