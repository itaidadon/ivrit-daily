import { ALEPH_LESSONS, type AlephLesson, type AlephStep, type Gloss } from '../content/aleph'
import { CURSIVE_STROKES } from '../content/cursiveStrokes'

/** A lesson as the learner plays it: a quick warm-up on earlier letters, the written steps with a writing step after
 *  each new letter, then a practice mix (find the letter, match the meaning, build the word) before the celebration.
 *  Everything added is made from letters and words the learner has already met, so it needs no new content or audio. */

type Meet = Extract<AlephStep, { kind: 'meet' }>
type Read = Extract<AlephStep, { kind: 'read' }>

const MARKS = /[֑-ׇ]/g
const base = (c: string) => c.replace(MARKS, '')

/** Grapheme-like pieces of a Hebrew word: each letter with the marks that follow it (וֹ as holam stays its own tile). */
export function tiles(word: string): string[] {
  const out: string[] = []
  for (const ch of word) {
    if (MARKS.test(ch) && out.length) out[out.length - 1] += ch
    else out.push(ch)
    MARKS.lastIndex = 0
  }
  return out
}

/** Small deterministic shuffle, so a lesson plays the same way every time (and in tests). */
export function shuffle<T>(xs: T[], seed: string): T[] {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0
    const j = h % (i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const steps = (ls: AlephLesson[]) => ls.flatMap((l) => l.steps)
const meets = (ls: AlephLesson[]) => steps(ls).filter((s): s is Meet => s.kind === 'meet')
const reads = (ls: AlephLesson[]) => steps(ls).filter((s): s is Read => s.kind === 'read')

function hear(m: Meet, pool: string[], seed: string): AlephStep {
  const letter = base(m.letter)
  const plain = m.sound !== '—' && !m.sound.includes('/')
  const others = shuffle([...new Set(pool.filter((c) => c !== letter))], seed).slice(0, 2)
  return { kind: 'hear', letter, prompt: plain ? { sound: m.sound, name: m.name } : { name: m.name }, options: shuffle([letter, ...others], seed + 'o') }
}

function match(r: Read, pool: Gloss[], seed: string): AlephStep {
  const others = shuffle(pool.filter((g) => g.en !== r.meaning.en), seed).slice(0, 2)
  return { kind: 'match', word: r.word, hint: r.hint, meaning: r.meaning, options: shuffle([r.meaning, ...others], seed + 'o') }
}

export function planLesson(lesson: AlephLesson, all: AlephLesson[] = ALEPH_LESSONS): AlephStep[] {
  if (lesson.core) return planUnit(lesson)
  if (!lesson.steps.length || lesson.phase !== 1) return lesson.steps
  const earlier = all.slice(0, all.indexOf(lesson))
  const seed = lesson.id
  const knownBefore = [...new Set(meets(earlier).map((m) => base(m.letter)))]
  const knownNow = [...new Set([...knownBefore, ...meets([lesson]).map((m) => base(m.letter))])]
  const written = new Set(meets(earlier).flatMap((m) => [base(m.letter), m.final ?? '']))
  const out: AlephStep[] = []

  // Warm-up: two letters from earlier lessons, most recent first.
  const recent = [...new Map(meets(earlier).map((m) => [base(m.letter), m])).values()].reverse().slice(0, 4)
  for (const m of shuffle(recent, seed + 'w').slice(0, 2)) out.push(hear(m, knownBefore, seed + m.letter))

  const body = lesson.steps.filter((s) => s.kind !== 'done')
  for (const s of body) {
    out.push(s)
    if (s.kind !== 'meet') continue
    for (const c of [base(s.letter), s.final]) {
      if (!c || written.has(c) || !CURSIVE_STROKES[c]) continue
      written.add(c)
      out.push(c === s.final ? { kind: 'write', letter: c, name: s.name, final: true } : { kind: 'write', letter: c, name: s.name })
    }
  }

  // Practice mix: find each new letter, then use this lesson's words.
  const fresh = meets([lesson]).filter((m) => !knownBefore.includes(base(m.letter)))
  for (const m of shuffle(fresh, seed + 'h').slice(0, 2)) out.push(hear(m, knownNow, seed + 'p' + m.letter))
  const words = reads([lesson])
  const glossPool = [...new Map(reads(all.slice(0, all.indexOf(lesson) + 1)).map((r) => [r.meaning.en, r.meaning])).values()]
  for (const r of shuffle(words, seed + 'm').slice(0, 1)) out.push(match(r, glossPool, seed + r.word))
  const buildable = words.filter((r) => !/\s/.test(r.word) && tiles(r.word).length >= 2 && tiles(r.word).length <= 5)
  for (const r of shuffle(buildable, seed + 'b').slice(0, 1)) out.push({ kind: 'build', word: r.word, hint: r.hint, meaning: r.meaning, tiles: tiles(r.word) })

  return [...out, ...lesson.steps.filter((s) => s.kind === 'done')]
}

/** The optional "5 more words": read each one, then pick what two of them mean. */
export function planBonus(lesson: AlephLesson): AlephStep[] {
  const words = lesson.bonus ?? []
  if (!words.length) return []
  const read: AlephStep[] = words.map((b) => ({ kind: 'read', word: b.word, meaning: b.meaning, hint: b.hint }))
  const pool = [...new Map([...words, ...reads([lesson])].map((r) => [r.meaning.en, r.meaning])).values()]
  const quiz = shuffle(words, lesson.id + 'bonus')
    .slice(0, 2)
    .map((b) => match({ kind: 'read', word: b.word, meaning: b.meaning, hint: b.hint }, pool, lesson.id + 'x' + b.word))
  return [...read, ...quiz]
}

/** Words a unit teaches between two practice rounds. */
export const UNIT_CHUNK = 5

/** A survival-core unit: its words in groups of five, each group followed by a short practice round (meaning,
 *  listening, building a word), then the scene, two questions on what was said, and the celebration. */
export function planUnit(unit: AlephLesson): AlephStep[] {
  const core = unit.core
  if (!core) return []
  const seed = unit.id
  const pool = core.words.map((w) => w.gloss)
  const out: AlephStep[] = []
  for (let i = 0; i < core.words.length; i += UNIT_CHUNK) {
    const chunk = core.words.slice(i, i + UNIT_CHUNK)
    for (const w of chunk) out.push({ kind: 'word', word: w.he, hint: w.hint, meaning: w.gloss })
    const s = seed + i
    const [m, p] = shuffle(chunk, s)
    if (m) out.push(match({ kind: 'read', word: m.he, hint: m.hint, meaning: m.gloss }, pool, s + 'm'))
    if (p && chunk.length >= 3) {
      const others = shuffle(chunk.filter((x) => x !== p), s + 'p').slice(0, 2)
      out.push({ kind: 'pick', answer: p.he, hint: p.hint, options: shuffle([p, ...others], s + 'po').map((x) => x.he) })
    }
    // Build a word not already asked about in this round, when there is one.
    const fits = chunk.filter((w) => !/\s/.test(w.he) && tiles(w.he).length >= 2 && tiles(w.he).length <= 5)
    const buildable = fits.filter((w) => w !== m && w !== p).length ? fits.filter((w) => w !== m && w !== p) : fits
    for (const w of shuffle(buildable, s + 'b').slice(0, 1)) out.push({ kind: 'build', word: w.he, hint: w.hint, meaning: w.gloss, tiles: tiles(w.he) })
  }
  out.push({ kind: 'scene', scene: core.scene })
  // What was said: two lines of the scene, matched to their meaning.
  const lines = core.scene.lines.filter((l) => l.he.split(/\s+/).length >= 2)
  const linePool = core.scene.lines.map((l) => l.gloss)
  for (const l of shuffle(lines, seed + 'lines').slice(0, 2)) out.push(match({ kind: 'read', word: l.he, meaning: l.gloss }, linePool, seed + l.he))
  // Say it back on three lines of 3 to 8 words, in scene order.
  const sayable = core.scene.lines.map((l, i) => ({ i, n: l.he.split(/\s+/).length })).filter((x) => x.n >= 3 && x.n <= 8)
  const say = shuffle(sayable, seed + 'say').slice(0, 3).map((x) => x.i).sort((a, b) => a - b)
  if (say.length) out.push({ kind: 'say', scene: core.scene, lines: say })
  const first = core.scene.lines[0]
  out.push({ kind: 'done', word: first.he, meaning: first.gloss })
  return out
}
