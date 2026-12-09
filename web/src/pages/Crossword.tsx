import { useTranslation } from 'react-i18next'

export default function Crossword() {
  const { t } = useTranslation()
  return (
    <div className="px-5 pt-8">
      <h1 className="text-3xl font-extrabold">🧩 {t('nav.crossword')}</h1>
      <p className="card mt-6 text-center text-ink/60">{t('crossword.soon')}</p>
    </div>
  )
}
