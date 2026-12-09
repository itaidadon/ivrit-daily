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
}

/** Right-to-left Hebrew paragraph where every word is a tappable token. */
export default function HebrewText({ text, nikud, script, marked, active, onTap, className = '', offset = 0, as = 'p' }: Props) {
  const tokens = tokenize(text).map((tk) => ({ ...tk, idx: tk.idx + offset }))
  const Tag = as
  return (
    <Tag lang="he" dir="rtl" className={`he ${script === 'cursive' ? 'he-cursive' : 'he-print'} ${className}`}>
      {tokens.map((tk) => {
        const word = nikud ? tk.word : stripNikud(tk.word)
        const isMarked = marked?.has(tk.idx)
        const isActive = active === tk.idx
        return (
          <span key={tk.idx}>
            {tk.lead}
            <button
              type="button"
              data-idx={tk.idx}
              onClick={() => onTap?.(tk.idx, tk.word)}
              className={`rounded-md px-0.5 transition-colors ${isActive ? 'bg-lemon' : ''} ${isMarked ? 'bg-pomegranate/15 text-pomegranate underline decoration-2 underline-offset-8' : ''} hover:bg-sea/10`}
            >
              {word}
            </button>
            {tk.trail}{' '}
          </span>
        )
      })}
    </Tag>
  )
}
