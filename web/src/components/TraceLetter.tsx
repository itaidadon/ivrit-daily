import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useReducedMotion } from 'framer-motion'
import { CURSIVE_STROKES } from '../content/cursiveStrokes'
import { checkStroke, inkPath, strokePath, strokeStart, TOLERANCE, type Point, type Stroke, type StrokeResult } from '../lib/strokes'

/** Rounds of tracing after the demo: over a clear guide with arrows, over a faint guide, then from memory. */
const ROUNDS = ['guide', 'faint', 'memory'] as const
const VIEW = { x: 24, y: 14, w: 52, h: 76 }

const toStroke = (s: [number, number][]): Stroke => s.map(([x, y]) => ({ x, y }))

/** Watch a cursive letter being written, then trace it three times. Strokes drawn in the wrong order or direction
 *  are rejected with a hint and the right stroke is shown again. */
export default function TraceLetter({ letter, onDone }: { letter: string; onDone: () => void }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  const model = (CURSIVE_STROKES[letter] ?? []).map(toStroke)
  const [round, setRound] = useState(-1) // -1: the demo
  const [done, setDone] = useState(0) // strokes drawn right in this round
  const [drawing, setDrawing] = useState<Point[]>([])
  const [feedback, setFeedback] = useState<StrokeResult | null>(null)
  const [replay, setReplay] = useState(0) // bumps to re-run the pen animation
  const svg = useRef<SVGSVGElement>(null)
  const finished = round >= ROUNDS.length

  // The demo writes the letter stroke by stroke, then hands over to the learner.
  useEffect(() => {
    if (round !== -1) return
    const id = setTimeout(() => setRound(0), reduce ? 600 : 900 * model.length + 600)
    return () => clearTimeout(id)
  }, [round, model.length, reduce])

  useEffect(() => {
    if (finished) onDone()
  }, [finished, onDone])

  function point(e: React.PointerEvent): Point {
    const r = svg.current!.getBoundingClientRect()
    return { x: VIEW.x + ((e.clientX - r.left) / r.width) * VIEW.w, y: VIEW.y + ((e.clientY - r.top) / r.height) * VIEW.h }
  }

  function down(e: React.PointerEvent) {
    if (round < 0 || finished) return
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    setFeedback(null)
    setDrawing([point(e)])
  }
  function move(e: React.PointerEvent) {
    if (drawing.length) setDrawing((d) => [...d, point(e)])
  }
  function up() {
    if (!drawing.length) return
    const memory = ROUNDS[round] === 'memory'
    const res = checkStroke(model, done, drawing, memory ? TOLERANCE * 1.3 : TOLERANCE)
    setDrawing([])
    if (res !== 'ok') {
      setFeedback(res)
      setReplay((n) => n + 1)
      return
    }
    if (done + 1 < model.length) setDone(done + 1)
    else {
      setDone(0)
      setFeedback('ok')
      setRound(round + 1)
    }
  }

  const guide = round === -1 || ROUNDS[round] === 'guide' ? 0.18 : ROUNDS[round] === 'faint' ? 0.07 : 0
  const next = model[done]
  const hint = feedback === 'direction' ? t('aleph.trace.direction') : feedback === 'order' ? t('aleph.trace.order', { n: done + 1 }) : feedback === 'off' ? t('aleph.trace.off') : null

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <p className="text-sm font-semibold text-ink/60" aria-live="polite">
        {finished
          ? `✓ ${t('aleph.trace.great')}`
          : round === -1
            ? t('aleph.trace.watch')
            : t(`aleph.trace.${ROUNDS[round]}`, { n: round + 1, total: ROUNDS.length })}
      </p>
      <svg
        ref={svg}
        viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
        className="aspect-[52/76] w-60 touch-none select-none rounded-3xl bg-white ring-1 ring-ink/10"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => setDrawing([])}
        role="img"
        aria-label={t('aleph.trace.label')}
        data-letter={letter}
      >
        <line x1={VIEW.x} x2={VIEW.x + VIEW.w} y1={68} y2={68} stroke="currentColor" className="text-ink/10" strokeWidth={0.6} />
        {/* The guide: the whole letter, faint. */}
        {model.map((s, i) => (
          <path key={i} d={strokePath(s)} fill="none" stroke="currentColor" className="text-ink" strokeOpacity={guide} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {/* Strokes already traced right in this round stay drawn. */}
        {(finished ? model : model.slice(0, done)).map((s, i) => (
          <path key={`d${i}`} d={strokePath(s)} fill="none" stroke="currentColor" className="text-sea" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {/* The demo, or the stroke to draw next after a mistake: a pen writes it. */}
        {(round === -1 ? model : feedback && feedback !== 'ok' && next ? [next] : []).map((s, i) => (
          <path
            key={`a${round}-${replay}-${i}`}
            d={strokePath(s)}
            pathLength={1}
            fill="none"
            stroke="currentColor"
            className="text-grape"
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="1 1"
            style={reduce ? undefined : { animation: `trace-pen 0.8s ease-in-out ${round === -1 ? i * 0.9 : 0}s both` }}
          />
        ))}
        {/* Where to start, and which way to go (not shown when writing from memory). */}
        {round >= 0 && !finished && next && ROUNDS[round] !== 'memory' && <StartMark stroke={next} n={done + 1} arrow={ROUNDS[round] === 'guide'} />}
        {drawing.length > 0 && <path d={inkPath(drawing)} fill="none" stroke="currentColor" className="text-joy" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      <p className="h-6 text-sm font-semibold text-sunset" aria-live="polite">
        {hint}
      </p>
      {round >= 0 && !finished && (
        <button className="btn-ghost text-sm" onClick={() => { setFeedback(null); setRound(-1); setDone(0) }}>
          {t('aleph.trace.again')}
        </button>
      )}
    </div>
  )
}

function StartMark({ stroke, n, arrow }: { stroke: Stroke; n: number; arrow: boolean }) {
  const { at, angle } = strokeStart(stroke)
  return (
    <g pointerEvents="none">
      {arrow && (
        <g transform={`translate(${at.x} ${at.y}) rotate(${angle})`}>
          <path d="M5 0 L11 0 M8 -2.5 L11 0 L8 2.5" fill="none" stroke="currentColor" className="text-grape" strokeWidth={1.2} strokeLinecap="round" />
        </g>
      )}
      <circle cx={at.x} cy={at.y} r={3.2} className="fill-grape" />
      <text x={at.x} y={at.y + 1.4} textAnchor="middle" fontSize={4} fontWeight={700} fill="white">
        {n}
      </text>
    </g>
  )
}
