// Hebrew text helpers shared by the reader, calibration read and crossword.

// Nikud and cantillation marks: U+0591–U+05C7 except maqaf (05BE), paseq (05C0), sof pasuq (05C3), nun hafukha (05C6).
const NIKUD_RE = /[֑-ׇֽֿׁׂׅׄ]/g

export function stripNikud(s: string): string {
  return s.replace(NIKUD_RE, '')
}

export function hasNikud(s: string): boolean {
  return new RegExp(NIKUD_RE.source).test(s)
}

export interface Token {
  /** Text exactly as displayed, including punctuation. */
  display: string
  /** The word itself without surrounding punctuation (may keep nikud). */
  word: string
  /** Leading/trailing punctuation, kept so we can render it un-highlighted. */
  lead: string
  trail: string
  /** Index among word tokens. */
  idx: number
}

const EDGE_PUNCT = /^([^א-תA-Za-z0-9]*)(.*?)([^א-ת֑-ׇA-Za-z0-9]*)$/s

/** Split on whitespace into word tokens; matches the TTS timing tokenisation (one timing per whitespace token). */
export function tokenize(text: string): Token[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((display, idx) => {
      const m = EDGE_PUNCT.exec(display)
      const lead = m?.[1] ?? ''
      const word = m?.[2] ?? display
      const trail = m?.[3] ?? ''
      return { display, word, lead, trail, idx }
    })
}

/** Plain crossword form: no nikud, no punctuation, no geresh/quotes. */
export function crosswordForm(s: string): string {
  return stripNikud(s).replace(/[^א-ת]/g, '')
}

const PREFIXES = 'והבכלמש'

/**
 * Guard against a lemma that is only a prefix (שֶׁ for שֶׁהַמַּצָּב): fall back to the word itself with up to two
 * prefix letters removed (מַצָּב). Any other lemma is returned unchanged.
 */
export function repairLemma(lemma: string, surface: string): string {
  const plain = stripNikud(lemma)
  const letters = crosswordForm(surface)
  if (!(plain.length <= 1 && PREFIXES.includes(plain) && letters.length > 2)) return lemma
  let out = surface.replace(/[^א-ת֑-ׇ]/g, '')
  for (let i = 0; i < 2; i++) {
    const m = /^([א-ת])([֑-ׇ]*)/.exec(out)
    if (!m || !PREFIXES.includes(m[1]) || crosswordForm(out).length <= 3) break
    out = out.slice(m[0].length)
  }
  const m = /^([א-ת])([֑-ׇ]*)/.exec(out)
  if (m && !'בגדכפת'.includes(m[1])) out = m[1] + m[2].replace('ּ', '') + out.slice(m[0].length)
  return out
}
