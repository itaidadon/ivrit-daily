import { AnimatePresence } from 'framer-motion'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import HebrewText from '../components/HebrewText'
import WordSheet from '../components/WordSheet'
import FeedbackCard, { keyWords } from '../components/FeedbackCard'
import ReaderTour from '../components/ReaderTour'
import ShadowSheet from '../components/ShadowSheet'
import { keySentences, SAY_IT_BACK, sentenceOf } from '../lib/shadow'
import { transcriber } from '../lib/stt'
import { cachedArticle, loadArticle, loadToday } from '../lib/content'
import { activeTokenAt, CATEGORY_STYLE, glossFor, sentenceAround } from '../lib/articles'
import { tokenize } from '../lib/hebrew'
import { translitAvailable, transliterate } from '../lib/translit'
import { nikudDefaultFor } from '../lib/level'
import { applyEncounter, isoDate, newWord, type VaultWord } from '../lib/vault'
import { useApp } from '../state'

const SIZES = ['text-2xl', 'text-3xl', 'text-4xl']
const GUIDE_KEY = 'ivrit.readerGuideSeen'
const TRANSLIT_KEY = 'ivrit.translit'
/** Target language of the content pack. */
const PACK_LANG = 'he'

export default function Reader() {
  const { id } = useParams()
  const nav = useNavigate()
  const { t, i18n } = useTranslation()
  const { profile, setProfile, api } = useApp()
  const p = profile!
  const [article, setArticle] = useState(() => cachedArticle(id ?? ''))
  const [loading, setLoading] = useState(!article?.glossary.length || !article?.audio?.[p.voicePref])
  useEffect(() => {
    let live = true
    if (!cachedArticle(id ?? '')?.audio?.[p.voicePref]) setLoading(true)
    void loadArticle(api.client, id ?? '', p.voicePref).then((a) => {
      if (!live) return
      if (a) setArticle(a)
      setLoading(false)
    })
    return () => {
      live = false
    }
  }, [api, id, p.voicePref])
  const lang = (i18n.resolvedLanguage ?? 'en') as 'en' | 'fr' | 'es'

  const [nikud, setNikud] = useState(p.nikudPref === 'auto' ? nikudDefaultFor(p.level) : p.nikudPref === 'on')
  const [size, setSize] = useState(1)
  /** Show the vowel marks in blue for a moment after turning nikud on, and during the tour's nikud step. */
  const [nikudBlue, setNikudBlue] = useState(false)
  const [tourTarget, setTourTarget] = useState<string | null>(null)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flashNikud = () => {
    setNikudBlue(true)
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setNikudBlue(false), 3000)
  }
  useEffect(() => () => void (flashTimer.current && clearTimeout(flashTimer.current)), [])
  const canTranslit = translitAvailable(PACK_LANG, lang)
  const [translitOn, setTranslitOn] = useState(() => localStorage.getItem(TRANSLIT_KEY) === '1')
  const toggleTranslit = () => {
    localStorage.setItem(TRANSLIT_KEY, translitOn ? '0' : '1')
    setTranslitOn(!translitOn)
  }
  const [showTr, setShowTr] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [speed, setSpeed] = useState(p.speed)
  const [sheet, setSheet] = useState<number | null>(null)
  const [vault, setVault] = useState<VaultWord[]>([])
  const [done, setDone] = useState<{ passiveToday: number; nextId: string | null; autoAdded: boolean } | null>(null)
  const tapped = useRef(new Set<number>())
  const audio = useRef<HTMLAudioElement>(null)
  const stopAt = useRef<number | null>(null)
  // First article ever: a short guide to the reading tools.
  const [guide, setGuide] = useState(() => !localStorage.getItem(GUIDE_KEY))
  const closeGuide = () => {
    localStorage.setItem(GUIDE_KEY, '1')
    setGuide(false)
  }
  const [voiceMenu, setVoiceMenu] = useState(false)
  /** Say it back: which sentences, and whether it is the end-of-article step (then the feedback card follows). */
  const [shadow, setShadow] = useState<{ ranges: [number, number][]; end: boolean } | null>(null)
  const heroRef = useRef<HTMLElement>(null)
  const [heroVisible, setHeroVisible] = useState(true)
  useEffect(() => {
    const el = heroRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setHeroVisible(e.isIntersecting), { threshold: 0 })
    io.observe(el)
    return () => io.disconnect()
  }, [article])
  // When the voice changes mid-article, carry on from the same word.
  const resume = useRef<{ idx: number; play: boolean } | null>(null)
  function switchVoice(v: 'dalit' | 'itamar') {
    setVoiceMenu(false)
    if (v === p.voicePref) return
    const el = audio.current
    resume.current = { idx: Math.max(0, activeTokenAt(voice?.timings ?? [], el?.currentTime ?? 0)), play: !!el && !el.paused }
    el?.pause()
    void setProfile({ ...p, voicePref: v })
  }

  const voice = article?.audio?.[p.voicePref] ?? article?.audio?.dalit ?? article?.audio?.itamar
  const voiceName = (v: 'dalit' | 'itamar') => (v === 'itamar' ? '👨 Itamar' : '👩 Dalit')
  const titleTokens = useMemo(() => (article ? tokenize(article.title) : []), [article])
  const allTokens = useMemo(() => (article ? [...tokenize(article.title), ...tokenize(article.body)].map((t) => t.display) : []), [article])
  const paragraphs = useMemo(() => {
    let off = titleTokens.length
    return (article?.body ?? '').split(/\n\s*\n/).filter((x) => x.trim()).map((text) => {
      const o = off
      off += tokenize(text).length
      return { text, offset: o }
    })
  }, [article, titleTokens])
  const active = playing || time > 0 ? activeTokenAt(voice?.timings ?? [], time) : -1

  useEffect(() => {
    void api.listVault().then(setVault)
  }, [api])

  // Smooth highlight: poll currentTime every animation frame while playing.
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

  // Keep the spoken word in view.
  useEffect(() => {
    if (!playing || active < 0) return
    const el = document.querySelector<HTMLElement>(`[data-idx="${active}"]`)
    if (!el?.scrollIntoView) return
    const r = el.getBoundingClientRect()
    if (r.top < 120 || r.bottom > window.innerHeight - 160) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [active, playing])

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = speed
  }, [speed])

  const savedLemmas = useMemo(() => new Set(vault.map((w) => w.lemma)), [vault])
  const marked = useMemo(
    () => new Set(article?.glossary.flatMap((g, i) => (g?.[0] && savedLemmas.has(g[0]) ? [i] : [])) ?? []),
    [article, savedLemmas],
  )

  const toggle = useCallback(() => {
    const el = audio.current
    if (!el) return
    stopAt.current = null
    if (el.paused) void el.play()
    else el.pause()
  }, [])

  if (!article) return loading ? <div className="grid min-h-full place-items-center text-4xl">⏳</div> : <Navigate404 />

  function seekTo(idx: number) {
    const el = audio.current
    if (!el || !voice) return
    el.currentTime = voice.timings[idx][0]
    setTime(el.currentTime)
  }

  function onTap(idx: number) {
    tapped.current.add(idx)
    if (!playing) seekTo(idx)
    setSheet(idx)
  }

  function playWord(idx: number) {
    const el = audio.current
    if (!el || !voice) return
    const [s, e] = voice.timings[idx]
    el.currentTime = s
    stopAt.current = e + 0.05
    void el.play()
  }

  function playRange(a: number, b: number) {
    const el = audio.current
    if (!el || !voice?.timings[a] || !voice.timings[b]) return
    el.currentTime = voice.timings[a][0]
    stopAt.current = voice.timings[b][1] + 0.1
    void el.play()
  }

  const transcribe = transcriber(api.client)
  /** Romanisation of a word, read from its nikud; the glossary transliteration only supplies the stress. */
  const romanOf = (idx: number, word: string) => transliterate(PACK_LANG, word, lang, article?.glossary[idx]?.[1])
  const romanize = translitOn && canTranslit ? romanOf : undefined

  async function saveWord(idx: number) {
    const g = article!.glossary[idx]
    if (!g) return
    const surface = tokenize(allTokens[idx])[0]?.word ?? allTokens[idx]
    const w = newWord(
      {
        lemma: g[0] || surface,
        surface: tokenize(allTokens[idx])[0]?.word ?? allTokens[idx],
        translit: romanOf(idx, surface) || g[1],
        pos: g[2],
        translation: glossFor(g, lang),
        sentence: sentenceAround(allTokens, idx),
        articleId: article!.id,
        tokenIdx: idx,
        answer: article!.headwords?.[idx]?.plain,
        clue: article!.headwords?.[idx]?.clue[lang],
      },
      isoDate(new Date()),
    )
    await api.putVaultWord(w)
    setVault([w, ...vault.filter((x) => x.lemma !== w.lemma)])
  }

  /** "I finished": a short Say it back step with the key sentences first (skippable), then the feedback card. */
  function endArticle() {
    const online = typeof navigator === 'undefined' || navigator.onLine !== false
    const keys = keySentences(allTokens, titleTokens.length, tapped.current)
    if (SAY_IT_BACK.afterArticle && voice && transcribe && online && keys.length) {
      audio.current?.pause()
      setShadow({ ranges: keys, end: true })
    } else void finish()
  }

  /** Press and hold a sentence to practise saying it. */
  function practiseSentence(idx: number) {
    const r = sentenceOf(allTokens, titleTokens.length, idx)
    if (!r || !voice) return
    audio.current?.pause()
    setSheet(null)
    setShadow({ ranges: [r], end: false })
  }
  const onLongPress = SAY_IT_BACK.longPress ? practiseSentence : undefined

  async function finish() {
    const today = isoDate(new Date())
    // Every saved word met in this article counts: read without a lookup = success, looked up again = lapse.
    for (const w of vault) {
      const idxs = article!.glossary.flatMap((g, i) => (g?.[0] === w.lemma ? [i] : []))
      if (!idxs.length || w.savedAt === today) continue
      const lookedUp = idxs.some((i) => tapped.current.has(i))
      await api.putVaultWord(applyEncounter(w, lookedUp ? 'lookup' : 'seen', today))
    }
    // No word saved from this article: its key words go into the vault as New, so the crossword has material.
    let autoAdded = false
    const savedHere = vault.some((w) => w.articleId === article!.id && w.savedAt === today)
    if (!savedHere) {
      const known = new Set(vault.map((w) => w.lemma))
      const added: VaultWord[] = []
      for (const k of keyWords([], article!.glossary, lang)) {
        if (known.has(k.lemma) || k.idx === undefined) continue
        const g = article!.glossary[k.idx]!
        const w = newWord(
          { lemma: k.lemma, surface: tokenize(allTokens[k.idx])[0]?.word ?? allTokens[k.idx], translit: romanOf(k.idx, tokenize(allTokens[k.idx])[0]?.word ?? allTokens[k.idx]) || g[1], pos: g[2], translation: k.translation, sentence: sentenceAround(allTokens, k.idx), articleId: article!.id, tokenIdx: k.idx, answer: article!.headwords?.[k.idx]?.plain, clue: article!.headwords?.[k.idx]?.clue[lang] },
          today,
        )
        await api.putVaultWord(w)
        added.push(w)
      }
      if (added.length) setVault([...added, ...vault])
      autoAdded = added.length > 0
    }
    await api.markRead(article!.id, today)
    audio.current?.pause()
    const events = await api.levelEvents()
    const passiveToday = events.filter((e) => e.date === today && e.source === 'passive' && e.delta > 0).reduce((s, e) => s + e.delta, 0)
    const read = new Set(await api.readsOn(today))
    const todays = await loadToday(api.client, today, p.level).catch(() => [])
    setDone({ passiveToday, nextId: todays.find((a) => !read.has(a.id))?.id ?? null, autoAdded })
  }

  async function onLevel(level: number, delta: number, source: 'passive' | 'feedback') {
    await api.addLevelEvent({ date: isoDate(new Date()), articleId: article!.id, source, delta, level })
    if (delta !== 0) await setProfile({ ...p, level })
  }

  const st = CATEGORY_STYLE[article.category]
  const ended = duration > 0 && time >= duration - 0.25

  return (
    <div className="min-h-full pb-44">
      {guide && article && (
        <ReaderTour
          hidden={sheet != null || !!shadow}
          onDone={closeGuide}
          onStep={setTourTarget}
          steps={[
            { target: '[data-tour="nikud"]', text: t('reader.tourNikud') },
            { target: '[data-tour="script"]', text: t('reader.tourScript') },
            { target: '[data-tour="size"]', text: t('reader.tourSize') },
            ...(canTranslit ? [{ target: '[data-tour="translit"]', text: t('reader.tourTranslit') }] : []),
            { target: `article [data-idx="${paragraphs[0]?.offset ?? 0}"]`, text: t('reader.tourTap') },
          ]}
        />
      )}
      <header className={`sticky top-0 flex items-center gap-2 bg-cream/90 px-4 py-3 backdrop-blur z-20`}>
        <Link to="/today" className="btn-ghost px-3 py-2" aria-label={t('reader.back')}>
          ←
        </Link>
        <div className="flex-1" />
        <button data-tour="nikud" className={`btn-ghost h-14 min-w-14 flex-col gap-0 px-2.5 py-1 ${nikud ? 'selected' : ''}`} onClick={() => {
          setNikud(!nikud)
          if (!nikud) flashNikud()
          void setProfile({ ...p, nikudPref: !nikud ? 'on' : 'off' })
        }} aria-pressed={nikud} aria-label={t('reader.nikud')}>
          <span lang="he" className="he he-print text-xl leading-none">{nikud ? 'אָ' : 'א'}</span>
          <span className="text-[11px] leading-tight">{nikud ? t('reader.nikudOn') : t('reader.nikudOff')}</span>
        </button>
        <button data-tour="script" className="btn-ghost h-14 min-w-14 flex-col gap-0 px-2.5 py-1" onClick={() => void setProfile({ ...p, scriptPref: p.scriptPref === 'cursive' ? 'print' : 'cursive' })} aria-pressed={p.scriptPref === 'cursive'} aria-label={t('reader.cursive')}>
          <span lang="he" className={`he ${p.scriptPref === 'cursive' ? 'he-cursive' : 'he-print'} text-xl leading-none`}>אב</span>
          <span className="text-[11px] leading-tight">{p.scriptPref === 'cursive' ? t('reader.handwritten') : t('reader.print')}</span>
        </button>
        {canTranslit && (
          <button data-tour="translit" className={`btn-ghost h-14 min-w-14 flex-col gap-0 px-2.5 py-1 ${translitOn ? 'selected' : ''}`} onClick={toggleTranslit} aria-pressed={translitOn} aria-label={t('reader.translit')}>
            <span className="text-base font-bold leading-tight">abc</span>
            <span className="text-[11px] leading-tight">{translitOn ? t('reader.latinOn') : t('reader.latinOff')}</span>
          </button>
        )}
        <button data-tour="size" className="btn-ghost h-14 min-w-14 flex-col gap-0 px-2.5 py-1" onClick={() => setSize((size + 1) % SIZES.length)} aria-label={t('reader.fontSize')}>
          <span className={`font-bold leading-none ${['text-base', 'text-xl', 'text-2xl'][size]}`}>A</span>
          <span className="text-[11px] leading-tight">{t(`reader.size${size}`)}</span>
        </button>
      </header>

      <article className="px-5">
        <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-ink/50">
          {st.emoji} {t(`today.cat.${article.category}`)} · {t('reader.level', { level: article.level.toFixed(1) })}
        </p>
        <HebrewText as="h1" text={article.title} nikud={nikud} script={p.scriptPref} className={`mt-2 font-bold ${SIZES[size + 1] ?? 'text-5xl'}`} active={active} marked={marked} onTap={onTap} translit={romanize} onLongPress={onLongPress} nikudBlue={nikud && (nikudBlue || tourTarget === '[data-tour="nikud"]')} />
        <button className="mt-1 text-sm text-ink/60 underline" onClick={() => setShowTr(!showTr)}>
          {showTr ? article.titleTranslation[lang] : t('reader.translateTitle')}
        </button>
        {/* Main player: listening is the heart of this page */}
        <section ref={heroRef} aria-label={t('reader.listen')} className="mt-4 rounded-3xl bg-ink p-5 text-white shadow-xl">
          <div className="flex items-center justify-between">
            <p className="font-extrabold">🎧 {t('reader.listen')}</p>
            <div className="relative">
              <button className="rounded-full bg-white/10 px-3 py-2 text-sm text-white/90" onClick={() => setVoiceMenu(!voiceMenu)} aria-label={t('reader.voiceSwitch')} aria-expanded={voiceMenu}>
                {voiceName(p.voicePref)} ▾
              </button>
              {voiceMenu && (
                <div role="menu" className="absolute right-0 top-12 z-30 w-40 overflow-hidden rounded-2xl bg-white text-ink shadow-2xl">
                  {(['dalit', 'itamar'] as const).map((v) => (
                    <button key={v} role="menuitemradio" aria-checked={v === p.voicePref} className={`block w-full px-4 py-3 text-left ${v === p.voicePref ? 'bg-lemon/50 font-bold' : ''}`} onClick={() => switchVoice(v)}>
                      {voiceName(v)} {v === p.voicePref ? '✓' : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <button className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-lemon text-3xl text-ink shadow-lg disabled:opacity-50" onClick={toggle} disabled={!voice} aria-label={playing ? t('reader.pause') : t('reader.play')}>
              {playing ? '❚❚' : ended ? '↻' : '▶'}
            </button>
            <div className="flex-1">
              <input
                aria-label={t('reader.progress')}
                type="range"
                min={0}
                max={duration || 1}
                step={0.05}
                value={time}
                onChange={(e) => {
                  if (audio.current) audio.current.currentTime = Number(e.target.value)
                  setTime(Number(e.target.value))
                }}
                className="w-full accent-lemon"
              />
              <div className="mt-1 flex items-center justify-between text-sm">
                <span className="tabular-nums text-white/70">
                  {fmt(time)} / {fmt(duration)}
                </span>
                <span className="flex gap-1">
                  <button className="rounded-full px-2 py-1 text-white/80" onClick={() => audio.current && (audio.current.currentTime = Math.max(0, audio.current.currentTime - 10))} aria-label={t('reader.back10')}>
                    ↺ 10
                  </button>
                  <button className="rounded-full bg-white/10 px-2 py-1 text-white/80" onClick={() => setSpeed(speed === 1 ? 0.75 : 1)} aria-label={t('reader.speed')}>
                    {speed}x
                  </button>
                </span>
              </div>
            </div>
          </div>
          {!article.audio?.[p.voicePref] && (
            <p className="mt-3 rounded-2xl bg-white/10 px-3 py-2 text-center text-xs text-white/80">
              {loading ? t('reader.preparingAudio', { voice: voiceName(p.voicePref) }) : voice ? t('reader.voiceFallback', { voice: voiceName(p.voicePref), other: voiceName(voice === article.audio?.itamar ? 'itamar' : 'dalit') }) : t('reader.noAudio')}
            </p>
          )}
          <p className="mt-3 text-xs text-white/60">{t('reader.listenHint')}</p>
        </section>
        {paragraphs.map((par) => (
          <HebrewText key={par.offset} text={par.text} offset={par.offset} nikud={nikud} script={p.scriptPref} className={`mt-4 ${SIZES[size]}`} active={active} marked={marked} onTap={onTap} translit={romanize} onLongPress={onLongPress} nikudBlue={nikud && (nikudBlue || tourTarget === '[data-tour="nikud"]')} />
        ))}
        {article.sample && <p className="mt-4 rounded-2xl bg-lemon/30 p-3 text-sm">{t('reader.sampleNote')}</p>}
        {article.sources.length > 0 && (
          <p className="mt-4 text-sm text-ink/60">
            {t('reader.sources')}{' '}
            {article.sources.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="underline">
                {s.name}
              </a>
            ))}
          </p>
        )}
        <button className="btn mt-8 w-full bg-joy text-white shadow-lg" onClick={endArticle}>
          {t('reader.finish')}
        </button>
      </article>

      {done && (
        <FeedbackCard
          level={p.level}
          tapShare={allTokens.length ? tapped.current.size / allTokens.length : 0}
          passiveToday={done.passiveToday}
          words={keyWords(
            vault.filter((w) => w.articleId === article.id && w.savedAt === isoDate(new Date())).map((w) => ({ lemma: w.lemma, translation: w.translation })),
            article.glossary,
            lang,
          )}
          wordsLabel={done.autoAdded ? 'done.autoAdded' : vault.some((w) => w.articleId === article.id && w.savedAt === isoDate(new Date())) ? 'done.newWords' : 'done.keyWords'}
          hasNext={!!done.nextId}
          onLevel={(l, d, s) => void onLevel(l, d, s)}
          onNext={() => {
            setDone(null)
            nav(`/read/${done.nextId}`)
          }}
          onReplay={() => {
            setDone(null)
            tapped.current.clear()
            if (audio.current) audio.current.currentTime = 0
            window.scrollTo({ top: 0 })
          }}
          onBack={() => nav('/today')}
        />
      )}

      {/* Mini player: only while the main player is scrolled out of view */}
      {!heroVisible && voice && (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-xl px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
          <div className="flex items-center gap-3 rounded-3xl bg-ink px-3 py-2 text-white shadow-2xl">
            <button className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-lemon text-xl text-ink" onClick={toggle} aria-label={playing ? t('reader.pause') : t('reader.play')}>
              {playing ? '❚❚' : ended ? '↻' : '▶'}
            </button>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-lemon" style={{ width: `${duration ? (time / duration) * 100 : 0}%` }} />
            </div>
            <span className="text-xs tabular-nums text-white/70">{fmt(time)}</span>
            <button className="rounded-full px-2 py-2 text-sm" onClick={() => heroRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })} aria-label={t('reader.showPlayer')}>
              ⌃
            </button>
          </div>
        </div>
      )}
      <audio
        ref={audio}
        src={voice?.url}
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration)
          e.currentTarget.playbackRate = speed
          const r = resume.current
          if (r && voice === article.audio?.[p.voicePref]) {
            resume.current = null
            const start = voice.timings[r.idx]?.[0] ?? 0
            e.currentTarget.currentTime = start
            setTime(start)
            if (r.play) void e.currentTarget.play().catch(() => {})
          }
        }}
        onTimeUpdate={(e) => !playing && setTime(e.currentTarget.currentTime)}
      />

      <AnimatePresence>
        {shadow && (
          <ShadowSheet
            tokens={allTokens}
            titleCount={titleTokens.length}
            nikud={nikud}
            script={p.scriptPref}
            playRange={playRange}
            transcribe={transcribe}
            ranges={shadow.ranges}
            intro={shadow.end ? t('shadow.endIntro', { count: shadow.ranges.length }) : undefined}
            closeLabel={shadow.end ? t('shadow.skip') : undefined}
            onClose={() => {
              audio.current?.pause()
              const end = shadow.end
              setShadow(null)
              if (end) void finish()
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {sheet != null && (
          <WordSheet
            word={tokenize(allTokens[sheet])[0]?.word ?? allTokens[sheet]}
            gloss={article.glossary[sheet]}
            saved={!!article.glossary[sheet] && savedLemmas.has(article.glossary[sheet]![0])}
            onSave={() => void saveWord(sheet)}
            onPlay={() => playWord(sheet)}
            onClose={() => setSheet(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function fmt(s: number) {
  if (!isFinite(s)) return '0:00'
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

function Navigate404() {
  const { t } = useTranslation()
  return (
    <div className="p-8 text-center">
      <p>{t('reader.notFound')}</p>
      <Link to="/today" className="underline">
        ← {t('nav.today')}
      </Link>
    </div>
  )
}
