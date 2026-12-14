import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CATEGORY_STYLE, type Article } from '../lib/articles'
import { loadTodayResult, prefetchArticle } from '../lib/content'
import { useCached } from '../lib/useCached'
import { milestoneFor } from '../lib/level'
import { dueWords, isoDate } from '../lib/vault'
import { firstSeen, talkUnlocked } from '../lib/talk'
import { useApp, useSyncTick } from '../state'
import AlephToday from '../components/AlephToday'
import { inTrack, isLessonRead } from '../lib/track'
import { useTrack } from '../lib/useTrack'

// Last loaded list, so coming back to Today doesn't show a skeleton again.
// Each card gets its own colour, whatever the category (two news stories shouldn't both be blue).
const CARD_GRADIENTS = ['from-sunset to-lemon', 'from-grape to-pomegranate', 'from-sky to-sea', 'from-pomegranate to-sunset', 'from-sea to-grape']

let lastLoaded: { key: string; articles: Article[] } | null = null

export default function Today() {
  const { t, i18n } = useTranslation()
  const { profile, api, nickname } = useApp()
  const synced = useSyncTick()
  const today = isoDate(new Date())
  // Learner data comes from the device store; cached per screen so coming back shows it at once.
  const mine = useCached(`today:${today}`, async () => {
    const [r, v] = await Promise.all([api.readsOn(today), api.listVault()])
    return { read: r.filter((id) => !isLessonRead(id)), lessons: r.filter(isLessonRead).length, lemmas: v.map((w) => w.lemma), due: dueWords(v, today).length }
  }, [api, synced])
  const read = mine?.read ?? []
  const due = mine?.due ?? 0
  const savedLemmas = new Set(mine?.lemmas ?? [])
  const [track] = useTrack()
  // undefined while the track state loads, so neither view flashes before the other
  const aleph = track === undefined ? undefined : inTrack(track)
  const ms = milestoneFor(profile!.level)
  const lang = (i18n.resolvedLanguage ?? 'en') as 'en' | 'fr' | 'es'
  const key = `${isoDate(new Date())}:${profile!.level}`
  const [loaded, setLoaded] = useState<Article[] | null>(lastLoaded?.key === key ? lastLoaded.articles : null)
  const [animate] = useState(() => lastLoaded === null)
  const articles = loaded ?? []
  const total = articles.length
  const isSeed = articles[0]?.id.startsWith('seed-')

  // the free tutor week counts from the first day the learner opened Today
  useEffect(() => void firstSeen(isoDate(new Date())), [])
  useEffect(() => {
    // Daily articles start at level 1: learners in the Aleph track don't load them.
    if (aleph !== false) return
    let live = true
    void (async () => {
      // A request can fail while sign-in is still settling (e.g. right after onboarding): retry before
      // falling back to the samples, so they never flash ahead of the real articles.
      for (let attempt = 0; attempt < 3 && live; attempt++) {
        const r = await loadTodayResult(api.client, isoDate(new Date()), profile!.level)
        if (!live) return
        if (!r.failed || attempt === 2) {
          lastLoaded = { key, articles: r.articles }
          // Same list as shown: keep it, so a background reload doesn't redraw the cards.
          setLoaded((cur) => (cur && JSON.stringify(cur.map((a) => a.id)) === JSON.stringify(r.articles.map((a) => a.id)) ? cur : r.articles))
          // Warm each article's text and glossary, so opening one shows it at once.
          for (const a of r.articles) void prefetchArticle(api.client, a.id)
          return
        }
        await new Promise((res) => setTimeout(res, 800 * (attempt + 1)))
      }
    })()
    return () => {
      live = false
    }
  }, [api, profile?.level, key, aleph])


  const pct = total ? Math.round((read.length / total) * 100) : 0
  const readToday = articles.filter((a) => read.includes(a.id)).length
  const canTalk = talkUnlocked(articles.map((a) => a.id), read)
  const [pickTalk, setPickTalk] = useState(false)

  if (aleph !== false) {
    const lessons = mine?.lessons ?? 0
    return (
      <div className="px-5 pt-8">
        <header className="flex items-center justify-between">
          <div>
            <p lang="he" dir="rtl" className="he he-print text-3xl font-bold">שָׁלוֹם!</p>
            <p className="text-sm text-ink/60">sha-LOM · {nickname ? t('today.greetingName', { name: nickname }) : t('today.greeting')}</p>
          </div>
          <div className="grid h-16 w-16 place-items-center rounded-full text-3xl" style={{ background: lessons ? 'var(--color-sea)' : '#0000000f' }}>
            {lessons ? '✓' : '🌰'}
          </div>
        </header>
        <p className="mt-2 text-sm text-ink/60">
          🌰 {t('aleph.levelZero')} · {t('milestones.garin')}
        </p>
        {due > 0 && <ReviewCard due={due} />}
        {track && <AlephToday track={track} />}
      </div>
    )
  }

  return (
    <div className="px-5 pt-8">
      <header className="flex items-center justify-between">
        <div>
          <p lang="he" dir="rtl" className="he he-print text-3xl font-bold">בֹּקֶר טוֹב!</p>
          <p className="text-sm text-ink/60">boker tov · {nickname ? t('today.greetingName', { name: nickname }) : t('today.greeting')}</p>
        </div>
        <div className="relative grid h-16 w-16 place-items-center rounded-full" style={{ background: `conic-gradient(var(--color-pomegranate) ${pct}%, #0000000f 0)` }}>
          <div className="grid h-12 w-12 place-items-center rounded-full bg-cream text-sm font-bold">
            {read.length}/{total}
          </div>
        </div>
      </header>
      <p className="mt-2 text-sm text-ink/60">
        {ms.emoji} {t(`milestones.${ms.id}`)} · {t('today.progress', { read: read.length, total })}
      </p>

      {due > 0 && <ReviewCard due={due} />}

      {!loaded && (
        <ul className="mt-6 space-y-4" aria-busy="true" aria-label={t('today.loading')}>
          {[0, 1, 2].map((i) => (
            <li key={i} className="h-36 animate-pulse rounded-3xl bg-ink/10" />
          ))}
        </ul>
      )}
      <ul className="mt-6 space-y-4">
        {articles.map((a, i) => {
          const st = CATEGORY_STYLE[a.category]
          const bg = CARD_GRADIENTS[i % CARD_GRADIENTS.length]
          const done = read.includes(a.id)
          const hasSaved = a.glossary.some((g) => g && savedLemmas.has(g[0]))
          return (
            <motion.li key={a.id} initial={animate ? { opacity: 0, y: 16 } : false} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 * i }}>
              <Link to={`/read/${a.id}`} className={`block overflow-hidden rounded-3xl bg-gradient-to-br ${bg} p-5 text-white shadow-lg transition hover:-translate-y-0.5`}>
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-white/90">
                  <span>
                    {st.emoji} {t(`today.cat.${a.category}`)}
                  </span>
                  <span className="flex items-center gap-2">
                    {hasSaved && <span title={t('today.hasSaved')} className="h-2.5 w-2.5 rounded-full bg-lemon" />}
                    {done ? '✓ ' + t('today.read') : t('today.minutes', { count: a.minutes })}
                  </span>
                </div>
                <h2 lang="he" dir="rtl" className="he he-print mt-3 text-3xl font-bold leading-tight">{a.title}</h2>
                <p className="mt-1 text-white/90">{a.titleTranslation[lang]}</p>
              </Link>
            </motion.li>
          )
        })}
      </ul>
      {loaded && total > 0 &&
        (canTalk ? (
          <div className="mt-6 rounded-3xl bg-white p-4 shadow ring-2 ring-sea">
            <button className="flex w-full items-center gap-3 text-left" onClick={() => setPickTalk(!pickTalk)} aria-expanded={pickTalk}>
              <span className="text-3xl">💬</span>
              <span className="flex-1">
                <span className="block font-bold">{t('talk.cta')}</span>
                <span className="block text-sm text-ink/60">{t('talk.ctaSub')}</span>
              </span>
              <span className="text-xl">{pickTalk ? '▴' : '▾'}</span>
            </button>
            {pickTalk && (
              <ul className="mt-3 space-y-2">
                {articles.map((a) => (
                  <li key={a.id}>
                    <Link to={`/talk/${a.id}`} className="flex items-center gap-3 rounded-2xl bg-cream px-3 py-2">
                      <span>{CATEGORY_STYLE[a.category].emoji}</span>
                      <span className="flex-1">
                        <span lang="he" dir="rtl" className="he he-print block text-lg font-bold">{a.title}</span>
                        <span className="block text-xs text-ink/60">{a.titleTranslation[lang]}</span>
                      </span>
                      <span>→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="mt-6 flex items-center gap-3 rounded-3xl bg-ink/5 p-4 text-ink/60" aria-disabled="true">
            <span className="text-3xl grayscale">💬</span>
            <span className="flex-1">
              <span className="block font-bold">🔒 {t('talk.locked')}</span>
              <span className="block text-sm">{t('talk.lockedSub', { read: readToday, total })}</span>
            </span>
          </div>
        ))}
      {isSeed && <p className="mt-6 text-center text-sm text-ink/50">{t('today.seedNote')}</p>}
    </div>
  )
}

function ReviewCard({ due }: { due: number }) {
  const { t } = useTranslation()
  return (
    <Link to="/review" className="mt-4 flex items-center gap-3 rounded-3xl bg-white p-4 shadow ring-2 ring-grape">
      <span className="text-3xl">🧠</span>
      <span className="flex-1">
        <span className="block font-bold">{t('review.cta', { count: Math.min(due, 10) })}</span>
        <span className="block text-sm text-ink/60">{t('review.ctaSub')}</span>
      </span>
      <span className="text-xl">→</span>
    </Link>
  )
}
