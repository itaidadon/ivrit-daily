import type { SupabaseClient } from '@supabase/supabase-js'

/** Speech to text through the stt edge function (recording is not stored), or null without a backend. */
export function transcriber(sb: SupabaseClient | null): ((audio: Blob) => Promise<string>) | null {
  if (!sb) return null
  return async (blob: Blob) => {
    const { data, error } = await sb.functions.invoke('stt', { body: blob, headers: { 'Content-Type': blob.type.split(';')[0] || 'audio/webm' } })
    if (error) throw error
    return (data as { text: string }).text
  }
}

/** Record from the microphone until stop() is called (or maxSeconds pass). */
export async function startRecording(maxSeconds = 15): Promise<{ stop: () => Promise<Blob> }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const opts = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
  const mimeType = opts.find((m) => MediaRecorder.isTypeSupported?.(m))
  const r = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const chunks: Blob[] = []
  r.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const done = new Promise<Blob>((res) => {
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      res(new Blob(chunks, { type: r.mimeType || mimeType || 'audio/webm' }))
    }
  })
  r.start()
  const timer = setTimeout(() => r.state === 'recording' && r.stop(), maxSeconds * 1000)
  return {
    stop: () => {
      clearTimeout(timer)
      if (r.state === 'recording') r.stop()
      return done
    },
  }
}
