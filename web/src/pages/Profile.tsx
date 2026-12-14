import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Profile as ProfileT } from '../lib/backend'
import VoicePicker from '../components/VoicePicker'
import { MILESTONES, milestoneFor, milestoneProgress } from '../lib/level'
import { streak } from '../lib/stats'
import { isoDate } from '../lib/vault'
import { useApp, useSyncTick } from '../state'
import { useCached } from '../lib/useCached'
import { inTrack, isLessonRead, trackProgress } from '../lib/track'
import { useTrack } from '../lib/useTrack'

export default function Profile() {
  const { t, i18n } = useTranslation()
  const { profile, api, refresh, setProfile, nickname, setNickname } = useApp()
  const synced = useSyncTick()
  const stats = useCached('profile:stats', async () => {
    const [dates, vault] = await Promise.all([api.readDates(), api.listVault()])
    const reads = (await Promise.all(dates.map((d) => api.readsOn(d)))).reduce((n, r) => n + r.filter((id) => !isLessonRead(id)).length, 0)
    return { streak: streak(dates, isoDate(new Date())), reads, words: vault.length, known: vault.filter((w) => w.status === 'known').length }
  }, [api, synced])
  const [confirm, setConfirm] = useState(0)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const p = profile!
  const ms = milestoneFor(p.level)
  const next = MILESTONES[ms.n] // undefined at the top milestone
  const pct = Math.round(milestoneProgress(p.level) * 100)
  const [track] = useTrack()
  const aleph = inTrack(track)
  const alephPct = aleph ? Math.round(trackProgress(track) * 100) : 0


  function set<K extends keyof ProfileT>(k: K, v: ProfileT[K]) {
    void setProfile({ ...p, [k]: v })
    if (k === 'uiLang') void i18n.changeLanguage(v as string)
  }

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
      {aleph ? (
        <section className="overflow-hidden rounded-3xl bg-joy p-6 text-white shadow-lg">
          <div className="text-6xl">🌰</div>
          <h1 className="mt-2 text-2xl font-extrabold">{t('milestones.garin')}</h1>
          <p className="text-white/90">
            {t('aleph.levelZero')} · {t('aleph.name')}
          </p>
          <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/30">
            <div className="h-full rounded-full bg-lemon" style={{ width: `${alephPct}%` }} />
          </div>
          <p className="mt-2 text-sm text-white/90">{t('aleph.toNevet', { pct: alephPct })}</p>
        </section>
      ) : (
      <section className="overflow-hidden rounded-3xl bg-joy p-6 text-white shadow-lg">
        <div className="text-6xl">{ms.emoji}</div>
        <h1 className="mt-2 text-2xl font-extrabold">{t(`milestones.${ms.id}`)}</h1>
        <p className="text-white/90">{t('profile.level', { level: p.level.toFixed(2) })}</p>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/30">
          <div className="h-full rounded-full bg-lemon" style={{ width: `${pct}%` }} />
        </div>
        {next && <p className="mt-2 text-sm text-white/90">{t('profile.toNext', { pct, next: t(`milestones.${next.id}`) })}</p>}
      </section>
      )}

      <section className="grid grid-cols-2 gap-3">
        <Stat emoji="🔥" value={stats?.streak} label={t('profile.streak', { count: stats?.streak ?? 0 })} />
        <Stat emoji="📖" value={stats?.reads} label={t('profile.reads', { count: stats?.reads ?? 0 })} />
        <Stat emoji="💎" value={stats?.words} label={t('profile.words', { count: stats?.words ?? 0 })} />
        <Stat emoji="✅" value={stats?.known} label={t('profile.known', { count: stats?.known ?? 0 })} />
      </section>

      <section className="card space-y-4">
        <h2 className="text-lg font-extrabold">{t('profile.settings')}</h2>
        <Setting label={t('profile.nickname')}>
          <input
            aria-label={t('profile.nickname')}
            maxLength={30}
            defaultValue={nickname}
            onBlur={(e) => e.target.value.trim() && setNickname(e.target.value)}
            className="w-full rounded-2xl bg-white px-4 py-2 ring-1 ring-ink/10 outline-none focus:ring-2 focus:ring-sea"
          />
        </Setting>
        <Setting label={t('profile.uiLang')}>
          <Choice value={p.uiLang} options={[['en', 'English'], ['fr', 'Français'], ['es', 'Español']]} onChange={(v) => set('uiLang', v)} />
        </Setting>
        <Setting label={t('reader.nikud')}>
          <Choice value={p.nikudPref} options={[['auto', t('profile.auto')], ['on', t('profile.on')], ['off', t('profile.off')]]} onChange={(v) => set('nikudPref', v)} />
        </Setting>
        <Setting label={t('profile.script')}>
          <Choice value={p.scriptPref} options={[['print', t('profile.print')], ['cursive', t('profile.cursive')]]} onChange={(v) => set('scriptPref', v)} />
        </Setting>
        <Setting label={t('profile.voice')}>
          <VoicePicker value={p.voicePref} onChange={(v) => set('voicePref', v)} />
        </Setting>
        <Setting label={t('reader.speed')}>
          <Choice value={String(p.speed)} options={[['0.75', '0.75×'], ['1', '1×'], ['1.25', '1.25×']]} onChange={(v) => set('speed', Number(v))} />
        </Setting>
        <Setting label={t('profile.goal')}>
          <Choice value={String(p.dailyGoal)} options={[['1', '1'], ['3', '3'], ['5', '5']]} onChange={(v) => set('dailyGoal', Number(v) as 1 | 3 | 5)} />
        </Setting>
      </section>

      <section className="card space-y-1 text-sm">
        <p className="text-ink/60">{t('profile.learnerCode')}</p>
        <p className="font-mono text-xs break-all">{p.learnerCode}</p>
        <p className="pt-2 text-ink/60">{t('profile.version')}</p>
        <p className="font-mono text-xs">{__BUILD__}</p>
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

function Stat({ emoji, value, label }: { emoji: string; value: number | undefined; label: string }) {
  return (
    <div className="card text-center">
      <div className="text-2xl">{emoji}</div>
      <div className={`text-2xl font-extrabold ${value === undefined ? 'invisible' : ''}`}>{value ?? 0}</div>
      <div className="text-xs text-ink/60">{label}</div>
    </div>
  )
}

function Setting({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-sm font-semibold text-ink/60">{label}</p>
      {children}
    </div>
  )
}

function Choice<V extends string>({ value, options, onChange }: { value: string; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <div role="radiogroup" className="flex gap-1 rounded-2xl bg-ink/5 p-1">
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={`flex-1 rounded-xl px-2 py-2 text-sm font-semibold ${value === v ? 'bg-white shadow' : 'text-ink/60'}`}>
          {l}
        </button>
      ))}
    </div>
  )
}
