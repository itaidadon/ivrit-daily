// Transliteration (romanisation) of the target language, shown under each word for learners who are still
// getting used to the alphabet. Platform level: any language pack whose script differs from the UI language's
// script can register a transliterator; when both use the same script the feature is hidden.

/** ISO 15924 script of each language we know about (target packs and UI languages). */
const SCRIPT_OF: Record<string, string> = {
  he: 'Hebr', yi: 'Hebr', ar: 'Arab', fa: 'Arab', ru: 'Cyrl', uk: 'Cyrl', el: 'Grek', ja: 'Jpan', zh: 'Hans', ko: 'Kore', hi: 'Deva', th: 'Thai',
  en: 'Latn', fr: 'Latn', es: 'Latn', de: 'Latn', it: 'Latn', pt: 'Latn', nl: 'Latn', tr: 'Latn', pl: 'Latn',
}

export function scriptOf(lang: string): string {
  return SCRIPT_OF[lang.split('-')[0]] ?? 'Latn'
}

/** True when the target language is written in a different script from the learner's UI language. */
export function translitAvailable(target: string, ui: string): boolean {
  return !!TRANSLITERATORS[target] && scriptOf(target) !== scriptOf(ui)
}

/** word (as displayed, may carry vowel marks), ui language, optional hint (e.g. stress from the glossary). */
type Transliterator = (word: string, ui: string, hint?: string) => string

// ---------------------------------------------------------------------------------------------------------------
// Hebrew: deterministic, from the nikud the learner sees, so the romanisation always matches the vowelled text.
// Modern Israeli pronunciation, syllables joined with "-", stressed syllable in capitals (from the glossary's
// transliteration when it has one, else the usual final stress with the segolate exception).

const SHEVA = 'ְ'
const DAGESH = 'ּ'
const SHIN_DOT = 'ׁ'
const SIN_DOT = 'ׂ'
const HOLAM = 'ֹ'
const HOLAM_HASER_VAV = 'ֺ'
const VOWELS: Record<string, string> = {
  'ֱ': 'e', 'ֲ': 'a', 'ֳ': 'o', 'ִ': 'i', 'ֵ': 'e', 'ֶ': 'e',
  'ַ': 'a', 'ָ': 'a', 'ֹ': 'o', 'ֺ': 'o', 'ֻ': 'u', 'ׇ': 'o',
}
const SEGOL = 'ֶ'
const PATAH = 'ַ'
const HIRIQ = '\u05B4'
const QAMATS = '\u05B8'
const GERESH = /[׳'`’]/

/** Sounds whose spelling depends on the reader's language. */
const SPELL: Record<string, Record<string, string>> = {
  en: { kh: 'kh', sh: 'sh', ts: 'ts', u: 'u', j: 'j', zh: 'zh', ch: 'ch', y: 'y' },
  fr: { kh: 'kh', sh: 'ch', ts: 'ts', u: 'ou', j: 'dj', zh: 'j', ch: 'tch', y: 'y' },
  es: { kh: 'j', sh: 'sh', ts: 'ts', u: 'u', j: 'y', zh: 'zh', ch: 'ch', y: 'y' },
}

interface Letter {
  ch: string
  marks: string
  geresh: boolean
}

interface Seg {
  /** consonant sound ('' for silent letters such as alef) */
  c: string
  /** vowel sound, or null when the consonant closes the previous syllable */
  v: string | null
  /** the vowel came from segol (used for the segolate stress rule) */
  segol?: boolean
}

function letters(word: string): Letter[] {
  const out: Letter[] = []
  for (const ch of word) {
    if (/[א-ת]/.test(ch)) out.push({ ch, marks: '', geresh: false })
    else if (/[֑-ׇ]/.test(ch) && out.length) out[out.length - 1].marks += ch
    else if (GERESH.test(ch) && out.length) out[out.length - 1].geresh = true
  }
  return out
}

function vowelOf(l: Letter): string | null {
  for (const m of l.marks) if (VOWELS[m]) return VOWELS[m]
  return null
}

function consonant(l: Letter, sp: Record<string, string>): string {
  const d = l.marks.includes(DAGESH)
  if (l.geresh) {
    const g: Record<string, string> = { ג: sp.j, ז: sp.zh, צ: sp.ch, ץ: sp.ch, ת: 't', ח: sp.kh }
    if (g[l.ch]) return g[l.ch]
  }
  switch (l.ch) {
    case 'א':
    case 'ע':
      return ''
    case 'ב':
      return d ? 'b' : 'v'
    case 'ג':
      return 'g'
    case 'ד':
      return 'd'
    case 'ה':
      return 'h'
    case 'ו':
      return 'v'
    case 'ז':
      return 'z'
    case 'ח':
      return sp.kh
    case 'ט':
    case 'ת':
      return 't'
    case 'י':
      return sp.y
    case 'כ':
      return d ? 'k' : sp.kh
    case 'ך':
      return d ? 'k' : sp.kh
    case 'ל':
      return 'l'
    case 'מ':
    case 'ם':
      return 'm'
    case 'נ':
    case 'ן':
      return 'n'
    case 'ס':
      return 's'
    case 'פ':
    case 'ף':
      return d ? 'p' : 'f'
    case 'צ':
    case 'ץ':
      return sp.ts
    case 'ק':
      return 'k'
    case 'ר':
      return 'r'
    case 'ש':
      return l.marks.includes(SIN_DOT) && !l.marks.includes(SHIN_DOT) ? 's' : sp.sh
    default:
      return ''
  }
}

/** Break one Hebrew word (with nikud) into consonant/vowel segments. */
function segments(ls: Letter[], sp: Record<string, string>): Seg[] {
  const segs: Seg[] = []
  const lastVowel = () => [...segs].reverse().find((s) => s.v)?.v ?? null
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i]
    const prev = ls[i - 1]
    const last = i === ls.length - 1
    const v = vowelOf(l)
    const sheva = l.marks.includes(SHEVA)

    if (l.ch === 'ו') {
      const vOnly = l.marks.replace(/[֑-ֽֿׅ֯ׄ]/g, '')
      // shuruk: וּ with no other vowel
      if (vOnly === DAGESH) {
        attachVowel(segs, prev, sp.u)
        continue
      }
      // holam male: וֹ
      if ((vOnly === HOLAM || vOnly === HOLAM_HASER_VAV) && !(prev && prev.marks.includes(SHEVA))) {
        attachVowel(segs, prev, 'o')
        continue
      }
      // bare vav after o/u is a vowel letter
      if (!vOnly && segs[segs.length - 1]?.v && (lastVowel() === 'o' || lastVowel() === sp.u)) continue
    }

    // a yod before a vowel vav (וֹ, וּ) is a consonant: בְּיוֹם be-YOM
    const nextVav = ls[i + 1]?.ch === 'ו' && ['\u05B9', '\u05BA', '\u05BC'].includes(ls[i + 1].marks.replace(/[^\u05B0-\u05BC]/g, ''))
    if (l.ch === 'י' && !v && !sheva && !l.marks.includes(DAGESH) && !nextVav) {
      const lv = segs[segs.length - 1]?.v
      // yod as a vowel letter after i/e, and the silent yod of the suffix ָיו (-av)
      if (lv === 'i' || lv === 'e' || (lv === 'a' && ls[i + 1]?.ch === 'ו' && i + 1 === ls.length - 1)) continue
    }

    let c = consonant(l, sp)
    // silent final he (no mappiq, no vowel)
    if (l.ch === 'ה' && last && !v && !l.marks.includes(DAGESH)) continue

    // furtive patah: רוּחַ → ru-akh
    if (last && v === 'a' && l.marks.includes(PATAH) && 'חעה'.includes(l.ch) && segs.length && segs[segs.length - 1].v) {
      segs.push({ c: '', v: 'a' })
      segs.push({ c, v: null })
      continue
    }

    if (v) {
      segs.push({ c, v, segol: l.marks.includes(SEGOL) })
      continue
    }
    if (sheva && !last) {
      const prevSheva = !!prev && prev.marks.includes(SHEVA) && i > 1
      // also vocal: under the letter the article doubles (הַתְּעוּפָה ha-te-u-FA, בַּקְּבוּצָה) and after הָ (הָרְחוֹב ha-re-KHOV)
      const doubled = i === 1 && l.marks.includes(DAGESH) && 'הבלכ'.includes(prev.ch) && prev.marks.includes(PATAH)
      const afterArticle = i === 1 && prev.ch === 'ה' && prev.marks.includes(QAMATS)
      const vocal = i === 0 || prevSheva || ls[i + 1]?.ch === l.ch || doubled || afterArticle
      if (vocal) {
        segs.push({ c, v: 'e' })
        continue
      }
    }
    if (c) segs.push({ c, v: null })
  }
  return segs
}

function attachVowel(segs: Seg[], prev: Letter | undefined, v: string) {
  const s = segs[segs.length - 1]
  if (prev && s && s.v === null && !prev.marks.includes(SHEVA)) s.v = v
  else segs.push({ c: '', v })
}

function syllables(segs: Seg[]): { text: string; segol: boolean }[] {
  const out: { text: string; segol: boolean }[] = []
  for (const s of segs) {
    if (s.v || !out.length) out.push({ text: s.c + (s.v ?? ''), segol: !!s.segol })
    else out[out.length - 1].text += s.c
  }
  return out.filter((s) => s.text)
}

/** Stressed syllable counted from the end (0 = last), read from a hint such as "ha-ri-BIT". */
function stressFromEnd(hint: string | undefined): number | null {
  if (!hint) return null
  const parts = hint.split(/[-\s]+/).filter(Boolean)
  if (parts.length < 2) return null
  const i = parts.findIndex((p) => /[A-Z]/.test(p) && p === p.toUpperCase())
  return i < 0 ? null : parts.length - 1 - i
}

function hebrewWord(word: string, ui: string, hint?: string): string {
  const sp = SPELL[ui] ?? SPELL.en
  const ls = letters(word)
  if (!ls.length) return word
  // כָּל (kol) is written with qamats qatan but printed with a plain qamats: כָּל, בְּכָל, לְכָל, וְכָל
  const plain = ls.map((l) => l.ch).join('')
  if ((plain === 'כל' || (plain.length === 3 && plain.endsWith('כל') && 'בלו'.includes(plain[0]))) && ls[ls.length - 2].marks.includes('\u05B8')) {
    const kol = consonant(ls[ls.length - 2], sp) + 'ol'
    return ls.length === 3 ? `${consonant(ls[0], sp)}${vowelOf(ls[0]) ?? 'e'}-${kol.toUpperCase()}` : kol
  }
  if (!ls.some((l) => /[\u05B0-\u05BC\u05C7]/.test(l.marks))) return hint?.toLowerCase().replace(/-/g, '') ?? ''
  const syl = syllables(segments(ls, sp))
  if (syl.length < 2) return syl.map((s) => s.text).join('')
  let fromEnd = stressFromEnd(hint)
  if (fromEnd == null || fromEnd >= syl.length) {
    const n = syl.length
    const plain = word.replace(/[֑-ׇ]/g, '')
    // segolates (NE-ged, BO-ker) and -ayim duals take penultimate stress; everything else final
    // (but not a word ending in a vowel + silent he: רוֹצֶה ro-TSE, שְׁמוֹנֶה shmo-NE)
    const segolate = syl[n - 1].segol && /[eo]$/.test(syl[n - 2].text) && !(plain.endsWith('ה') && /[aeiou]$/.test(syl[n - 1].text))
    // a dual has a yod with hiriq before the final mem (מַיִם MA-yim); נָעִים (na-IM) does not
    const yim = ls.length > 2 && ls[ls.length - 2].ch === 'י' && ls[ls.length - 2].marks.includes(HIRIQ)
    const dual = plain.endsWith('יים') || yim
    fromEnd = segolate || dual ? 1 : 0
  }
  const at = syl.length - 1 - fromEnd
  return syl.map((s, i) => (i === at ? s.text.toUpperCase() : s.text)).join('-')
}

function hebrew(word: string, ui: string, hint?: string): string {
  // maqaf or hyphen joins words: כָּל־הַיּוֹם
  const parts = word.split(/[־-]/).filter(Boolean)
  if (parts.length > 1) return parts.map((p) => hebrewWord(p, ui)).join(' ')
  return hebrewWord(word, ui, hint)
}

const TRANSLITERATORS: Record<string, Transliterator> = { he: hebrew }

/** Transliterate one displayed word of the target language for a reader of the UI language. */
export function transliterate(target: string, word: string, ui: string, hint?: string): string {
  const fn = TRANSLITERATORS[target]
  return fn ? fn(word, ui, hint) : ''
}
