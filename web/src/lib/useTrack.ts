import { useCallback } from 'react'
import { useApp, useSyncTick } from '../state'
import type { TrackState } from './track'
import { primeCached, useCached } from './useCached'

const KEY = 'track:aleph'

/** The learner's Aleph progress: undefined while loading, null when they never started the track. */
export function useTrack(): [TrackState | null | undefined, (s: TrackState) => Promise<void>] {
  const { api } = useApp()
  const synced = useSyncTick()
  const track = useCached(KEY, () => api.getTrack(), [api, synced])
  const save = useCallback(
    async (s: TrackState) => {
      primeCached(KEY, s)
      await api.saveTrack(s)
    },
    [api],
  )
  return [track, save]
}
