// Aleph phase 2, the survival core: which words a scene may use, and the vault words a finished unit adds.
import { LETTER_LESSONS, type AlephLesson, type Gloss } from '../content/aleph'
import { CORE, NAMES, SPEAKERS, type CoreUnit } from '../content/alephCore'
import type { Roleplay } from './talk'
import { transliterate } from './translit'
import { newWord, type VaultWord } from './vault'

const MARKS = /[֑-ׇ]/g
/** A token as a listener hears it: no nikud, no punctuation. */
export const plain = (token: string) => token.replace(MARKS, '').replace(/[^א-ת]/g, '')
export const tokensOf = (text: string) => text.split(/\s+/).map(plain).filter(Boolean)

/** One-letter prefixes (and, the, in, to, from, that, as) and their common pairs. */
const PREFIXES = ['וְה', 'וּב', 'וְל', 'שֶׁה', 'מֵה', 'כְּשֶׁ', 'ו', 'ה', 'ב', 'ל', 'מ', 'ש', 'כ'].map(plain).sort((a, b) => b.length - a.length)

/** Plain tokens the letter lessons teach (their words and extra words). */
function letterWords(lessons: AlephLesson[] = LETTER_LESSONS): string[] {
  const out: string[] = []
  for (const l of lessons) {
    for (const s of l.steps) if (s.kind === 'read' || s.kind === 'done') out.push(...tokensOf(s.word))
    for (const b of l.bonus ?? []) out.push(...tokensOf(b.word))
  }
  return out
}

/** Every plain token a unit's words teach (the words, phrases and their other forms). */
export function unitTokens(core: CoreUnit): string[] {
  return core.words.flatMap((w) => [w.he, ...(w.forms ?? [])]).flatMap(tokensOf)
}

/** Tokens a scene in `units[n]` may use: the letter lessons, the names, and units up to and including n. */
export function knownTokens(units: CoreUnit[], n: number): Set<string> {
  return new Set([...letterWords(), ...NAMES.flatMap(tokensOf), ...units.slice(0, n + 1).flatMap(unitTokens)])
}

/** Is this token known, as it is or after one prefix (וְ, הַ, בְּ, לְ, ...)? */
export function isKnown(token: string, known: Set<string>): boolean {
  if (known.has(token)) return true
  return PREFIXES.some((p) => token.startsWith(p) && token.length > p.length && known.has(token.slice(p.length)))
}

/** Tokens in a text that the learner has not been taught yet. */
export const unknownIn = (text: string, known: Set<string>) => tokensOf(text).filter((t) => !isKnown(t, known))

const KUBUTZ = 'ֻ'
const HOLAM = 'ֹ'
const HIRIQ = 'ִ'
const DAGESH = 'ּ'

/** Letters with their marks: "שָׁ", "לוֹ", "ם". */
function graphemes(word: string): string[] {
  const out: string[] = []
  for (const ch of word) {
    if (/[֑-ׇ]/.test(ch) && out.length) out[out.length - 1] += ch
    else out.push(ch)
  }
  return out
}

/** Full spelling (ktiv male) of a vowelled word, for the crossword: kubutz and holam become ו, hiriq before a doubled
 *  letter gets a י, a consonant vav in the middle of a word is doubled. Words where this is wrong set `full`. */
export function fullSpelling(word: string): string {
  const g = graphemes(word.trim())
  let out = ''
  g.forEach((x, i) => {
    const letter = x[0]
    const next = g[i + 1]
    let add = ''
    if (x.includes(KUBUTZ)) add = 'ו'
    else if (x.includes(HOLAM) && letter !== 'ו' && next && !['א', 'ו'].includes(next[0]) && !(next[0] === 'ה' && i === g.length - 2)) add = 'ו'
    else if (x.includes(HOLAM) && letter !== 'ו' && !next) add = 'ו'
    else if (x.includes(HIRIQ) && next && next[0] !== 'י' && next.includes(DAGESH)) add = 'י'
    const vav = letter === 'ו' && i > 0 && next && !x.includes(HOLAM) && !x.includes(DAGESH) && /[ְ-ֻ]/.test(x)
    out += (vav ? 'ו' : '') + letter + add
  })
  return out.replace(/[^א-ת]/g, '')
}

/** The vault words a finished letter lesson adds: the words it reads (and its extra words when the learner did them),
 *  as New, each one its own sentence. */
export function letterVaultWords(lesson: AlephLesson, lang: keyof Gloss, today: string, withBonus = false): VaultWord[] {
  if (lesson.phase !== 1) return []
  const now = new Date().toISOString()
  const seen = new Set<string>()
  const items: { word: string; meaning: Gloss; hint?: string }[] = []
  for (const s of lesson.steps) if (s.kind === 'read' || s.kind === 'done') items.push({ word: s.word, meaning: s.meaning, hint: s.kind === 'read' ? s.hint : undefined })
  if (withBonus) items.push(...(lesson.bonus ?? []))
  return items
    .filter((x) => !seen.has(x.word) && seen.add(x.word))
    .map((x) => {
      const single = !/\s/.test(x.word.trim())
      const full = single ? fullSpelling(x.word) : ''
      return {
        ...newWord(
          {
            lemma: x.word,
            surface: x.word,
            translit: translitText(x.word, lang, x.hint),
            pos: single ? '' : 'phrase',
            translation: x.meaning[lang],
            sentence: x.word,
            articleId: `aleph-${lesson.id}`,
            tokenIdx: 0,
            ...(single && full.length > 1 ? { answer: full, clue: x.meaning[lang] } : {}),
          },
          today,
        ),
        updatedAt: now,
      }
    })
}

/** The vault words a finished unit adds, as New (words the learner already has are left alone by the caller). */
export function unitVaultWords(unit: AlephLesson, lang: keyof Gloss, today: string): VaultWord[] {
  const core = unit.core
  if (!core) return []
  const now = new Date().toISOString()
  return core.words.map((w) => {
    const forms = [w.he, ...(w.forms ?? [])]
    // The scene line that uses the word (or one of its forms), so the review can show it in context.
    const keys = new Set(forms.map(plain))
    const single = !/\s/.test(w.he.trim())
    const line = single ? core.scene.lines.find((l) => tokensOf(l.he).some((t) => keys.has(t) || PREFIXES.some((p) => t.startsWith(p) && keys.has(t.slice(p.length))))) : core.scene.lines.find((l) => plain(l.he).includes(plain(w.he)))
    const words = line?.he.split(/\s+/) ?? []
    const tokenIdx = Math.max(0, words.findIndex((x) => keys.has(plain(x))))
    const translit = translitText(w.he, lang, w.hint)
    return {
      ...newWord(
        {
          lemma: w.he,
          surface: line && words[tokenIdx] && keys.has(plain(words[tokenIdx])) ? words[tokenIdx].replace(/[!?.,…:;]/g, '') : w.he,
          translit,
          pos: single ? '' : 'phrase',
          translation: w.gloss[lang],
          sentence: line?.he ?? w.he,
          articleId: `aleph-${unit.id}`,
          tokenIdx,
          ...(single && w.full !== '' ? { answer: w.full ?? fullSpelling(w.he), clue: w.gloss[lang] } : {}),
        },
        today,
      ),
      updatedAt: now,
    }
  })
}

/** A word with its vowels but without dagesh, punctuation or cantillation: the key for stress hints, so homographs
 *  (פַּעַם / פַּעֲמַיִם) stay apart and a prefix's dagesh (הַשָּׁעָה) does not matter. */
const vocalKey = (w: string) => w.replace(/[\u0591-\u05af\u05bc\u05bd\u05bf\u05c0\u05c3-\u05c6]/g, '').replace(/[^\u05b0-\u05c7א-ת]/g, '')

/** Stress hints from every taught word that has one (a phrase's hint is split word by word). */
const HINTS: Map<string, string> = (() => {
  const m = new Map<string, string>()
  const add = (he: string, hint?: string) => {
    if (!hint) return
    const ws = he.trim().split(/\s+/)
    const hs = hint.split(/\s+/)
    if (hs.length === ws.length) ws.forEach((w, i) => /[A-Z]/.test(hs[i]) && m.set(vocalKey(w), hs[i]))
    else if (/[A-Z]/.test(hs[0])) m.set(vocalKey(ws[0]), hs[0])
  }
  for (const l of LETTER_LESSONS) {
    for (const s of l.steps) if (s.kind === 'read') add(s.word, s.hint)
    for (const b of l.bonus ?? []) add(b.word, b.hint)
  }
  for (const u of Object.values(CORE)) for (const w of u.words) add(w.he, w.hint)
  return m
})()

/** The stress hint for one word as it appears in a text, also after one or two prefix letters (stress counts from
 *  the end, so the hint still fits). */
export function hintFor(token: string): string | undefined {
  const g = graphemes(vocalKey(token))
  for (let k = 0; k <= 2 && k < g.length; k++) {
    const h = HINTS.get(g.slice(k).join(''))
    if (h) return h
  }
  return undefined
}

/** Transliterate a word, phrase or line: explicit hints word by word, otherwise the taught word's hint. */
export function translitText(text: string, lang: string, hint?: string): string {
  const hs = hint?.split(/\s+/) ?? []
  return text
    .split(/\s+/)
    .map((w, i) => transliterate('he', w, lang, hs[i] ?? hintFor(w)))
    .join(' ')
}

/** Vowelled words the letter lessons and units up to n teach, for the role-play's word list. */
function vowelledUpTo(n: number, split = true): string[] {
  const out: string[] = []
  const put = (x: string) => out.push(...(split ? x.split(/\s+/) : [x]))
  for (const l of LETTER_LESSONS) {
    for (const s of l.steps) if (s.kind === 'read' || s.kind === 'done') put(s.word)
    for (const b of l.bonus ?? []) put(b.word)
  }
  for (const u of Object.values(CORE).slice(0, n + 1)) for (const w of u.words) [w.he, ...(w.forms ?? [])].forEach(put)
  return out
}

/** Single-word core overrides of the full spelling (אמא, שתיים, ...), vowelled word -> full spelling. */
function fullOverrides(n: number): [string, string][] {
  const out: [string, string][] = []
  for (const u of Object.values(CORE).slice(0, n + 1)) for (const w of u.words) if (w.full && !w.he.includes(' ')) out.push([w.he, w.full])
  return out
}

/** Unpointed spelling (full or defective) -> the vowelled words taught up to unit n (0-based) with that spelling, so
 *  a role-play reply, which the tutor writes without nikud, can be shown with nikud and transliteration. */
export function roleplayLexicon(n: number): Map<string, string[]> {
  const m = new Map<string, string[]>()
  const add = (key: string, v: string) => {
    if (!key) return
    const list = m.get(key) ?? []
    if (!list.includes(v)) m.set(key, [...list, v])
  }
  for (const [v, full] of fullOverrides(n)) add(full, v)
  // single taught words first, so מָה wins over the מַה of מַה נִּשְׁמָע
  const all = [...vowelledUpTo(n, false), ...NAMES]
  for (const v of [...all.filter((x) => !x.includes(' ')), ...all.flatMap((x) => (x.includes(' ') ? x.split(/\s+/) : []))]) {
    // a word lifted from a phrase (מַה נִּשְׁמָע) can carry a joining dagesh on its first letter: only בגדכפת keep it
    const clean = v.replace(/[^֑-ׇא-ת]/g, '').replace(/^([^בגדכפת])([ְ-ׇ]*?)ּ/, '$1$2')
    if (!clean) continue
    add(plain(fullSpelling(clean)), clean)
    add(plain(clean), clean)
  }
  return m
}

type G = 'm' | 'f'
/** The gender a vowelled form marks, when it marks one: רוֹצָה / לָךְ are feminine, רוֹצֶה / לְךָ masculine. */
function genderOf(v: string): G | null {
  const w = v.replace(/[^ְ-ׇא-ת]/g, '')
  if (plain(w).length < 3) return null // מָה, פֹּה
  if (/ָה$|ךְ$|^אַתְּ$/.test(w)) return 'f'
  if (/ֶה$|ךָ$/.test(w)) return 'm'
  return null
}

/** "and" before a taught word: וּ before ב, מ, פ and before a shva; וַ / וֶ before a hataf; a בגדכפת letter after it
 *  loses its dagesh (וְתוֹדָה, וּבַיִת). */
function withAnd(w: string): string {
  const soft = w.replace(/^([בגדכפת])([ְ-ׇ]*?)ּ/, '$1$2')
  const first = w.match(/^.[ְ-ׇ]*/)?.[0] ?? ''
  const vav = /^[במפ]/.test(w) || /ְ/.test(first) ? 'וּ' : /ֲ/.test(first) ? 'וַ' : /ֱ/.test(first) ? 'וֶ' : 'וְ'
  return vav + soft
}

/** "the" before a taught word: הָ before א, ע, ר; הַ before ה, ח; otherwise הַ with a dagesh in the letter. */
function withThe(w: string): string {
  if (/^[אער]/.test(w)) return 'הָ' + w
  if (/^[הח]/.test(w) || /^.[ְ-ׇ]*ּ/.test(w)) return 'הַ' + w
  return 'הַ' + w.replace(/^(.)/, '$1ּ')
}

/** "in" / "to" before a taught word: בְּ / לְ, בִּ / לִ before a shva, the hataf's vowel before a hataf; a בגדכפת
 *  letter after it loses its dagesh (בְּשַׁבָּת, לְתַחֲנָה, בְּכַרְטִיס). */
function withPrep(p: 'ב' | 'ל', w: string): string {
  const soft = w.replace(/^([בגדכפת])([ְ-ׇ]*?)ּ/, '$1$2')
  const first = w.match(/^.[ְ-ׇ]*/)?.[0] ?? ''
  const head = p === 'ב' ? 'בּ' : 'ל'
  const vowel = /ְ/.test(first) ? 'ִ' : /ֲ/.test(first) ? 'ַ' : /ֱ/.test(first) ? 'ֶ' : /ֳ/.test(first) ? 'ָ' : 'ְ'
  return head + vowel + soft
}

const PREFIX_FNS: Record<string, (w: string) => string> = { ו: withAnd, ה: withThe, ב: (w) => withPrep('ב', w), ל: (w) => withPrep('ל', w) }

export interface PointedToken {
  /** As the tutor wrote it (punctuation kept). */
  raw: string
  /** With nikud and the punctuation, when the word was taught; otherwise undefined. */
  he?: string
}

/** Point a line the tutor wrote, word by word, from the words taught so far. Where a spelling has a masculine and a
 *  feminine form, a word after אֲנִי takes the speaker's gender and any other the listener's. */
export function pointLine(text: string, lex: Map<string, string[]>, g: { speaker: G; listener: G } = { speaker: 'm', listener: 'm' }): PointedToken[] {
  let prev = ''
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => {
      const m = raw.match(/^([^א-ת]*)([א-ת֑-ׇ"'׳״-]+?)([^א-ת֑-ׇ]*)$/)
      if (!m) return { raw }
      const [, pre, word, post] = m
      const key = plain(word)
      const want = prev === 'אני' ? g.speaker : g.listener
      prev = key
      const choose = (list?: string[]) => list && (list.find((v) => genderOf(v) === want) ?? list[0])
      // the word itself, or up to two glued prefixes (וְ, הַ, בְּ, לְ: וְהָעוּגָה, בְּשַׁבָּת) before a taught word
      const find = (k: string, depth: number): string | undefined => {
        const v = choose(lex.get(k))
        if (v || depth === 0 || k.length < 3 || !PREFIX_FNS[k[0]]) return v
        const rest = find(k.slice(1), depth - 1)
        return rest && PREFIX_FNS[k[0]](rest)
      }
      const v = find(key, 2)
      return v ? { raw, he: pre + v + post } : { raw }
    })
}

/** The tutor request for a unit's role-play: the learner plays one speaker of the scene, the tutor the other,
 *  using only words taught up to this unit (in full spelling, as the tutor writes). */
export function roleplayFor(unit: AlephLesson, as: 'a' | 'b'): Roleplay | null {
  const core = unit.core
  if (!core) return null
  const n = Object.values(CORE).indexOf(core)
  const other = as === 'a' ? 'b' : 'a'
  const gender = (who: 'a' | 'b') => (who === 'a' ? 'a woman' : 'a man')
  const words = [...new Set([...[...vowelledUpTo(n), ...NAMES].map(fullSpelling), ...fullOverrides(n).map(([, f]) => f)].filter(Boolean))]
  return {
    setting: core.scene.setting.en,
    scene: core.scene.lines.map((l) => `${SPEAKERS[l.who].latin}: ${l.he.replace(MARKS, '')}`).join('\n'),
    tutor_role: SPEAKERS[other].latin,
    learner_role: SPEAKERS[as].latin,
    tutor_gender: gender(other),
    learner_gender: gender(as),
    words,
  }
}
