import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { Gloss } from '../lib/articles'
import { glossFor } from '../lib/articles'

interface Props {
  word: string
  gloss: Gloss | null
  saved: boolean
  onSave: () => void
  onPlay: () => void
  onClose: () => void
}

export default function WordSheet({ word, gloss, saved, onSave, onPlay, onClose }: Props) {
  const { t, i18n } = useTranslation()
  return (
    <>
      <div className="fixed inset-0 z-30 bg-ink/20" onClick={onClose} />
      <motion.div
        role="dialog"
        aria-label={t('reader.wordSheet')}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 26, stiffness: 300 }}
        className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-xl rounded-t-3xl bg-white p-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] shadow-2xl"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-ink/15" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-2xl font-bold">{glossFor(gloss, i18n.resolvedLanguage ?? 'en') || '…'}</p>
            {gloss && (
              <p className="mt-1 text-ink/60">
                {gloss[1]} · <span className="italic">{t(`pos.${gloss[2]}`, { defaultValue: gloss[2] })}</span>
              </p>
            )}
          </div>
          <div className="text-right">
            <p lang="he" dir="rtl" className="he he-print text-4xl font-bold">{word}</p>
            {gloss && gloss[0] !== word && (
              <p lang="he" dir="rtl" className="he he-print text-ink/60">{gloss[0]}</p>
            )}
          </div>
        </div>
        <div className="mt-5 flex gap-3">
          <button className="btn-ghost" onClick={onPlay} aria-label={t('reader.playWord')}>
            🔊
          </button>
          <button className={`btn flex-1 ${saved ? 'bg-sea/15 text-sea' : 'bg-joy text-white shadow-lg'}`} disabled={saved || !gloss} onClick={onSave}>
            {saved ? '✓ ' + t('reader.inVault') : '💎 ' + t('reader.addToVault')}
          </button>
        </div>
      </motion.div>
    </>
  )
}
