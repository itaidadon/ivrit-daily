import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { VoicePref } from '../lib/backend'

const BASE = import.meta.env.VITE_SUPABASE_URL as string | undefined
/** Same Hebrew phrase in both voices, made once by the pipeline (run --voice-samples). */
export const sampleUrl = (v: VoicePref) =>
  BASE ? `${BASE}/storage/v1/object/public/audio/voice-samples/${v}.mp3?v=2` : `/seed-audio/eleven-${v === 'dalit' ? 'MEuFCMd6dNJqQaLoEa8r' : 'l7Q9rbdCC6j3J5dNlOOg'}__level2__hint.mp3`

/** Tapping a voice selects it and plays the sample, so the learner can compare the two. */
export default function VoicePicker({ value, onChange }: { value: VoicePref; onChange: (v: VoicePref) => void }) {
  const { t } = useTranslation()
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<VoicePref | null>(null)
  useEffect(() => () => audio.current?.pause(), [])

  function pick(v: VoicePref) {
    onChange(v)
    audio.current?.pause()
    const el = new Audio(sampleUrl(v))
    audio.current = el
    setPlaying(v)
    el.onended = el.onerror = () => setPlaying((p) => (p === v ? null : p))
    void el.play().catch(() => setPlaying(null))
  }

  return (
    <div role="radiogroup" className="grid grid-cols-2 gap-2">
      {(['dalit', 'itamar'] as const).map((v) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => pick(v)} className={`btn-ghost flex items-center justify-center gap-2 ${value === v ? 'ring-2 ring-sea' : ''}`}>
          <span>{v === 'dalit' ? '👩' : '👨'}</span>
          <span>{t(v === 'dalit' ? 'onboarding.voiceDalit' : 'onboarding.voiceItamar')}</span>
          <span aria-hidden className={`text-sm ${playing === v ? 'animate-pulse text-sea' : 'text-ink/40'}`}>
            {playing === v ? '🔊' : '▶'}
          </span>
        </button>
      ))}
    </div>
  )
}
