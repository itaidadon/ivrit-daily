/** A letter in print and in cursive, side by side on writing lines like a school notebook: both sit on the same
 *  bottom line, the top line marks the height of an ordinary letter, so tall letters (ל) rise above it and long ones
 *  (ק, ך) drop below the bottom line. SVG text is placed by its baseline, which keeps the two fonts aligned. */

/** Height of an ordinary letter (ב) as a share of the font size, measured for each font (Rubik bold, Playpen Sans Hebrew). */
const BODY = { print: 0.58, cursive: 0.6 }

export default function RuledLetters({ letter, printed, handwritten }: { letter: string; printed: string; handwritten: string }) {
  const F = 112 // print font size
  const cursiveF = (F * BODY.print) / BODY.cursive // same letter height on the lines
  const body = F * BODY.print
  const top = F * 0.42 // room above the top line for tall letters
  const base = top + body
  const H = base + F * 0.34 // room below the bottom line for long letters
  const W = 320
  const xPrint = W * 0.75 // print on the right: Hebrew reads right to left
  const xCursive = W * 0.25
  return (
    <figure className="w-full max-w-xs">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={letter}>
        <line x1="0" x2={W} y1={base - body} y2={base - body} className="stroke-ink/25" strokeWidth="1.5" strokeDasharray="6 6" />
        <line x1="0" x2={W} y1={base} y2={base} className="stroke-ink/40" strokeWidth="2" />
        <text x={xPrint} y={base} textAnchor="middle" fontSize={F} fontWeight={700} style={{ fontFamily: 'var(--font-print)' }} className="fill-ink">
          {letter}
        </text>
        <text x={xCursive} y={base} textAnchor="middle" fontSize={cursiveF} style={{ fontFamily: 'var(--font-cursive)' }} className="fill-grape">
          {letter}
        </text>
      </svg>
      <figcaption className="-mt-1 grid grid-cols-2 text-xs text-ink/50" dir="ltr">
        <span className="text-center">{handwritten}</span>
        <span className="text-center">{printed}</span>
      </figcaption>
    </figure>
  )
}
