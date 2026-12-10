// Speech to text for "Say it back" and the tutor. The recording is forwarded to ElevenLabs Scribe and
// then dropped: nothing is stored (Itai's privacy decision, 2026-12-10). Only the text goes back.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const MAX_BYTES = 2_000_000 // ~1 minute of compressed speech

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST audio' }, 405)
  const type = req.headers.get('content-type') ?? 'audio/webm'
  const audio = new Uint8Array(await req.arrayBuffer())
  if (!audio.length) return json({ error: 'empty recording' }, 400)
  if (audio.length > MAX_BYTES) return json({ error: 'recording too long' }, 413)
  const ext = type.includes('mp4') ? 'mp4' : type.includes('mpeg') ? 'mp3' : type.includes('ogg') ? 'ogg' : type.includes('wav') ? 'wav' : 'webm'
  const form = new FormData()
  form.append('model_id', 'scribe_v2')
  form.append('language_code', 'he')
  form.append('tag_audio_events', 'false')
  form.append('file', new Blob([audio], { type }), `speech.${ext}`)
  const r = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
    method: 'POST',
    headers: { 'xi-api-key': Deno.env.get('ELEVENLABS_API_KEY')! },
    body: form,
  })
  if (!r.ok) {
    const detail = (await r.text().catch(() => '')).slice(0, 300)
    console.error(`scribe ${r.status}: ${detail}`)
    return json({ error: `speech service ${r.status}`, detail }, 502)
  }
  const j = await r.json()
  return json({ text: j.text ?? '' })
})
