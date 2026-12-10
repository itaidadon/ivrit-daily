// On-demand audio: voices a shared article version the first time a learner opens it with a
// voice the nightly run didn't produce, then caches it for everyone (Storage + article_versions.audio).
import { createClient } from 'npm:@supabase/supabase-js@2'

const VOICES: Record<string, string> = { dalit: 'MEuFCMd6dNJqQaLoEa8r', itamar: 'l7Q9rbdCC6j3J5dNlOOg' }
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const toks = (s: string) => s.split(/\s+/).filter(Boolean)

// Mirrors pipeline text.needs_hint: word-initial כּ/פּ with sheva, plus words voices misread.
const ALWAYS_HINT = new Set(['כנסת'])
const strip = (s: string) => s.replace(/[\u0591-\u05c7]/g, '')
export function needsHint(plain: string, nikud: string) {
  const p = strip(plain)
  if (ALWAYS_HINT.has(p) || ALWAYS_HINT.has(p.replace(/^[ובהלמש]{0,2}/, ''))) return true
  const m = nikud.match(/^(?:[ובהלמש][\u0591-\u05c7]*){0,2}?([כפ])([\u0591-\u05c7]*)/)
  return !!m && m[2].includes('\u05bc') && m[2].includes('\u05b0')
}

export function ttsInput(titlePlain: string, bodyPlain: string, titleNikud: string, bodyNikud: string, ambiguous: number[]) {
  const plain = [...toks(titlePlain), ...toks(bodyPlain)]
  const nik = [...toks(titleNikud), ...toks(bodyNikud)]
  const amb = new Set(ambiguous)
  const out = plain.map((p, i) => ((amb.has(i) || needsHint(p, nik[i] ?? '')) && nik[i] ? nik[i] : p))
  const nTitle = toks(titlePlain).length
  out[nTitle - 1] += '.'
  return out.join(' ')
}

export function wordTimings(text: string, starts: number[], ends: number[]) {
  const out: [number, number][] = []
  for (const m of text.matchAll(/\S+/g)) {
    const a = m.index!, b = a + m[0].length
    out.push(b <= starts.length ? [Math.round(starts[a] * 1000) / 1000, Math.round(ends[b - 1] * 1000) / 1000] : out[out.length - 1] ?? [0, 0])
  }
  return out
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const { version_id, voice } = await req.json().catch(() => ({}))
  if (!Number.isInteger(version_id) || !VOICES[voice]) return json({ error: 'bad request' }, 400)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: v, error } = await admin
    .from('article_versions')
    .select('id, owner_user_id, title, title_nikud, body_plain, body_nikud, audio, meta, created_at')
    .eq('id', version_id)
    .maybeSingle()
  if (error || !v) return json({ error: 'not found' }, 404)
  if (v.owner_user_id) return json({ error: 'personal versions are voiced by their own job' }, 403)
  if (v.audio?.[voice]) return json(v.audio[voice])

  const text = ttsInput(v.title, v.body_plain, v.title_nikud ?? v.title, v.body_nikud, v.meta?.ambiguous ?? [])
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICES[voice]}/with-timestamps?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': Deno.env.get('ELEVENLABS_API_KEY')!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_v3', language_code: 'he' }),
  })
  if (!r.ok) {
    const detail = (await r.text().catch(() => '')).slice(0, 300)
    console.error(`elevenlabs ${r.status} for version ${v.id} ${voice}: ${detail}`)
    return json({ error: `voice provider ${r.status}`, detail }, 502)
  }
  const j = await r.json()
  const al = j.alignment ?? {}
  const timings = wordTimings(text, al.character_start_times_seconds ?? [], al.character_end_times_seconds ?? [])
  const bytes = Uint8Array.from(atob(j.audio_base64), (c) => c.charCodeAt(0))
  const path = `${String(v.created_at).slice(0, 10)}/${v.id}-${voice}.mp3`
  const up = await admin.storage.from('audio').upload(path, bytes, { contentType: 'audio/mpeg', upsert: true })
  if (up.error) return json({ error: up.error.message }, 500)
  const url = admin.storage.from('audio').getPublicUrl(path).data.publicUrl
  const entry = { url, timings }
  // Re-read to merge with any voice written meanwhile.
  const { data: cur } = await admin.from('article_versions').select('audio').eq('id', v.id).single()
  await admin.from('article_versions').update({ audio: { ...(cur?.audio ?? {}), [voice]: entry } }).eq('id', v.id)
  return json(entry)
})
