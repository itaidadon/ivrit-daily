import { stripNikud, tokenize } from '../lib/hebrew'
import type { ScriptPref } from '../lib/backend'

interface Props {
  text: string
  nikud: boolean
  script: ScriptPref
  marked?: Set<number>
  active?: number
  onTap?: (idx: number, word: string) => void
  className?: string
  /** Index of this paragraph's first token within the article (title tokens come first). */
  offset?: number
  as?: 'p' | 'h1'
  /** Romanisation for a token index, shown under the word when given. */
  translit?: (idx: number, word: string) => string
}

/** Right-to-left Hebrew paragraph where every word is a tappable token. */
export default function HebrewText({ text, nikud, script, marked, active, onTap, className = '', offset = 0, as = 'p', translit }: Props) {
  const tokens = tokenize(text).map((tk) => ({ ...tk, idx: tk.idx + offset }))
  const Tag = as
  return (
    <Tag lang="he" dir="rtl" className={`he ${script === 'cursive' ? 'he-cursive' : 'he-print'} ${className}`}>
      {tokens.map((tk) => {
        const word = nikud ? tk.word : stripNikud(tk.word)
        const isMarked = marked?.has(tk.idx)
        const isActive = active === tk.idx
        const button = (
          <button
            type="button"
            data-idx={tk.idx}
            onClick={() => onTap?.(tk.idx, tk.word)}
            className={`rounded-md px-0.5 transition-colors ${isActive && !translit ? 'bg-lemon' : ''} ${isMarked ? 'bg-pomegranate/15 text-pomegranate underline decoration-2 underline-offset-8' : ''} hover:bg-sea/10`}
          >
            {word}
          </button>
        )
        if (translit) {
          const roman = translit(tk.idx, tk.word)
          return (
            <span key={tk.idx}>
              <span className={`inline-flex flex-col items-center rounded-lg align-top transition-colors ${isActive ? 'bg-lemon' : ''}`}>
                <span>
                  {tk.lead}
                  {button}
                  {tk.trail}
                </span>
                <span dir="ltr" lang="und-Latn" data-translit={tk.idx} className="translit -mt-1 mb-1 px-0.5 font-sans text-[0.5em] leading-tight text-ink/55" onClick={() => onTap?.(tk.idx, tk.word)}>
                  {roman || '\u00a0'}
                </span>
              </span>{' '}
            </span>
          )
        }
        return (
          <span key={tk.idx}>
            {tk.lead}
            {button}
            {tk.trail}{' '}
          </span>
        )
      })}
    </Tag>
  )
}
