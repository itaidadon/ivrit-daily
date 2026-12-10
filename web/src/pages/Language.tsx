import { useTranslation } from 'react-i18next'
import { UI_LANGS } from '../i18n'
import { useApp } from '../state'

export default function Language() {
  const { t, i18n } = useTranslation()
  const { api } = useApp()
  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <h1 className="text-3xl font-extrabold">{t('lang.title')}</h1>
      <div className="space-y-3">
        {UI_LANGS.map((l) => (
          <button
            key={l.code}
            onClick={() => {
              void i18n.changeLanguage(l.code)
              // Try first: onboarding runs on this device, and "Save your progress" at the end creates the account.
              void api.startDemo()
            }}
            className={`card flex w-full items-center gap-4 text-left text-xl font-semibold transition hover:-translate-y-0.5 ${
              i18n.resolvedLanguage === l.code ? 'ring-2 ring-sunset' : ''
            }`}
          >
            <span className="text-3xl">{l.flag}</span>
            {l.label}
          </button>
        ))}
      </div>
    </div>
  )
}
