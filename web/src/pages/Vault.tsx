import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cachedArticle } from '../lib/content'
import { stripNikud } from '../lib/hebrew'
import { fastTrack, INTERVALS, isoDate, type VaultWord, type WordStatus } from '../lib/vault'
import { useApp, useSyncTick } from '../state'
import { useCached } from '../lib/useCached'

const NONE: VaultWord[] = []

const FILTERS: (WordStatus | 'all')[] = ['all', 'new', 'learning', 'known']
const STATUS_COLOR: Record<WordStatus, string> = { new: 'bg-pomegranate', learning: 'bg-sunset', known: 'bg-sea' }

export default function Vault() {
  const { t } = useTranslation()
  const { api, profile } = useApp()
  const synced = useSyncTick()
  const [bump, setBump] = useState(0)
  const cachedWords = useCached<VaultWord[]>('vault:words', () => api.listVault(), [api, synced, bump])
  const words = cachedWords ?? NONE
  const loadedOnce = cachedWords !== undefined
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all')
  const [q, setQ] = useState('')
  const audio = useRef<HTMLAudioElement | null>(null)


  const shown = useMemo(() => {
    const query = stripNikud(q.trim().toLowerCase())
    return words.filter(
      (w) =>
        (filter === 'all' || w.status === filter) &&
        (!query || stripNikud(w.lemma).includes(query) || stripNikud(w.surface).includes(query) || w.translation.toLowerCase().includes(query) || w.translit.toLowerCase().includes(query)),
    )
  }, [words, filter, q])

  function play(w: VaultWord) {
    const a = cachedArticle(w.articleId)
    const v = a?.audio?.[profile!.voicePref] ?? a?.audio?.dalit
    if (!v) return
    const [s, e] = v.timings[w.tokenIdx]
    audio.current?.pause()
    const el = new Audio(v.url)
    audio.current = el
    el.currentTime = s
    void el.play()
    const stop = () => {
      if (el.currentTime >= e + 0.05) el.pause()
      else requestAnimationFrame(stop)
    }
    requestAnimationFrame(stop)
  }

  async function update(w: VaultWord | null, lemma: string) {
    if (w) await api.putVaultWord(w)
    else await api.removeVaultWord(lemma)
    setBump((n) => n + 1)
  }

  return (
    <div className="px-5 pt-8">
      <h1 className="text-3xl font-extrabold">💎 {t('vault.title')}</h1>
      <p className={`text-ink/60 ${loadedOnce ? '' : 'invisible'}`}>{t('vault.count', { count: words.length })}</p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('vault.search')} className="mt-4 w-full rounded-2xl bg-white px-4 py-3 ring-1 ring-ink/10 outline-none focus:ring-2 focus:ring-sea" />
      <div className="mt-3 flex gap-2 overflow-x-auto">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${filter === f ? 'bg-ink text-white' : 'bg-white ring-1 ring-ink/10'}`}>
            {t(`vault.f.${f}`)}
          </button>
        ))}
      </div>

      {loadedOnce && words.length === 0 && <p className="card mt-6 text-center text-ink/60">{t('vault.empty')}</p>}

      <ul className="mt-4 space-y-3">
        {shown.map((w) => {
          const step = Math.max(0, INTERVALS.indexOf(w.intervalDays))
          return (
            <li key={w.lemma} className="card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-bold">{w.translation}</p>
                  <p className="text-sm text-ink/60">
                    {w.translit} · {t('vault.seen', { count: w.timesSeen })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button className="btn-ghost px-3 py-2" onClick={() => play(w)} aria-label={t('reader.playWord')}>
                    🔊
                  </button>
                  <p lang="he" dir="rtl" className="he he-print text-3xl font-bold">{w.lemma}</p>
                </div>
              </div>
              <p lang="he" dir="rtl" className="he he-print mt-2 text-lg text-ink/70">{w.sentence}</p>
              <div className="mt-3 flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold text-white ${STATUS_COLOR[w.status]}`}>{t(`vault.f.${w.status}`)}</span>
                <div className="flex flex-1 gap-1" aria-label={t('vault.progress')}>
                  {INTERVALS.map((_, i) => (
                    <span key={i} className={`h-1.5 flex-1 rounded-full ${i < step + (w.successes ? 1 : 0) ? STATUS_COLOR[w.status] : 'bg-ink/10'}`} />
                  ))}
                </div>
              </div>
              <div className="mt-3 flex gap-2 text-sm">
                {w.status !== 'known' && !w.fastTrack && (
                  <button className="rounded-full bg-sea/10 px-3 py-1 font-semibold text-sea" onClick={() => void update(fastTrack(w, isoDate(new Date())), w.lemma)}>
                    ✓ {t('vault.iKnow')}
                  </button>
                )}
                {w.status !== 'known' && w.fastTrack && <span className="rounded-full bg-lemon/40 px-3 py-1 font-semibold">🧩 {t('vault.inCrossword')}</span>}
                <button className="rounded-full bg-ink/5 px-3 py-1 text-ink/60" onClick={() => void update(null, w.lemma)}>
                  {t('vault.remove')}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
