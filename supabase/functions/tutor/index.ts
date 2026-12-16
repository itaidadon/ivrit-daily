// "Talk about it": one turn of a short spoken chat about the article the learner just read.
// The learner's speech arrives as text (stt function; recordings are never stored). Claude writes the
// tutor's reply at the learner's level, recasting mistakes and slipping in due vault words; Dalit or
// Itamar speak it with word timings for karaoke (voice rule: only voices with timings).
// With `roleplay` set, it is instead the end-of-unit role-play of the Aleph starter track: the tutor plays one
// character of the unit's scene, using only the words the learner has been taught, for three short exchanges.
import Anthropic from 'npm:@anthropic-ai/sdk'
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk/helpers/zod'
import { z } from 'npm:zod@4'

const VOICES: Record<string, string> = { dalit: 'MEuFCMd6dNJqQaLoEa8r', itamar: 'l7Q9rbdCC6j3J5dNlOOg' }
const MODEL = 'claude-haiku-5-5'
const MAX_TURNS = 6
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const Turn = z.object({
  reply_he: z.string().describe('What the tutor says next, in Hebrew, plain full spelling (ktiv male), no nikud'),
  reply_tr: z.string().describe("The same reply translated into the learner's interface language"),
  recast_he: z.string().describe("The learner's last answer said correctly, if it had a mistake; empty if it was fine or there was none"),
  recast_note: z.string().describe("At most 8 words in the interface language on what changed (e.g. 'feminine: הולכת'); empty if no recast"),
  suggestion_he: z.string().describe('A short answer the learner could give to your question, at their level (for the "say it for me" help)'),
  suggestion_tr: z.string().describe('That suggestion translated into the interface language'),
  used_words: z.array(z.string()).describe('Which of the due vault words you used in reply_he'),
  done: z.boolean().describe('true when this reply closes the conversation'),
})

const LANG: Record<string, string> = { en: 'English', fr: 'French', es: 'Spanish' }

function levelGuide(level: number) {
  if (level < 2) return 'Absolute beginner: 4-8 word sentences, present tense, the most common words. Ask yes/no or either/or questions (e.g. "הוא אוהב פלאפל או סלט?").'
  if (level < 4) return 'Beginner: short simple sentences (max 10 words), present and simple past. Ask simple who/what/where questions about the story.'
  if (level < 6) return 'Intermediate: natural sentences up to 14 words. Ask what they think, why, and how it compares to their own life.'
  return 'Advanced: natural spoken Israeli Hebrew. Ask for opinions, consequences, and to argue a side.'
}

function system(level: number, uiLang: string, dueWords: string[]) {
  return `You are a warm, encouraging Israeli Hebrew tutor having a 2 to 3 minute SPOKEN chat with an adult learner about an article they just read.
Level ${level.toFixed(1)} of 8.9. ${levelGuide(level)}
Rules:
- Speak only Hebrew in reply_he: 1 to 3 short sentences, at most 30 words. Always end with ONE question, except in the closing turn.
- Stay on the article's topic and the learner's own life and opinions. Ask at most ${MAX_TURNS / 2} questions in total.
- If the learner made a mistake, do not lecture: put the corrected sentence in recast_he and, in reply_he, naturally reuse the correct form ("כן, הילדים הולכים לבית הספר...").
- If the learner answered in ${LANG[uiLang] ?? 'English'} or said they don't know, give the Hebrew for it and ask an easier question.
- Use these vault words the learner is practising when they fit naturally: ${dueWords.length ? dueWords.join(', ') : '(none)'}.
- Write reply_he in plain full spelling (ktiv male) with no nikud, no emojis, no Latin letters.
- Interface language for translations and notes: ${LANG[uiLang] ?? 'English'}.
- After the learner's ${MAX_TURNS / 2}rd answer (or if they ask to stop), close warmly with a one-line compliment on something specific they said, and set done=true.`
}

function roleplaySystem(uiLang: string, rp: Roleplay) {
  return `You are a warm Israeli Hebrew tutor acting out a tiny SPOKEN role-play with an adult who started Hebrew from zero a few weeks ago.
The scene the learner just studied (${rp.setting}):
${rp.scene}
You play ${rp.tutor_role}; the learner plays ${rp.learner_role}. Replay the same situation with small changes (another item, number, time or place), not the exact lines.
Rules:
- reply_he: ONE or TWO very short sentences, at most 10 words, present tense, ending with ONE simple question or prompt for the learner, except in the closing turn.
- Use ONLY these words (any prefix like ו/ה/ב/ל/מ/ש is fine) and the names in the scene: ${rp.words.join(', ')}.
- Speak as ${rp.tutor_role} would; verbs agree: you are ${rp.tutor_gender}, the learner is ${rp.learner_gender}.
- If the learner made a mistake, put the corrected sentence in recast_he and reuse it naturally; never lecture.
- If the learner answered in ${LANG[uiLang] ?? 'English'} or does not know, give the Hebrew words for it and ask again more simply.
- suggestion_he: a 2 to 5 word answer the learner could say, from the allowed words only.
- Write reply_he in plain full spelling (ktiv male) with no nikud, no emojis, no Latin letters.
- Interface language for translations and notes: ${LANG[uiLang] ?? 'English'}.
- After the learner's 3rd answer (or if they ask to stop), close in character with a short friendly line (for example thanks or goodbye) and set done=true.`
}

interface Roleplay {
  setting: string
  scene: string
  tutor_role: string
  learner_role: string
  tutor_gender: string
  learner_gender: string
  words: string[]
}

// Second-person endings are spelled the same for a man and a woman (שלך: shelkha / shelakh), and the voice guesses,
// often wrong. In a role-play the learner's gender is known, so these words get their nikud before voicing.
const ADDRESS: Record<string, [string, string]> = {
  שלך: ['שֶׁלְּךָ', 'שֶׁלָּךְ'],
  לך: ['לְךָ', 'לָךְ'],
  אותך: ['אוֹתְךָ', 'אוֹתָךְ'],
  איתך: ['אִתְּךָ', 'אִתָּךְ'],
  אתך: ['אִתְּךָ', 'אִתָּךְ'],
  בשבילך: ['בִּשְׁבִילְךָ', 'בִּשְׁבִילֵךְ'],
  ממך: ['מִמְּךָ', 'מִמֵּךְ'],
  עליך: ['עָלֶיךָ', 'עָלַיִךְ'],
  אליך: ['אֵלֶיךָ', 'אֵלַיִךְ'],
  שלומך: ['שְׁלוֹמְךָ', 'שְׁלוֹמֵךְ'],
}

/** The text to voice, with addressee words pointed for the learner's gender ('a man' / 'a woman'). The word count is
 *  unchanged, so the timings still line up with the words shown. */
export function forVoice(text: string, learnerGender?: string): string {
  if (!learnerGender) return text
  const g = /woman/.test(learnerGender) ? 1 : 0
  return text.replace(/(^|\s)([ו]?)([א-ת]+)(?=[\s.,!?;:…"]|$)/g, (m, sp, vav, w) => {
    const hit = ADDRESS[w]
    return hit ? `${sp}${vav}${hit[g]}` : m
  })
}

async function speak(voice: string, text: string) {
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICES[voice] ?? VOICES.dalit}/with-timestamps?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': Deno.env.get('ELEVENLABS_API_KEY')!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_v3', language_code: 'he' }),
  })
  if (!r.ok) {
    console.error(`elevenlabs ${r.status}: ${(await r.text().catch(() => '')).slice(0, 300)}`)
    return null
  }
  const j = await r.json()
  const starts: number[] = j.alignment?.character_start_times_seconds ?? []
  const ends: number[] = j.alignment?.character_end_times_seconds ?? []
  const timings: [number, number][] = []
  for (const m of text.matchAll(/\S+/g)) {
    const a = m.index!, b = a + m[0].length
    timings.push(b <= starts.length ? [starts[a], ends[b - 1]] : timings[timings.length - 1] ?? [0, 0])
  }
  return { audio: j.audio_base64 as string, timings }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const body = await req.json().catch(() => null)
  const rp = body?.roleplay as Roleplay | undefined
  if (!body?.article?.text && !rp?.scene) return json({ error: 'bad request' }, 400)
  const { article, level = 2, ui_lang = 'en', voice = 'dalit', due_words = [], history = [] } = body as {
    article: { title: string; text: string }
    level: number
    ui_lang: string
    voice: string
    due_words: string[]
    history: { role: 'tutor' | 'learner'; he: string }[]
  }
  if (history.filter((h) => h.role === 'learner').length > (rp ? 3 : MAX_TURNS)) return json({ error: 'session over' }, 429)

  const transcript = history.map((h) => `${h.role === 'tutor' ? 'Tutor' : 'Learner'}: ${h.he}`).join('\n')
  const user = rp
    ? transcript
      ? `Role-play so far:\n${transcript}\n\nWrite your next turn.`
      : 'Open the role-play in character with one short line and a simple question.'
    : `Article (as the learner read it):\n${article.title}\n${article.text.slice(0, 3000)}\n\n` +
      (transcript ? `Conversation so far:\n${transcript}\n\nWrite the tutor's next turn.` : 'Open the conversation: greet the learner by reacting to the article in one sentence, then ask your first question.')

  const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })
  let turn: z.infer<typeof Turn>
  try {
    const r = await client.messages.parse({
      model: MODEL,
      max_tokens: 1500,
      system: rp ? roleplaySystem(ui_lang, { ...rp, words: (rp.words ?? []).slice(-800) }) : system(Number(level), ui_lang, due_words.slice(0, 8)),
      messages: [{ role: 'user', content: user }],
      output_config: { format: zodOutputFormat(Turn), effort: 'low' },
    })
    if (!r.parsed_output) return json({ error: 'no reply' }, 502)
    turn = r.parsed_output
  } catch (e) {
    console.error('claude', String(e).slice(0, 300))
    // Status and error type only (never the key), so a bad secret is visible to the app/tests.
    const err = e as { status?: number; error?: { error?: { type?: string } } }
    return json({ error: 'tutor unavailable', status: err.status ?? null, type: err.error?.error?.type ?? null, message: String(e).slice(0, 160) }, 502)
  }
  const voiced = await speak(voice, forVoice(turn.reply_he, rp?.learner_gender))
  return json({ ...turn, audio: voiced?.audio ?? null, timings: voiced?.timings ?? [] })
})
