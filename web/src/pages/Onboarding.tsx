import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import AuthForm from '../components/AuthForm'
import OnboardingDemo from '../components/OnboardingDemo'
import { SEED_ARTICLES } from '../content/seed'
import { defaultProfile, type Profile, type VoicePref } from '../lib/backend'
import { tokenize } from '../lib/hebrew'
import { calibrate, milestoneFor, startLevel, type Feedback } from '../lib/level'
import { cleanNickname, NICKNAME_MAX } from '../lib/nickname'
import { GOAL_EMOJI, GOALS, helpFor, PAIN_EMOJI, PAINS, stepsFor, storePending, type Goal, type Pain } from '../lib/onboarding'
import type { VaultWord } from '../lib/vault'
import { useApp } from '../state'
import { startTrack } from '../lib/track'
import ActionBar from '../components/ActionBar'
import { MIN_LEVEL } from '../lib/level'

const PROCESSING_MS = 1500

const SKILLS = ['reading', 'speaking', 'writing'] as const
const SKILL_EMOJI = ['📖', '🗣️', '✍️']

export default function Onboarding() {
  const { t, i18n } = useTranslation()
  const { session, profile, setProfile, api, nickname, setNickname } = useApp()
  const reduce = useReducedMotion()
  const [self, setSelf] = useState({ reading: 2, speaking: 2, writing: 1 })
  const [skill, setSkill] = useState(0)
  const [answered, setAnswered] = useState<Set<string>>(new Set())
  // "I'm completely new to Hebrew": Level 0 and the free Aleph track instead of the calibration read.
  const [newbie, setNewbie] = useState(false)
  const askLetters = answered.has('reading') && self.reading === 1
  const canSave = api.kind === 'supabase' && session?.kind === 'demo'
  const steps = useMemo(() => stepsFor(canSave, { newbie, askLetters }), [canSave, newbie, askLetters])
  const [at, setAt] = useState(0)
  const step = steps[at]
  const [name, setName] = useState(nickname)
  const [goal, setGoal] = useState<Goal | null>(null)
  const [pains, setPains] = useState<Pain[]>([])
  const [taps, setTaps] = useState<Set<number>>(new Set())
  const [answer, setAnswer] = useState<Feedback | null>(null)
  const [daily, setDaily] = useState<1 | 3 | 5>(3)
  const [voice, setVoice] = useState<VoicePref>('dalit')
  const [saved, setSaved] = useState<VaultWord[]>([])

  const est = startLevel(self)
  // The calibration text is the sample article nearest the estimate, with its audio, timings and glossary.
  const sample = useMemo(() => SEED_ARTICLES.reduce((b, a) => (Math.abs(a.level - est) < Math.abs(b.level - est) ? a : b)), [est])
  const wordCount = useMemo(() => tokenize(sample.title).length + tokenize(sample.body).length, [sample])
  const level = newbie ? MIN_LEVEL : answer ? calibrate(est, answer, taps.size / wordCount) : est
  const ms = milestoneFor(level)
  const lang = i18n.resolvedLanguage ?? 'en'

  const next = () => setAt((i) => Math.min(steps.length - 1, i + 1))
  const back = () => setAt((i) => Math.max(0, i - (steps[i - 1] === 'processing' ? 2 : 1)))

  // Processing moment: a short pause before the sample, then on to it.
  useEffect(() => {
    if (step !== 'processing') return
    const id = setTimeout(next, reduce ? 300 : PROCESSING_MS)
    return () => clearTimeout(id)
  }, [step, reduce])

  // A new sample (the sliders moved) starts the calibration fresh.
  useEffect(() => {
    setTaps(new Set())
    setAnswer(null)
  }, [sample])

  function result(): Profile {
    const base = profile ?? defaultProfile(session!.learnerCode, lang)
    return {
      ...base,
      uiLang: lang,
      level,
      selfReading: self.reading,
      selfSpeaking: self.speaking,
      selfWriting: self.writing,
      voicePref: voice,
      dailyGoal: daily,
      reminderTime: null,
      learningGoal: goal,
      pains,
      onboarded: true,
    }
  }

  /** Save the onboarding result; complete beginners also start the Aleph track (kept on the device, then synced). */
  async function finish() {
    if (newbie) await api.saveTrack(startTrack(new Date()))
    await setProfile(result())
  }

  async function saveWord(w: VaultWord) {
    await api.putVaultWord(w)
    setSaved((s) => [w, ...s.filter((x) => x.lemma !== w.lemma)])
  }

  async function share() {
    const text = t('onboarding.shareText', { level: level.toFixed(1), milestone: t(`milestones.${ms.id}`) })
    await navigator.share?.({ text, url: window.location.origin }).catch(() => {})
  }
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const canNext = step === 'name' ? !!cleanNickname(name) : step === 'why' ? !!goal : step === 'try' ? !!answer : step === 'self' ? answered.size === SKILLS.length : step === 'letters' ? false : true
  // Screens after the name address the learner by it.
  const who = { name: nickname }
  function onNext() {
    if (step === 'name') setNickname(name)
    next()
  }
  const helped = helpFor(pains)

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col px-6 py-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/10">
          <motion.div className="h-full bg-joy" animate={{ width: `${((at + 1) / steps.length) * 100}%` }} />
        </div>
        <span className="text-sm text-ink/60">{t('onboarding.step', { n: at + 1, total: steps.length })}</span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="flex flex-1 flex-col gap-4">
          {step === 'name' && (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault()
                if (canNext) onNext()
              }}
            >
              <div className="text-5xl">👋</div>
              <h1 className="text-3xl font-extrabold">{t('onboarding.nameTitle')}</h1>
              <p className="-mt-2 text-ink/70">{t('onboarding.nameHint')}</p>
              <input
                aria-label={t('onboarding.nameTitle')}
                autoFocus
                autoComplete="nickname"
                maxLength={NICKNAME_MAX}
                placeholder={t('onboarding.namePlaceholder')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-2xl bg-white px-4 py-3 text-xl ring-1 ring-ink/10 outline-none focus:ring-2 focus:ring-sea"
              />
            </form>
          )}

          {step === 'why' && (
            <>
              <h1 className="text-3xl font-extrabold">{t('onboarding.whyTitle', who)}</h1>
              <p className="-mt-2 text-xs font-semibold uppercase tracking-wide text-ink/50">{t('onboarding.pickOne')}</p>
              <div role="radiogroup" className="space-y-2">
                {GOALS.map((g) => (
                  <button key={g} role="radio" aria-checked={goal === g} onClick={() => setGoal(g)} className={`card flex w-full items-center gap-3 py-3 text-left font-semibold transition ${goal === g ? 'selected' : ''}`}>
                    <span className="text-2xl">{GOAL_EMOJI[g]}</span>
                    {t(`onboarding.goal.${g}`)}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 'pains' && (
            <>
              <h1 className="text-3xl font-extrabold">{t('onboarding.painsTitle', who)}</h1>
              <p className="-mt-2 text-ink/70">{t('onboarding.painsHint')}</p>
              <p className="-mt-2 text-xs font-semibold uppercase tracking-wide text-ink/50">{t('onboarding.pickMany')}</p>
              <div className="space-y-2">
                {PAINS.map((p) => {
                  const on = pains.includes(p)
                  return (
                    <button key={p} role="checkbox" aria-checked={on} onClick={() => setPains(on ? pains.filter((x) => x !== p) : [...pains, p])} className={`card flex w-full items-center gap-3 py-3 text-left font-semibold transition ${on ? 'selected' : ''}`}>
                      <span className="text-2xl">{PAIN_EMOJI[p]}</span>
                      <span className="flex-1">{t(`onboarding.pain.${p}`)}</span>
                      <span aria-hidden className={`grid h-6 w-6 place-items-center rounded-md text-sm ${on ? 'bg-sea text-white' : 'ring-1 ring-ink/20'}`}>{on ? '✓' : ''}</span>
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {step === 'help' && (
            <>
              <h1 className="text-3xl font-extrabold">{t('onboarding.helpTitle', who)}</h1>
              <ul className="space-y-3">
                {helped.map((p, i) => (
                  <motion.li key={p} initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 * i }} className="card flex items-start gap-3">
                    <span className="text-2xl">{PAIN_EMOJI[p]}</span>
                    <div>
                      <p className="text-sm text-ink/50">{t(`onboarding.pain.${p}`)}</p>
                      <p className="font-bold">{t(`onboarding.help.${p}`)}</p>
                    </div>
                  </motion.li>
                ))}
              </ul>
            </>
          )}

          {step === 'self' && (
            <>
              <h1 className="text-3xl font-extrabold">{t('onboarding.assessTitle', who)}</h1>
              <p className="-mt-2 text-ink/70">{t('onboarding.assessChoose')}</p>
              <div role="radiogroup" aria-label={t('onboarding.assessTitle', who)} className="flex flex-col gap-2">
                <button
                  role="radio"
                  aria-checked={newbie}
                  onClick={() => {
                    setNewbie(true)
                    setSelf({ reading: 1, speaking: 1, writing: 1 })
                    setAnswered(new Set(SKILLS))
                  }}
                  className={`card flex w-full items-center gap-3 py-3 text-left transition ${newbie ? 'selected' : ''}`}
                >
                  <span className="text-3xl">🌰</span>
                  <span className="flex-1">
                    <span className="block font-bold">{t('onboarding.newToHebrew')}</span>
                    <span className="block text-sm text-ink/60">{t('onboarding.newToHebrewSub')}</span>
                  </span>
                  {newbie && <span aria-hidden className="text-xl text-sky">✓</span>}
                </button>
                <div aria-hidden className="flex items-center gap-3 text-xs font-bold uppercase tracking-wide text-ink/50">
                  <span className="h-px flex-1 bg-ink/15" />
                  {t('onboarding.or')}
                  <span className="h-px flex-1 bg-ink/15" />
                </div>
                <button
                  role="radio"
                  aria-checked={!newbie}
                  onClick={() => {
                    if (!newbie) return
                    setNewbie(false)
                    setAnswered(new Set())
                    setSkill(0)
                  }}
                  className={`card flex w-full items-center gap-3 py-3 text-left transition ${!newbie ? 'selected' : ''}`}
                >
                  <span className="text-3xl">📖</span>
                  <span className="flex-1">
                    <span className="block font-bold">{t('onboarding.knowSome')}</span>
                    <span className="block text-sm text-ink/60">{t('onboarding.knowSomeSub')}</span>
                  </span>
                  {!newbie && <span aria-hidden className="text-xl text-sky">✓</span>}
                </button>
              </div>
              {!newbie && (
                <>
              <p className="text-ink/70">{t('onboarding.assessHowTo')}</p>
              <div role="tablist" className="flex gap-1 rounded-2xl bg-ink/5 p-1">
                {SKILLS.map((k, i) => (
                  <button key={k} role="tab" aria-selected={skill === i} onClick={() => setSkill(i)} className={`flex-1 rounded-xl px-2 py-2 text-sm font-semibold ${skill === i ? 'bg-white shadow' : 'text-ink/60'}`}>
                    {SKILL_EMOJI[i]} {t(`onboarding.${k}`)} {answered.has(k) ? '✓' : ''}
                  </button>
                ))}
              </div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">{t('onboarding.pickOne')}</p>
              <div role="radiogroup" aria-label={t(`onboarding.${SKILLS[skill]}`)} className="flex flex-col gap-2">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((v) => {
                  const k = SKILLS[skill]
                  const on = answered.has(k) && self[k] === v
                  return (
                    <button
                      key={v}
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setSelf({ ...self, [k]: v })
                        setAnswered(new Set([...answered, k]))
                        if (skill < SKILLS.length - 1) setTimeout(() => setSkill(skill + 1), 250)
                      }}
                      className={`rounded-full bg-white px-4 py-2.5 text-left text-sm font-semibold ring-1 ring-ink/10 transition ${on ? 'selected' : ''}`}
                    >
                      {t(`onboarding.scale${k === 'reading' ? '' : k === 'speaking' ? 'Speaking' : 'Writing'}.${v}`)}
                    </button>
                  )
                })}
              </div>
                </>
              )}
            </>
          )}

          {step === 'letters' && (
            <>
              <h1 className="text-3xl font-extrabold">{t('onboarding.lettersTitle')}</h1>
              <p className="-mt-2 text-ink/70">{t('onboarding.alephFree')}</p>
              <p className="-mt-2 text-xs font-semibold uppercase tracking-wide text-ink/50">{t('onboarding.pickOne')}</p>
              <button className="card flex w-full items-center gap-3 py-3 text-left font-semibold" onClick={() => setNewbie(true)}>
                <span className="text-2xl">🌰</span>
                {t('onboarding.lettersNo')}
              </button>
              <button className="card flex w-full items-center gap-3 py-3 text-left font-semibold" onClick={next}>
                <span className="text-2xl">📖</span>
                {t('onboarding.lettersYes')}
              </button>
            </>
          )}

          {step === 'processing' && (
            <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center" role="status">
              <motion.div
                className="he text-6xl font-extrabold text-sunset"
                lang="he"
                animate={reduce ? undefined : { rotate: [0, 10, -10, 0], scale: [1, 1.15, 1] }}
                transition={{ duration: 1.2, repeat: Infinity }}
              >
                א
              </motion.div>
              <p className="text-xl font-bold">{t('onboarding.processing', { ...who, level: est.toFixed(1) })}</p>
            </div>
          )}

          {step === 'try' && (
            <>
              <h1 className="text-3xl font-extrabold">{t('onboarding.tryTitle', who)}</h1>
              <p className="-mt-2 text-ink/70">{t('onboarding.tryHint')}</p>
              <OnboardingDemo article={sample} voice={voice} onVoice={setVoice} tapped={taps} onTapped={setTaps} saved={saved} onSave={(w) => void saveWord(w)} />
              <p className="font-bold">
                {t('onboarding.howWas')} <span className="text-xs font-semibold uppercase tracking-wide text-ink/50">· {t('onboarding.pickOne')}</span>
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['easy', 'right', 'hard'] as const).map((f) => (
                  <button key={f} onClick={() => setAnswer(f)} className={`btn-ghost text-sm ${answer === f ? 'selected' : ''}`}>
                    {t(`feedback.${f}`)}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 'result' && (
            <>
              <motion.div initial={reduce ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-3xl bg-joy p-5 text-white">
                <div className="text-5xl">{newbie ? '🌰' : ms.emoji}</div>
                <p className="mt-2 text-lg font-bold">
                  {newbie ? t('onboarding.alephResult', who) : t('onboarding.startLevelName', { ...who, level: level.toFixed(1), milestone: t(`milestones.${ms.id}`) })}
                </p>
              </motion.div>
              {newbie && <p className="text-ink/70">{t('onboarding.alephFree')}</p>}
              {saved.length > 0 && (
                <div>
                  <h2 className="font-extrabold">{t('onboarding.savedTitle')}</h2>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {saved.map((w) => (
                      <span key={w.lemma} className="rounded-full bg-white px-3 py-1 ring-1 ring-ink/10">
                        <span lang="he" dir="rtl" className="he font-bold">{w.surface}</span> <span className="text-sm text-ink/60">{w.translation}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {!newbie && (
              <>
              <h2 className="text-xl font-extrabold">
                {t('onboarding.goalTitle')} <span className="text-xs font-semibold uppercase tracking-wide text-ink/50">· {t('onboarding.pickOne')}</span>
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {([1, 3, 5] as const).map((g) => (
                  <button key={g} onClick={() => setDaily(g)} className={`btn-ghost text-sm ${daily === g ? 'selected' : ''}`}>
                    {t('onboarding.goalArticles', { count: g })}
                  </button>
                ))}
              </div>
              </>
              )}
              {canShare && (
                <button className="self-start text-sm font-semibold text-sea underline" onClick={() => void share()}>
                  {t('onboarding.share')}
                </button>
              )}
            </>
          )}

          {step === 'save' && (
            <>
              <h1 className="text-3xl font-extrabold">{t('onboarding.saveTitle', who)}</h1>
              <p className="-mt-2 text-ink/70">{t('onboarding.saveHint')}</p>
              <p className="text-sm text-ink/60">{t('auth.subtitle')}</p>
              <AuthForm
                initialMode="signup"
                onBeforeSignIn={() => {
                  storePending(result())
                  // the track lives on the device until the account's first sync adopts it
                  if (newbie) void api.saveTrack(startTrack(new Date()))
                }}
              />
              <button className="py-2 text-ink/60 underline" onClick={() => void finish()}>
                {t('onboarding.keepOnDevice')}
              </button>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      {step === 'save' && (
        <button className="btn-ghost mt-4 self-start" onClick={back}>
          {t('onboarding.back')}
        </button>
      )}
      <div className="mt-6 flex items-center justify-between text-xs text-ink/40">
        <button className="underline" onClick={() => void api.signOut()}>
          {session?.kind === 'demo' ? t('onboarding.startOver') : t('profile.signOut')}
        </button>
        <span className="font-mono">{__BUILD__}</span>
      </div>
      {step !== 'processing' && step !== 'save' && (
        <ActionBar>
        <div className="flex gap-3">
          {at > 0 && (
            <button className="btn-ghost" onClick={back}>
              {t('onboarding.back')}
            </button>
          )}
          {step === 'result' && at === steps.length - 1 ? (
            <button className="btn flex-1 bg-joy text-white shadow-lg" onClick={() => void finish()}>
              {t('onboarding.finish')}
            </button>
          ) : (
            <button className="btn-primary flex-1" disabled={!canNext} onClick={onNext}>
              {step === 'help' ? t('onboarding.findLevel') : step === 'result' ? t('onboarding.saveCta') : t('onboarding.next')}
            </button>
          )}
        </div>
        </ActionBar>
      )}
    </div>
  )
}
