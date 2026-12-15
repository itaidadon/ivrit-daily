import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { activeTokenAt } from '../lib/articles'
import { cachedArticle, loadArticle, loadToday } from '../lib/content'
import { stripNikud } from '../lib/hebrew'
import { startRecording, transcriber } from '../lib/stt'
import { firstSeen, IS_PLUS, markRoleplay, markUsed, MAX_LEARNER_TURNS, ROLEPLAY_TURNS, talkAllowance, talkUnlocked, tutorClient, usedDays, type HistoryItem, type Roleplay, type TutorTurn } from '../lib/talk'
import { SPEAKERS } from '../content/alephCore'
import { pointLine, roleplayFor, roleplayLexicon, translitText, type PointedToken } from '../lib/core'
import { CORE } from '../content/alephCore'
import { lessonById } from '../lib/track'
import { applyEncounter, dueWords, isoDate, type VaultWord } from '../lib/vault'
import { recalled } from './Review'
import { useApp } from '../state'

interface Msg {
  role: 'tutor' | 'learner'
  he: string
  tr?: string
  turn?: TutorTurn
  /** set on a learner message when the tutor recast it */
  recast?: { he: string; note: string }
}

type Phase = 'loading' | 'blocked' | 'thinking' | 'ready' | 'recording' | 'transcribing' | 'done' | 'error'

/** Talk about it: a short spoken chat with the tutor about the article just read. On /roleplay/:unit it is the
 *  Aleph end-of-unit role-play instead: the learner plays one speaker of the unit's scene (?as=a|b), the tutor the
 *  other, in that speaker's voice, for three exchanges (free, once per unit). */
export default function Talk() {
  const { t, i18n } = useTranslation()
  const { id, unit } = useParams()
  const [search] = useSearchParams()
  const as = search.get('as') === 'b' ? 'b' : 'a'
  const rp = useRef<Roleplay | null>(null)
  const { profile, api } = useApp()
  const p = profile!
  const lang = (i18n.resolvedLanguage ?? 'en') as 'en' | 'fr' | 'es'
  const today = isoDate(new Date())
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [phase, setPhase] = useState<Phase>('loading')
  const [blocked, setBlocked] = useState<'usedToday' | 'plusOnly' | 'offline' | 'finishFirst' | null>(null)
  const [err, setErr] = useState('')
  const [help, setHelp] = useState(false)
  const [showTr, setShowTr] = useState<Set<number>>(new Set())
  const [playing, setPlaying] = useState<{ i: number; word: number } | null>(null)
  const [typed, setTyped] = useState('')
  const [typing, setTyping] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const rec = useRef<{ stop: () => Promise<Blob> } | null>(null)
  const vault = useRef<VaultWord[]>([])
  const article = useRef<{ title: string; text: string } | null>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const tutor = tutorClient(api.client)
  const transcribe = transcriber(api.client)

  // Role-play replies come without nikud: point them from the words taught so far, for a Level 0 learner.
  const other = as === 'a' ? 'b' : 'a'
  const lex = useMemo(() => {
    const core = unit ? lessonById(unit)?.core : undefined
    return core ? roleplayLexicon(Object.values(CORE).indexOf(core)) : null
  }, [unit])
  const genders = { speaker: other === 'a' ? 'f' : 'm', listener: as === 'a' ? 'f' : 'm' } as const
  const point = (he: string): PointedToken[] => (lex ? pointLine(he, lex, genders) : he.split(/\s+/).filter(Boolean).map((raw) => ({ raw })))
  const sound = (toks: PointedToken[]) => toks.map((x) => (x.he ? translitText(x.he, lang) : '…')).join(' ')

  const learnerTurns = msgs.filter((m) => m.role === 'learner').length
  const lastMsg = msgs[msgs.length - 1]
  const lastTutor = [...msgs].reverse().find((m) => m.role === 'tutor')?.turn

  useEffect(() => {
    bottom.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [msgs, phase, help])

  useEffect(() => () => audio.current?.pause(), [])

  // Gate, load the article and the vault, then let the tutor open.
  useEffect(() => {
    let live = true
    const allowance = talkAllowance({ firstSeen: firstSeen(today), today, usedDays: usedDays(), isPlus: IS_PLUS })
    if (!tutor) {
      setBlocked('offline')
      setPhase('blocked')
      return
    }
    if (unit) {
      const lesson = lessonById(unit)
      rp.current = lesson ? roleplayFor(lesson, as) : null
      if (!rp.current) {
        setErr(t('talk.failed'))
        setPhase('error')
        return
      }
      void (async () => {
        vault.current = await api.listVault()
        if (live) await ask([])
      })()
      return () => {
        live = false
      }
    }
    if (allowance !== 'ok') {
      setBlocked(allowance)
      setPhase('blocked')
      return
    }
    void (async () => {
      const [todays, reads] = await Promise.all([loadToday(api.client, today, p.level).catch(() => []), api.readsOn(today)])
      if (!live) return
      if (!talkUnlocked(todays.map((x) => x.id), reads)) {
        setBlocked('finishFirst')
        setPhase('blocked')
        return
      }
      const a = cachedArticle(id ?? '') ?? (await loadArticle(api.client, id ?? '', p.voicePref))
      vault.current = await api.listVault()
      if (!live) return
      if (!a) {
        setErr(t('talk.failed'))
        setPhase('error')
        return
      }
      article.current = { title: stripNikud(a.title), text: stripNikud(a.body) }
      await ask([])
    })()
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, unit])

  async function ask(base: Msg[]) {
    const history: HistoryItem[] = base.map((m) => ({ role: m.role, he: m.he }))
    if (!tutor || (!article.current && !rp.current)) return
    const other = as === 'a' ? 'b' : 'a'
    setPhase('thinking')
    setHelp(false)
    try {
      const turn = await tutor({
        ...(rp.current ? { roleplay: rp.current } : { article: article.current! }),
        level: rp.current ? 0.5 : p.level,
        ui_lang: lang,
        voice: rp.current ? SPEAKERS[other].voice : p.voicePref,
        due_words: dueWords(vault.current, today).map((w) => stripNikud(w.lemma)),
        history,
      })
      if (!history.length && !rp.current) markUsed(today)
      const next = [...base]
      const last = next[next.length - 1]
      if (last?.role === 'learner' && turn.recast_he) next[next.length - 1] = { ...last, recast: { he: turn.recast_he, note: turn.recast_note } }
      next.push({ role: 'tutor', he: turn.reply_he, tr: turn.reply_tr, turn })
      setMsgs(next)
      const over = turn.done || history.filter((h) => h.role === 'learner').length >= (rp.current ? ROLEPLAY_TURNS : MAX_LEARNER_TURNS)
      if (over && unit) markRoleplay(unit)
      setPhase(over ? 'done' : 'ready')
      play(turn, next.length - 1)
    } catch {
      setErr(t('talk.failed'))
      setPhase('error')
    }
  }

  function play(turn: TutorTurn, i: number) {
    if (!turn.audio) return
    audio.current?.pause()
    const el = new Audio(`data:audio/mpeg;base64,${turn.audio}`)
    el.playbackRate = p.speed
    el.ontimeupdate = () => setPlaying({ i, word: activeTokenAt(turn.timings, el.currentTime) })
    el.onended = () => setPlaying(null)
    audio.current = el
    void el.play().catch(() => setPlaying(null))
  }

  async function send(said: string) {
    const text = said.trim()
    if (!text) {
      setErr(t('talk.notHeard'))
      setPhase('ready')
      return
    }
    setErr('')
    setTyped('')
    const learner: Msg = { role: 'learner', he: text }
    const all = [...msgs, learner]
    setMsgs(all)
    // saying a due vault word counts as recalling it
    for (const w of dueWords(vault.current, today)) {
      if (recalled(w, text)) {
        const upd = applyEncounter(w, 'recall_success', today)
        vault.current = vault.current.map((x) => (x.lemma === w.lemma ? upd : x))
        void api.putVaultWord(upd)
      }
    }
    await ask(all)
  }

  async function startRec() {
    setErr('')
    audio.current?.pause()
    try {
      rec.current = await startRecording(30)
      setPhase('recording')
    } catch {
      setErr(t('shadow.noMic'))
    }
  }

  async function stopRec() {
    const r = rec.current
    rec.current = null
    if (!r || !transcribe) return
    setPhase('transcribing')
    try {
      const blob = await r.stop()
      await send(await transcribe(blob))
    } catch {
      setErr(t('shadow.failed'))
      setPhase('ready')
    }
  }

  return (
    <div className="flex min-h-full flex-col pb-[calc(env(safe-area-inset-bottom)+11rem)]">
      <header className="sticky top-0 z-20 flex items-center gap-2 bg-cream/90 px-4 py-3 backdrop-blur">
        <Link to={unit ? '/today' : `/read/${id}`} className="btn-ghost px-3 py-2" aria-label={t('reader.back')}>
          ←
        </Link>
        <p className="flex-1 text-lg font-extrabold">💬 {unit ? t('aleph.roleplayTitle', { name: SPEAKERS[as].latin }) : t('talk.title')}</p>
      </header>

      {phase === 'blocked' && (
        <div className="mx-5 mt-8 rounded-3xl bg-white p-6 text-center shadow">
          <div className="text-5xl">{blocked === 'plusOnly' ? '✨' : blocked === 'offline' ? '📶' : blocked === 'finishFirst' ? '📰' : '🌙'}</div>
          <p className="mt-3 text-lg font-extrabold">{t(`talk.blocked.${blocked}`)}</p>
          <p className="mt-2 text-sm text-ink/60">{t(`talk.blocked.${blocked}Body`)}</p>
          <Link to="/today" className="btn mt-5 block w-full bg-joy text-white">
            {t('talk.backToday')}
          </Link>
        </div>
      )}

      <div className="flex flex-col gap-3 px-4 pt-3">
        {msgs.map((m, i) =>
          m.role === 'tutor' ? (
            <div key={i} className="max-w-[88%] self-start rounded-3xl rounded-tl-md bg-white p-4 shadow">
              {unit && <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink/50">{SPEAKERS[other].latin}</p>}
              <TutorLine toks={point(m.he)} playing={playing?.i === i ? playing.word : -1} />
              {lex && <p className="mt-1 text-sm text-grape">{sound(point(m.he))}</p>}
              {showTr.has(i) && <p className="mt-1 text-sm text-ink/60">{m.tr}</p>}
              <div className="mt-2 flex gap-3 text-sm text-ink/60">
                {m.turn?.audio && (
                  <button onClick={() => play(m.turn!, i)} aria-label={t('talk.replay')}>
                    🔊 {t('talk.replay')}
                  </button>
                )}
                <button className="underline" onClick={() => setShowTr((s) => new Set(s.has(i) ? [...s].filter((x) => x !== i) : [...s, i]))}>
                  {showTr.has(i) ? t('talk.hideTr') : t('talk.showTr')}
                </button>
              </div>
            </div>
          ) : (
            <div key={i} className="max-w-[88%] self-end">
              <p dir="rtl" lang="he" className="he he-print rounded-3xl rounded-tr-md bg-sea px-4 py-3 text-xl text-white shadow">
                {m.he}
              </p>
              {m.recast && (
                <div className="mt-1 rounded-2xl bg-lemon/40 px-3 py-2 text-sm">
                  <span className="font-bold">{t('talk.better')}</span>{' '}
                  <span dir="rtl" lang="he" className="he text-base">
                    {point(m.recast.he).map((x) => x.he ?? x.raw).join(' ')}
                  </span>
                  {m.recast.note && <span className="block text-ink/60">{m.recast.note}</span>}
                </div>
              )}
            </div>
          ),
        )}
        {phase === 'thinking' && <p className="self-start rounded-3xl bg-white px-4 py-3 text-ink/50 shadow">…</p>}
        {phase === 'loading' && <p className="text-center text-ink/50">{t('talk.starting')}</p>}
        {help && lastTutor && (
          <div className="self-end rounded-2xl border-2 border-dashed border-grape/40 bg-white p-3 text-sm">
            <p className="text-ink/60">{t('talk.youCouldSay')}</p>
            <p dir="rtl" lang="he" className="he mt-1 text-xl">
              {point(lastTutor.suggestion_he).map((x) => x.he ?? x.raw).join(' ')}
            </p>
            {lex && <p className="text-grape">{sound(point(lastTutor.suggestion_he))}</p>}
            <p className="text-ink/60">{lastTutor.suggestion_tr}</p>
          </div>
        )}
        {phase === 'done' && (
          <div className="mt-2 rounded-3xl bg-white p-5 text-center shadow">
            <div className="text-5xl">🌟</div>
            <p className="mt-2 text-lg font-extrabold">{t('talk.doneTitle', { n: learnerTurns })}</p>
            <Link to="/today" className="btn mt-4 block w-full bg-joy text-white">
              {t('talk.backToday')}
            </Link>
          </div>
        )}
        {err && <p className="rounded-2xl bg-pomegranate/10 p-3 text-sm text-pomegranate">{err}</p>}
        {phase === 'error' && (
          <button className="btn-ghost self-center px-4 py-2" onClick={() => void ask(msgs)}>
            {t('talk.retry')}
          </button>
        )}
        <div ref={bottom} />
      </div>

      {(phase === 'ready' || phase === 'recording' || phase === 'transcribing') && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-xl rounded-t-3xl bg-white p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-2xl">
          {typing ? (
            // The keyboard covers the chat on a phone: keep the line being answered in view above the input.
            lastMsg?.role === 'tutor' && (
              <div className="max-h-40 overflow-y-auto rounded-2xl bg-cream p-3" data-testid="answering">
                <TutorLine toks={point(lastMsg.he)} playing={-1} small />
                {lex && <p className="text-sm text-grape">{sound(point(lastMsg.he))}</p>}
                {showTr.has(msgs.length - 1) && <p className="text-sm text-ink/60">{lastMsg.tr}</p>}
              </div>
            )
          ) : (
          <>
          <p className="text-center text-sm text-ink/60">
            {phase === 'recording' ? t('shadow.recording') : phase === 'transcribing' ? t('shadow.checking') : t('talk.hint')}
          </p>
          <div className="mt-3 flex items-center justify-center gap-4">
            <button className="btn-ghost px-4 py-3 text-sm" onClick={() => setHelp(!help)} disabled={phase !== 'ready'}>
              💡 {t('talk.help')}
            </button>
            {phase === 'recording' ? (
              <button className="grid h-16 w-16 place-items-center rounded-full bg-pomegranate text-2xl text-white shadow-lg" onClick={() => void stopRec()} aria-label={t('shadow.stop')}>
                ■
              </button>
            ) : (
              <button className="grid h-16 w-16 place-items-center rounded-full bg-grape text-2xl text-white shadow-lg disabled:opacity-50" onClick={() => void startRec()} disabled={phase !== 'ready'} aria-label={t('shadow.record')}>
                🎤
              </button>
            )}
          </div>
          </>
          )}
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              // Read the box itself: on iOS the last state update can lag behind the text (autocorrect, predictive
              // text), which once sent only the first two letters.
              const text = input.current?.value ?? typed
              input.current?.blur()
              void send(text)
            }}
          >
            <input
              ref={input}
              name="answer"
              dir="auto"
              lang="he"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="send"
              placeholder={t('talk.typeInstead')}
              className="min-w-0 flex-1 rounded-2xl border border-ink/15 px-3 py-2 text-base"
              disabled={phase !== 'ready'}
            />
            <button className="btn-ghost px-3 py-2 text-sm" onMouseDown={(e) => e.preventDefault()} disabled={phase !== 'ready' || !typed.trim()}>
              {t('talk.send')}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}

/** A tutor line word by word (pointed where the words were taught), with the word being spoken highlighted. */
function TutorLine({ toks, playing, small }: { toks: PointedToken[]; playing: number; small?: boolean }) {
  return (
    <p dir="rtl" lang="he" className={`he he-print leading-relaxed ${small ? 'text-xl' : 'text-2xl'}`}>
      {toks.map((w, j) => (
        <span key={j} className={`rounded-md px-0.5 ${playing === j ? 'bg-lemon' : ''}`}>
          {w.he ?? w.raw}{' '}
        </span>
      ))}
    </p>
  )
}
