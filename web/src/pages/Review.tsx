import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { stripNikud } from '../lib/hebrew'
import { wordKey } from '../lib/shadow'
import { startRecording, transcriber } from '../lib/stt'
import { applyEncounter, dueWords, isoDate, type VaultWord } from '../lib/vault'
import { useApp } from '../state'

const KEYS = ['קראטוןםפ', 'שדגכעיחלךף', 'זסבהנמצתץ']
const PER_DAY = 10

/** Did the learner produce the word? Typed or heard, nikud and optional vav/yod don't matter. */
export function recalled(w: Pick<VaultWord, 'surface' | 'answer' | 'lemma'>, said: string): boolean {
  const targets = new Set([w.surface, w.answer ?? '', w.lemma].filter(Boolean).map(wordKey))
  // also accept the word without its one-letter prefixes (ו, ה, ב, ל, מ, ש, כ)
  const forms = said.split(/\s+/).flatMap((x) => {
    const k = wordKey(x)
    return [k, k.replace(/^[והבלמשכ]{1,2}/, '')]
  })
  return forms.some((f) => f && (targets.has(f) || [...targets].some((t) => t.replace(/^[והבלמשכ]{1,2}/, '') === f)))
}

/** The sentence the word was saved from, with the word blanked out. */
export function gapped(w: Pick<VaultWord, 'sentence' | 'surface'>): string {
  if (!w.sentence) return ''
  const s = w.sentence.split(/\s+/)
  const i = s.findIndex((tok) => stripNikud(tok).includes(stripNikud(w.surface)))
  if (i < 0) return ''
  s[i] = s[i].replace(/[א-ת֑-ׇ]+/, '＿＿＿')
  return s.join(' ')
}

/** Active recall: from the meaning and the sentence gap, type or say the Hebrew word. */
export default function Review() {
  const { t, i18n } = useTranslation()
  const { api } = useApp()
  const today = isoDate(new Date())
  const [queue, setQueue] = useState<VaultWord[] | null>(null)
  const [n, setN] = useState(0)
  const [typed, setTyped] = useState('')
  const [result, setResult] = useState<null | { ok: boolean; heard?: string }>(null)
  const [busy, setBusy] = useState<'' | 'recording' | 'checking'>('')
  const [err, setErr] = useState('')
  const right = useRef(0)
  const rec = useRef<{ stop: () => Promise<Blob> } | null>(null)
  const transcribe = transcriber(api.client)

  useEffect(() => {
    void api.listVault().then((v) => setQueue(dueWords(v, today).slice(0, PER_DAY)))
  }, [api, today])

  if (!queue) return <div className="px-5 pt-8 text-ink/50">…</div>
  const w = queue[n]

  async function grade(ok: boolean, heard?: string) {
    setResult({ ok, heard })
    if (ok) right.current++
    await api.putVaultWord(applyEncounter(w, ok ? 'recall_success' : 'recall_fail', today))
  }
  function next() {
    setResult(null)
    setTyped('')
    setErr('')
    setN(n + 1)
  }
  async function mic() {
    setErr('')
    if (busy === 'recording') {
      setBusy('checking')
      try {
        const text = await transcribe!(await rec.current!.stop())
        await grade(recalled(w, text), text)
      } catch {
        setErr(t('shadow.failed'))
      }
      setBusy('')
      return
    }
    if (!transcribe || navigator.onLine === false) return setErr(t('shadow.offline'))
    try {
      rec.current = await startRecording(8)
      setBusy('recording')
    } catch {
      setErr(t('shadow.noMic'))
    }
  }

  if (!queue.length || n >= queue.length)
    return (
      <div className="px-5 pt-8">
        <h1 className="text-3xl font-extrabold">🧠 {t('review.title')}</h1>
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="card mt-6 text-center">
          <div className="text-5xl">{queue.length ? '🎉' : '🌱'}</div>
          <p className="mt-2 text-xl font-extrabold">{queue.length ? t('review.done', { ok: right.current, total: queue.length }) : t('review.empty')}</p>
          <Link to="/today" className="btn mt-4 inline-block bg-joy text-white">
            {t('review.back')}
          </Link>
        </motion.div>
      </div>
    )

  const meaning = w.clue || w.translation
  const gap = gapped(w)
  return (
    <div className="px-5 pt-8 pb-6">
      <h1 className="text-3xl font-extrabold">🧠 {t('review.title')}</h1>
      <p className="text-ink/60">{t('review.progress', { n: n + 1, total: queue.length })}</p>

      <div className="card mt-4">
        <p className="text-xs uppercase tracking-wide text-ink/50">{t('review.meaning')}</p>
        <p className="text-2xl font-bold" lang={i18n.resolvedLanguage}>{meaning}</p>
        {gap && (
          <p dir="rtl" lang="he" className="he he-print mt-3 text-2xl leading-relaxed text-ink/80">
            {gap}
          </p>
        )}
      </div>

      {result ? (
        <div className={`card mt-4 text-center ${result.ok ? 'ring-2 ring-green-500' : 'ring-2 ring-pomegranate'}`}>
          <p className="text-lg font-bold">{result.ok ? `✅ ${t('review.right')}` : `💡 ${t('review.answer')}`}</p>
          <p dir="rtl" lang="he" className="he he-print mt-1 text-4xl font-bold">{w.surface}</p>
          {result.heard != null && (
            <p className="mt-1 text-sm text-ink/60">
              {t('shadow.heard')} <span dir="rtl" className="he">{result.heard || '…'}</span>
            </p>
          )}
          <button className="btn mt-4 w-full bg-joy text-white" onClick={next}>
            {t('shadow.next')} →
          </button>
        </div>
      ) : (
        <>
          <div className="mt-4 flex items-center gap-3">
            <div dir="rtl" lang="he" className="he he-print min-h-14 flex-1 rounded-2xl bg-white px-4 py-2 text-3xl font-bold ring-2 ring-sky">
              {typed || <span className="text-base font-normal text-ink/40">{t('review.typeOrSay')}</span>}
            </div>
            <button
              onClick={() => void mic()}
              disabled={busy === 'checking'}
              className={`grid h-14 w-14 shrink-0 place-items-center rounded-full text-2xl text-white shadow ${busy === 'recording' ? 'animate-pulse bg-pomegranate' : 'bg-joy'}`}
              aria-label={busy === 'recording' ? t('shadow.stop') : t('review.say')}
            >
              {busy === 'recording' ? '■' : busy === 'checking' ? '⏳' : '🎤'}
            </button>
          </div>
          {err && <p className="mt-2 text-sm text-pomegranate">{err}</p>}
          <div dir="rtl" className="mt-3 space-y-1.5">
            {KEYS.map((row, ri) => (
              <div key={row} className="flex justify-center gap-1">
                {[...row].map((l) => (
                  <button key={l} onClick={() => setTyped(typed + l)} className="h-11 min-w-0 max-w-9 flex-1 rounded-lg bg-white text-lg font-bold shadow ring-1 ring-ink/10 active:bg-lemon">
                    {l}
                  </button>
                ))}
                {ri === KEYS.length - 1 && (
                  <button onClick={() => setTyped(typed.slice(0, -1))} className="h-11 min-w-0 max-w-12 flex-[1.5] rounded-lg bg-white shadow ring-1 ring-ink/10" aria-label={t('crossword.delete')}>
                    ⌫
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-3">
            <button className="btn-ghost flex-1 py-3" onClick={() => void grade(false)}>
              {t('review.dontKnow')}
            </button>
            <button className="btn flex-1 bg-joy py-3 text-white disabled:opacity-50" disabled={!typed} onClick={() => void grade(recalled(w, typed))}>
              {t('review.check')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
