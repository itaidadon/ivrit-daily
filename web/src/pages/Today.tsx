import { useTranslation } from 'react-i18next'
import { milestoneFor } from '../lib/level'
import { useApp } from '../state'

export default function Today() {
  const { t } = useTranslation()
  const { profile } = useApp()
  const ms = milestoneFor(profile!.level)
  return (
    <div className="px-5 pt-8">
      <header className="flex items-center justify-between">
        <div>
          <p lang="he" dir="rtl" className="he he-print text-3xl font-bold">בֹּקֶר טוֹב!</p>
          <p className="text-sm text-ink/60">boker tov · {t('today.greeting')}</p>
        </div>
        <span className="rounded-full bg-lemon/40 px-3 py-1 text-sm font-semibold">
          {ms.emoji} {t(`milestones.${ms.id}`)}
        </span>
      </header>
      <div className="card mt-6 text-center text-ink/70">
        <p>{t('today.progress', { read: 0, total: profile!.dailyGoal })}</p>
        <p className="mt-2 text-sm">{t('today.comingSoon')}</p>
      </div>
    </div>
  )
}
