import { AnimatePresence, motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import HebrewText from '../components/HebrewText'
import VoicePicker from '../components/VoicePicker'
import { sampleForLevel } from '../content/calibration'
import { defaultProfile, type VoicePref } from '../lib/backend'
import { tokenize } from '../lib/hebrew'
import { calibrate, milestoneFor, startLevel, type Feedback } from '../lib/level'
import { useApp } from '../state'

const TOTAL = 3

export default function Onboarding() {
  const { t, i18n } = useTranslation()
  const { session, profile, setProfile, api } = useApp()
  const [step, setStep] = useState(1)
  const [self, setSelf] = useState({ reading: 2, speaking: 2, writing: 1 })
  const [taps, setTaps] = useState<Set<number>>(new Set())
  const [answer, setAnswer] = useState<Feedback | null>(null)
  const [goal, setGoal] = useState<1 | 3 | 5>(3)
  const [reminder, setReminder] = useState<string>('08:00')
  const [voice, setVoice] = useState<VoicePref>('dalit')

  const est = startLevel(self)
  const sample = useMemo(() => sampleForLevel(est), [est])
  const wordCount = useMemo(() => tokenize(sample.text).length, [sample])
  const level = answer ? calibrate(est, answer, taps.size / wordCount) : est
  const ms = milestoneFor(level)

  async function finish() {
    const base = profile ?? defaultProfile(session!.learnerCode, i18n.resolvedLanguage ?? 'en')
    await setProfile({
      ...base,
      uiLang: i18n.resolvedLanguage ?? 'en',
      level,
      selfReading: self.reading,
      selfSpeaking: self.speaking,
      selfWriting: self.writing,
      voicePref: voice,
      dailyGoal: goal,
      reminderTime: reminder || null,
      onboarded: true,
    })
  }

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col px-6 py-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/10">
          <motion.div className="h-full bg-joy" animate={{ width: `${(step / TOTAL) * 100}%` }} />
        </div>
        <span className="text-sm text-ink/60">{t('onboarding.step', { n: step, total: TOTAL })}</span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="flex flex-1 flex-col gap-5">
          {step === 1 && (
            <>
              <h1 className="text-3xl font-extrabold">{t('onboarding.assessTitle')}</h1>
              <p className="text-ink/70">{t('onboarding.assessHint')}</p>
              {(['reading', 'speaking', 'writing'] as const).map((k, i) => (
                <label key={k} className="card block">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{t(`onboarding.${k}`)}</span>
                    <span className="text-2xl">{['📖', '🗣️', '✍️'][i]}</span>
                  </div>
                  <input
                    aria-label={t(`onboarding.${k}`)}
                    type="range"
                    min={1}
                    max={8}
                    value={self[k]}
                    onChange={(e) => setSelf({ ...self, [k]: Number(e.target.value) })}
                    className="mt-3 w-full accent-sunset"
                  />
                  <p className="mt-1 text-sm text-ink/70">{t(`onboarding.scale${k === 'reading' ? '' : k === 'speaking' ? 'Speaking' : 'Writing'}.${self[k]}`)}</p>
                </label>
              ))}
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="text-3xl font-extrabold">{t('onboarding.calTitle')}</h1>
              <p className="text-ink/70">{t('onboarding.calHint')}</p>
              <div className="card">
                <h2 lang="he" dir="rtl" className="he he-print mb-2 text-2xl font-bold">{sample.title}</h2>
                <HebrewText
                  text={sample.text}
                  nikud
                  script="print"
                  className="text-2xl"
                  marked={taps}
                  onTap={(idx) => {
                    const n = new Set(taps)
                    if (n.has(idx)) n.delete(idx)
                    else n.add(idx)
                    setTaps(n)
                  }}
                />
                <p className="mt-2 text-sm text-ink/60">{t('onboarding.tapped', { count: taps.size })}</p>
              </div>
              <p className="font-bold">{t('onboarding.howWas')}</p>
              <div className="grid grid-cols-3 gap-2">
                {(['easy', 'right', 'hard'] as const).map((f) => (
                  <button key={f} onClick={() => setAnswer(f)} className={`btn-ghost text-sm ${answer === f ? 'ring-2 ring-sunset' : ''}`}>
                    {t(`feedback.${f}`)}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="rounded-3xl bg-joy p-5 text-white">
                <div className="text-5xl">{ms.emoji}</div>
                <p className="mt-2 text-lg font-bold">
                  {t('onboarding.startLevel', { level: level.toFixed(1), milestone: t(`milestones.${ms.id}`) })}
                </p>
              </div>
              <h2 className="text-xl font-extrabold">{t('onboarding.voiceTitle')}</h2>
              <p className="-mt-3 text-sm text-ink/60">{t('onboarding.voiceHint')}</p>
              <VoicePicker value={voice} onChange={setVoice} />
              <h2 className="text-xl font-extrabold">{t('onboarding.goalTitle')}</h2>
              <div className="grid grid-cols-3 gap-2">
                {([1, 3, 5] as const).map((g) => (
                  <button key={g} onClick={() => setGoal(g)} className={`btn-ghost text-sm ${goal === g ? 'ring-2 ring-sunset' : ''}`}>
                    {t('onboarding.goalArticles', { count: g })}
                  </button>
                ))}
              </div>
              <label className="flex items-center justify-between">
                <span>{t('onboarding.reminder')}</span>
                <input type="time" value={reminder} onChange={(e) => setReminder(e.target.value)} className="rounded-xl bg-white px-3 py-2 ring-1 ring-ink/10" />
              </label>
              <button className="self-start text-sm text-ink/60 underline" onClick={() => setReminder('')}>
                {t('onboarding.noReminder')}
              </button>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="mt-6 flex gap-3">
        {step > 1 && (
          <button className="btn-ghost" onClick={() => setStep(step - 1)}>
            {t('onboarding.back')}
          </button>
        )}
        {step < TOTAL ? (
          <button className="btn-primary flex-1" disabled={step === 2 && !answer} onClick={() => setStep(step + 1)}>
            {t('onboarding.next')}
          </button>
        ) : (
          <button className="btn flex-1 bg-joy text-white shadow-lg" onClick={() => void finish()}>
            {t('onboarding.finish')}
          </button>
        )}
      </div>
      <div className="mt-6 flex items-center justify-between text-xs text-ink/40">
        <button className="underline" onClick={() => void api.signOut()}>
          {session?.kind === 'demo' ? t('onboarding.startOver') : t('profile.signOut')}
        </button>
        <span className="font-mono">{__BUILD__}</span>
      </div>
    </div>
  )
}
