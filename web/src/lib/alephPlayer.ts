import { useCallback, useEffect, useRef, useState } from 'react'
import type { AlephManifest, Clip } from '../content/alephAudio'

// Lesson audio comes from the manifest the pipeline publishes next to the clips.
const BASE = import.meta.env.VITE_SUPABASE_URL as string | undefined
let manifest: Promise<AlephManifest> | null = null

function loadManifest(): Promise<AlephManifest> {
  if (!BASE) return Promise.resolve({})
  manifest ??= fetch(`${BASE}/storage/v1/object/public/audio/aleph/manifest.json`)
    .then((r) => (r.ok ? (r.json() as Promise<AlephManifest>) : {}))
    .catch(() => {
      manifest = null // try again next time
      return {}
    })
  return manifest
}

/** The clip for a text in the learner's voice (falls back to the other voice); undefined when none exists. */
export function pickClip(m: AlephManifest, text: string, voice: string): Clip | undefined {
  const byVoice = m[text]
  return byVoice?.[voice] ?? Object.values(byVoice ?? {})[0]
}

/** Index of the word being spoken at time t (seconds), or -1 outside every word. */
export function wordAt(timings: [number, number][], t: number): number {
  for (let i = timings.length - 1; i >= 0; i--) if (t >= timings[i][0]) return t <= timings[i][1] + 0.15 ? i : -1
  return -1
}

/** Plays lesson clips one at a time and reports which text and word are sounding (for karaoke highlighting). */
export function useAlephPlayer(voice: string) {
  const [m, setM] = useState<AlephManifest>({})
  const [playing, setPlaying] = useState<{ text: string; word: number } | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    void loadManifest().then(setM)
    return () => audio.current?.pause()
  }, [])

  const has = useCallback((text: string) => !!pickClip(m, text, voice), [m, voice])
  /** Play a text in the learner's voice, or in another one (a scene's other speaker); onEnd runs when it finishes. */
  const play = useCallback(
    (text: string, opts: { voice?: string; onEnd?: () => void } = {}) => {
      const clip = pickClip(m, text, opts.voice ?? voice)
      if (!clip) return opts.onEnd?.()
      audio.current?.pause()
      const a = new Audio(clip.url)
      audio.current = a
      a.ontimeupdate = () => setPlaying({ text, word: wordAt(clip.timings, a.currentTime) })
      a.onended = () => {
        setPlaying(null)
        opts.onEnd?.()
      }
      a.onerror = () => setPlaying(null)
      setPlaying({ text, word: 0 })
      void a.play().catch(() => setPlaying(null))
    },
    [m, voice],
  )
  const stop = useCallback(() => {
    audio.current?.pause()
    setPlaying(null)
  }, [])
  return { ready: Object.keys(m).length > 0, has, play, stop, playing }
}
