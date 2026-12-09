import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MILESTONES, milestoneFor, milestoneProgress } from '../lib/level'
import { useApp } from '../state'

export default function Profile() {
  const { t } = useTranslation()
  const { profile, api, refresh } = useApp()
  const [confirm, setConfirm] = useState(0)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const p = profile!
  const ms = milestoneFor(p.level)
  const next = MILESTONES[ms.n] // undefined at the top milestone
  const pct = Math.round(milestoneProgress(p.level) * 100)

  async function exportData() {
    const data = await api.exportData()
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'ivrit-daily-my-data.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function deleteAll() {
    setBusy(true)
    try {
      await api.deleteAllData()
    } finally {
      setBusy(false)
      await refresh()
    }
  }

  return (
    <div className="space-y-5 px-5 pt-8">
      <section className="overflow-hidden rounded-3xl bg-joy p-6 text-white shadow-lg">
        <div className="text-6xl">{ms.emoji}</div>
        <h1 className="mt-2 text-2xl font-extrabold">{t(`milestones.${ms.id}`)}</h1>
        <p className="text-white/90">{t('profile.level', { level: p.level.toFixed(2) })}</p>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/30">
          <div className="h-full rounded-full bg-lemon" style={{ width: `${pct}%` }} />
        </div>
        {next && <p className="mt-2 text-sm text-white/90">{t('profile.toNext', { pct, next: t(`milestones.${next.id}`) })}</p>}
      </section>

      <section className="card space-y-1 text-sm">
        <p className="text-ink/60">{t('profile.learnerCode')}</p>
        <p className="font-mono text-xs break-all">{p.learnerCode}</p>
      </section>

      <section className="card space-y-3">
        <button className="btn-ghost w-full" onClick={() => void exportData()}>
          {t('profile.export')}
        </button>
        <button className="btn-ghost w-full" onClick={() => void api.signOut()}>
          {t('profile.signOut')}
        </button>
        {confirm === 0 && (
          <button className="btn w-full bg-pomegranate/10 text-pomegranate" onClick={() => setConfirm(1)}>
            {t('profile.deleteAll')}
          </button>
        )}
        {confirm === 1 && (
          <div role="alertdialog" className="space-y-3 rounded-2xl bg-pomegranate/10 p-4">
            <p className="text-sm">{t('profile.deleteConfirm1')}</p>
            <label className="block text-sm font-semibold">
              {t('profile.deleteConfirm2')}
              <input value={typed} onChange={(e) => setTyped(e.target.value)} className="mt-1 w-full rounded-xl bg-white px-3 py-2 ring-1 ring-ink/10" />
            </label>
            <div className="flex gap-2">
              <button className="btn-ghost flex-1" onClick={() => (setConfirm(0), setTyped(''))}>
                {t('profile.cancel')}
              </button>
              <button className="btn flex-1 bg-pomegranate text-white" disabled={typed !== 'DELETE' || busy} onClick={() => void deleteAll()}>
                {t('profile.deleteButton')}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
