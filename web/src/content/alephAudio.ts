// Audio for Aleph lessons: every syllable, word and phrase a lesson shows is voiced once by each voice
// (ElevenLabs Dalit and Itamar, with word timings) by the pipeline (`--aleph-audio`), which reads the list
// below from pipeline/aleph_texts.json and publishes a manifest in Storage: audio/aleph/manifest.json.
import { ALEPH_LESSONS, type AlephLesson } from './aleph'

/** Every text a lesson can play, without duplicates, in lesson order. */
export function alephClipTexts(lessons: AlephLesson[] = ALEPH_LESSONS): string[] {
  const out: string[] = []
  for (const l of lessons)
    for (const st of l.steps) {
      const texts = st.kind === 'meet' || st.kind === 'vowel' ? st.syllables : st.kind === 'pick' ? st.options : st.kind === 'read' || st.kind === 'done' ? [st.word] : []
      for (const x of texts) if (!out.includes(x)) out.push(x)
    }
  for (const l of lessons) for (const b of l.bonus ?? []) if (!out.includes(b.word)) out.push(b.word)
  // Survival core: every word and phrase, then every scene line.
  for (const l of lessons) for (const w of l.core?.words ?? []) if (!out.includes(w.he)) out.push(w.he)
  for (const l of lessons) for (const x of l.core?.scene.lines ?? []) if (!out.includes(x.he)) out.push(x.he)
  return out
}

export interface Clip {
  url: string
  /** [start, end] in seconds for each word of the text. */
  timings: [number, number][]
}
/** text -> voice -> clip */
export type AlephManifest = Record<string, Record<string, Clip>>
