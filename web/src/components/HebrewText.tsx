import { useRef } from 'react'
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
  /** Press and hold a word (about half a second): e.g. practise saying its sentence. */
  onLongPress?: (idx: number) => void
  /** Colour the vowel marks blue (letters stay ink), to show what the nikud switch changes. */
  nikudBlue?: boolean
}

const HOLD_MS = 550

/** Right-to-left Hebrew paragraph where every word is a tappable token. */
export default function HebrewText({ text, nikud, script, marked, active, onTap, className = '', offset = 0, as = 'p', translit, onLongPress, nikudBlue }: Props) {
  const hold = useRef<{ timer: ReturnType<typeof setTimeout> | null; fired: boolean; x: number; y: number }>({ timer: null, fired: false, x: 0, y: 0 })
  const cancel = () => {
    if (hold.current.timer) clearTimeout(hold.current.timer)
    hold.current.timer = null
  }
  const pressProps = (idx: number) =>
    onLongPress
      ? {
          onPointerDown: (e: React.PointerEvent) => {
            cancel()
            hold.current = { fired: false, x: e.clientX, y: e.clientY, timer: setTimeout(() => {
              hold.current.fired = true
              onLongPress(idx)
            }, HOLD_MS) }
          },
          onPointerMove: (e: React.PointerEvent) => {
            if (Math.abs(e.clientX - hold.current.x) + Math.abs(e.clientY - hold.current.y) > 12) cancel()
          },
          onPointerUp: cancel,
          onPointerLeave: cancel,
          onPointerCancel: cancel,
          onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
        }
      : {}
  const tap = (idx: number, word: string) => {
    if (hold.current.fired) {
      hold.current.fired = false
      return
    }
    onTap?.(idx, word)
  }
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
            onClick={() => tap(tk.idx, tk.word)}
            {...pressProps(tk.idx)}
            style={onLongPress ? { WebkitTouchCallout: 'none' } : undefined}
            className={`${onLongPress ? 'select-none' : ''} rounded-md px-0.5 transition-colors ${isActive && !translit ? 'bg-lemon' : ''} ${isMarked ? 'bg-sky/15 text-sky underline decoration-2 underline-offset-8' : ''} hover:bg-sea/10`}
          >
            {nikudBlue && word !== stripNikud(word) ? (
              // two layers with identical letters: the bottom one (with nikud) in blue, the top one without nikud
              // in ink, so only the vowel marks show blue; splitting marks from letters would break the shaping
              <span className="relative inline-block">
                <span className="text-sky">{word}</span>
                <span aria-hidden className="absolute inset-0">{stripNikud(word)}</span>
              </span>
            ) : (
              word
            )}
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
                <span dir="ltr" lang="und-Latn" data-translit={tk.idx} className="translit -mt-1 mb-1 px-0.5 font-sans text-[0.5em] leading-tight text-ink/55" onClick={() => tap(tk.idx, tk.word)} {...pressProps(tk.idx)}>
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
