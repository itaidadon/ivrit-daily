import { motion } from 'framer-motion'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Gloss } from '../lib/articles'
import { glossFor } from '../lib/articles'
import { levelAfterArticle, milestoneFor, versionLevel, type Feedback } from '../lib/level'

export interface KeyWord {
  lemma: string
  translation: string
  /** Token index of one occurrence, for the vault's context sentence. */
  idx?: number
}

/** Up to 5 key words: the learner's own saves first, otherwise the article's most frequent content words. */
export function keyWords(saved: KeyWord[], glossary: (Gloss | null)[], lang: string): KeyWord[] {
  if (saved.length) return saved.slice(0, 5)
  const count = new Map<string, { g: Gloss; n: number; idx: number }>()
  for (const [idx, g] of glossary.entries()) {
    if (!g || !/^(noun|verb|adjective)$/.test(g[2]) || g[0].length < 3) continue
    const c = count.get(g[0]) ?? { g, n: 0, idx }
    c.n++
    count.set(g[0], c)
  }
  return [...count.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, 4)
    .map(({ g, idx }) => ({ lemma: g[0], translation: glossFor(g, lang), idx }))
}

interface Props {
  level: number
  tapShare: number
  passiveToday: number
  words: KeyWord[]
  wordsLabel: 'done.newWords' | 'done.keyWords' | 'done.autoAdded'
  hasNext: boolean
  onLevel: (next: number, delta: number, source: 'passive' | 'feedback') => void
  onNext: () => void
  onReplay: () => void
  onBack: () => void
}

const CHEERS = 3

export default function FeedbackCard({ level, tapShare, passiveToday, words, wordsLabel, hasNext, onLevel, onNext, onReplay, onBack }: Props) {
  const { t } = useTranslation()
  const [answer, setAnswer] = useState<Feedback | null>(null)
  const [after, setAfter] = useState(level)
  const [cheer] = useState(() => Math.floor(Math.random() * CHEERS))

  function pick(f: Feedback) {
    if (answer) return
    setAnswer(f)
    const c = levelAfterArticle(level, f, tapShare, passiveToday)
    setAfter(c.level)
    onLevel(c.level, c.delta, c.source)
  }

  const versionChanged = versionLevel(after) !== versionLevel(level)
  const before = milestoneFor(level)
  const now = milestoneFor(after)

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-40 grid place-items-end bg-ink/40 sm:place-items-center">
      <motion.div initial={{ y: 80 }} animate={{ y: 0 }} className="w-full max-w-xl rounded-t-3xl bg-cream p-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] shadow-2xl sm:rounded-3xl">
        <div className="text-center text-4xl">✨</div>
        <p className="mt-1 text-center text-2xl font-extrabold">{t(`done.cheer${cheer}`)}</p>

        {words.length > 0 && (
          <div className="mt-4">
            <p className="text-sm font-semibold text-ink/60">{t(wordsLabel)}</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {words.map((w) => (
                <li key={w.lemma} className="rounded-2xl bg-white px-3 py-1.5 shadow-sm ring-1 ring-ink/10">
                  <span dir="rtl" className="he-print text-lg font-bold">
                    {w.lemma}
                  </span>{' '}
                  <span className="text-sm text-ink/60">{w.translation}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-5 text-sm font-semibold text-ink/60">{t('done.howWasIt')}</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {(['easy', 'right', 'hard'] as Feedback[]).map((f) => (
            <button key={f} onClick={() => pick(f)} disabled={!!answer} className={`btn px-2 py-3 text-sm ${answer === f ? 'bg-sea text-white' : 'bg-white ring-1 ring-ink/10'} ${answer && answer !== f ? 'opacity-40' : ''}`}>
              {t(`feedback.${f}`)}
            </button>
          ))}
        </div>
        {answer && (
          <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 text-center text-sm" role="status">
            {now.n !== before.n
              ? t('done.milestone', { name: t(`milestones.${now.id}`), emoji: now.emoji })
              : versionChanged
                ? t(after > level ? 'done.switchUp' : 'done.switchDown', { level: versionLevel(after).toFixed(1) })
                : t('done.levelNow', { level: after.toFixed(1) })}
          </motion.p>
        )}

        <button className="btn mt-5 w-full bg-joy text-white" onClick={onBack} disabled={!answer}>
          {t('done.finish')} ✓
        </button>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button className="btn bg-white text-sm ring-1 ring-ink/10" onClick={onReplay}>
            🔁 {t('done.replay')}
          </button>
          {hasNext && (
            <button className="btn bg-white text-sm ring-1 ring-ink/10" onClick={onNext} disabled={!answer}>
              {t('done.next')} →
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}
