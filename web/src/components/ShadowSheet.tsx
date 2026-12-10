import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { tokenize } from '../lib/hebrew'
import { scoreAttempt, sentences, type Attempt } from '../lib/shadow'

interface Props {
  tokens: string[]
  titleCount: number
  nikud: boolean
  script: 'print' | 'cursive'
  /** Play the article audio from token a to token b. */
  playRange: (a: number, b: number) => void
  /** Speech to text; the recording is not kept anywhere. */
  transcribe: ((audio: Blob) => Promise<string>) | null
  onClose: (scores: number[]) => void
  /** Only these sentences (token ranges); default: the whole article. */
  ranges?: [number, number][]
  /** Line under the title, e.g. why this step is here. */
  intro?: string
  /** Label of the close button at the top (e.g. "Skip" for the end-of-article step). */
  closeLabel?: string
}

type Phase = 'idle' | 'recording' | 'checking' | 'done' | 'error'
const MAX_SECONDS = 20

function pickMime() {
  const opts = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
  return typeof MediaRecorder !== 'undefined' ? opts.find((m) => MediaRecorder.isTypeSupported?.(m)) : undefined
}

/** "Say it back": listen to one sentence, say it, see which words came through. */
export default function ShadowSheet({ tokens, titleCount, nikud, script, playRange, transcribe, onClose, ranges, intro, closeLabel }: Props) {
  const { t } = useTranslation()
  const list = ranges ?? sentences(tokens, titleCount)
  const [n, setN] = useState(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const [err, setErr] = useState('')
  const [heard, setHeard] = useState('')
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const scores = useRef<number[]>([])
  const rec = useRef<MediaRecorder | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [a, b] = list[n] ?? [0, -1]
  const words = tokens.slice(a, b + 1)
  const finished = n >= list.length

  useEffect(() => () => rec.current?.stream.getTracks().forEach((tr) => tr.stop()), [])

  async function start() {
    setErr('')
    if (!transcribe || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      setPhase('error')
      setErr(t('shadow.offline'))
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = pickMime()
      const r = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      const chunks: Blob[] = []
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      r.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop())
        setPhase('checking')
        try {
          const text = await transcribe(new Blob(chunks, { type: r.mimeType || mimeType || 'audio/webm' }))
          const res = scoreAttempt(words.map((w) => tokenize(w)[0]?.word ?? w), text)
          setHeard(text)
          setAttempt(res)
          setPhase('done')
        } catch {
          setPhase('error')
          setErr(t('shadow.failed'))
        }
      }
      rec.current = r
      r.start()
      setPhase('recording')
      timer.current = setTimeout(() => stop(), MAX_SECONDS * 1000)
    } catch {
      setPhase('error')
      setErr(t('shadow.noMic'))
    }
  }
  function stop() {
    if (timer.current) clearTimeout(timer.current)
    if (rec.current?.state === 'recording') rec.current.stop()
  }
  function next() {
    if (attempt) scores.current.push(attempt.score)
    setAttempt(null)
    setHeard('')
    setPhase('idle')
    setN(n + 1)
  }

  const avg = scores.current.length ? Math.round((scores.current.reduce((x, y) => x + y, 0) / scores.current.length) * 100) : 0

  return (
    <>
      <div className="fixed inset-0 z-30 bg-ink/40" />
      <motion.div
        role="dialog"
        aria-label={t('shadow.title')}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 26, stiffness: 300 }}
        className="fixed inset-x-0 bottom-0 z-40 mx-auto max-h-[85vh] max-w-xl overflow-y-auto rounded-t-3xl bg-white p-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <p className="text-lg font-extrabold">🎤 {t('shadow.title')}</p>
          {closeLabel ? (
            <button className="btn-ghost px-3 py-1 text-sm" onClick={() => onClose(scores.current)}>
              {closeLabel}
            </button>
          ) : (
            <button className="px-2 text-2xl text-ink/40" onClick={() => onClose(scores.current)} aria-label={t('shadow.close')}>
              ×
            </button>
          )}
        </div>

        {intro && !finished && <p className="mt-1 text-sm text-ink/60">{intro}</p>}
        {finished ? (
          <div className="py-6 text-center">
            <div className="text-5xl">{avg >= 80 ? '🌟' : avg >= 50 ? '👏' : '💪'}</div>
            <p className="mt-2 text-xl font-extrabold">{t('shadow.summary', { pct: avg })}</p>
            <button className="btn mt-5 w-full bg-joy text-white" onClick={() => onClose(scores.current)}>
              {t('shadow.done')}
            </button>
          </div>
        ) : (
          <>
            <p className="mt-1 text-xs text-ink/50">{t('shadow.progress', { n: n + 1, total: list.length })}</p>
            <p dir="rtl" lang="he" className={`he mt-4 text-3xl leading-relaxed ${script === 'cursive' ? 'he-cursive' : 'he-print'}`}>
              {words.map((w, i) => {
                const tk = tokenize(w)[0]
                const shown = nikud ? w : (tk ? tk.lead + tk.word.replace(/[֑-ׇ]/g, '') + tk.trail : w)
                const cls = attempt ? (attempt.ok[i] ? 'text-green-700' : 'text-pomegranate underline decoration-2') : ''
                return (
                  <span key={i} className={cls}>
                    {shown}{' '}
                  </span>
                )
              })}
            </p>

            {phase === 'done' && attempt && (
              <div className="mt-3 rounded-2xl bg-cream p-3 text-sm">
                <p className="font-bold">{t('shadow.score', { ok: attempt.ok.filter(Boolean).length, total: attempt.ok.length })}</p>
                <p className="mt-1 text-ink/60">
                  {t('shadow.heard')} <span dir="rtl" lang="he" className="he">{heard || '…'}</span>
                </p>
              </div>
            )}
            {phase === 'error' && <p className="mt-3 rounded-2xl bg-pomegranate/10 p-3 text-sm text-pomegranate">{err}</p>}

            <div className="mt-5 flex items-center justify-center gap-4">
              <button className="btn-ghost px-4 py-3" onClick={() => playRange(a, b)} disabled={phase === 'recording'}>
                🔊 {t('shadow.listen')}
              </button>
              {phase === 'recording' ? (
                <button className="grid h-20 w-20 animate-pulse place-items-center rounded-full bg-pomegranate text-3xl text-white shadow-lg" onClick={stop} aria-label={t('shadow.stop')}>
                  ■
                </button>
              ) : (
                <button
                  className="grid h-20 w-20 place-items-center rounded-full bg-joy text-3xl text-white shadow-lg disabled:opacity-50"
                  onClick={() => void start()}
                  disabled={phase === 'checking'}
                  aria-label={t('shadow.record')}
                >
                  {phase === 'checking' ? '⏳' : '🎤'}
                </button>
              )}
              <button className="btn-ghost px-4 py-3" onClick={next} disabled={phase === 'recording' || phase === 'checking'}>
                {phase === 'done' ? t('shadow.next') : t('shadow.skip')} →
              </button>
            </div>
            <p className="mt-3 text-center text-xs text-ink/50">
              {phase === 'recording' ? t('shadow.recording') : phase === 'checking' ? t('shadow.checking') : t('shadow.hint')}
            </p>
          </>
        )}
      </motion.div>
    </>
  )
}
