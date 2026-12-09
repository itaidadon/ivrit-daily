import { motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { glossFor } from '../lib/articles'
import { headwordsFor, loadToday } from '../lib/content'
import { cellsOf, generate, pickCandidates, sameLetter, solution, wordSolved, type ClueInput, type Placed, type Puzzle } from '../lib/crossword'
import { applyEncounter, dueWords, isoDate, type VaultWord } from '../lib/vault'
import { useApp } from '../state'

const KEYS = ['קראטוןםפ', 'שדגכעיחלךף', 'זסבהנמצתץ']
const CONTENT_POS = /^(noun|verb|adjective)$/

interface SavedState {
  puzzle: Puzzle
  round: number
  entries: [string, string][]
  revealed: string[]
  credited: boolean
}

export default function Crossword() {
  const { t } = useTranslation()
  const { api, profile } = useApp()
  const today = isoDate(new Date())
  const lang = profile?.uiLang ?? 'en'
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null)
  const [entries, setEntries] = useState<Map<string, string>>(new Map())
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  const [credited, setCredited] = useState(false)
  const [round, setRound] = useState<number>(() => {
    try {
      return (JSON.parse(localStorage.getItem(`ivrit.crossword.v2.${isoDate(new Date())}`) ?? '{}') as Partial<SavedState>).round ?? 0
    } catch {
      return 0
    }
  })
  const [sel, setSel] = useState<{ w: number; i: number }>({ w: 0, i: 0 })
  const storeKey = `ivrit.crossword.v2.${today}`

  useEffect(() => {
    void (async () => {
      // Today's puzzle is saved with its letters, so coming back shows the same grid (new vault words don't reshuffle it).
      const saved = localStorage.getItem(storeKey)
      if (saved) {
        const s = JSON.parse(saved) as Partial<SavedState>
        if (s.puzzle && s.round === round) {
          setPuzzle(s.puzzle)
          setEntries(new Map(s.entries))
          setRevealed(new Set(s.revealed))
          setCredited(!!s.credited)
          return
        }
      }
      const vault = await api.listVault()
      // Words saved before headword clues existed: look their clue up once.
      const missing = vault.filter((w) => !w.answer || !w.clue).map((w) => w.lemma)
      const found = await headwordsFor(api.client, missing).catch(() => new Map())
      const fromVault = (w: VaultWord): ClueInput => {
        const h = found.get(w.lemma)
        return { answer: w.answer || h?.plain || w.lemma, clue: w.clue || h?.clue[lang as 'en'] || w.translation, lemma: w.lemma }
      }
      const due = dueWords(vault, today).map(fromVault)
      const rest = vault.filter((w) => w.status !== 'known').map(fromVault)
      const arts = await loadToday(api.client, today, profile?.level ?? 3).catch(() => [])
      const todays: ClueInput[] = []
      for (const a of arts)
        for (const [i, g] of a.glossary.entries()) {
          if (!g || !CONTENT_POS.test(g[2])) continue
          const h = a.headwords?.[i]
          const clue = h?.clue[lang as 'en'] || glossFor(g, lang)
          if (clue) todays.push({ answer: h?.plain || g[0], clue, lemma: g[0] })
        }
      // Later rounds start from words not used earlier today, so "another crossword" is really new.
      const used = new Set<string>(JSON.parse(localStorage.getItem(`${storeKey}.used`) ?? '[]') as string[])
      const pool = pickCandidates(due, [...rest, ...todays], 40)
      const fresh = round ? [...pool.filter((c) => !used.has(c.lemma)), ...pool.filter((c) => used.has(c.lemma))] : pool
      const p = generate(fresh.slice(0, 16), `${today}#${round}`, 8)
      p.words.forEach((w) => used.add(w.lemma))
      localStorage.setItem(`${storeKey}.used`, JSON.stringify([...used]))
      setPuzzle(p)
      setEntries(new Map())
      setRevealed(new Set())
      setCredited(false)
      setSel({ w: 0, i: 0 })
    })()
  }, [api, today, lang, profile?.level, storeKey, round])

  const sol = useMemo(() => (puzzle ? solution(puzzle) : new Map<string, string>()), [puzzle])
  const solved = useMemo(() => new Set(puzzle?.words.filter((w) => wordSolved(w, entries)).map((w) => w.answer) ?? []), [puzzle, entries])
  const done = !!puzzle?.words.length && solved.size === puzzle.words.length

  useEffect(() => {
    if (!puzzle) return
    localStorage.setItem(storeKey, JSON.stringify({ puzzle, round, entries: [...entries], revealed: [...revealed], credited } satisfies SavedState))
  }, [entries, revealed, credited, puzzle, storeKey, round])

  // Keep the cell being typed visible above the pinned clue + keyboard.
  useEffect(() => {
    if (!puzzle?.words[sel.w]) return
    const k = cellsOf(puzzle.words[sel.w])[sel.i]
    document.querySelector(`[data-cell="${k}"]`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, [sel, puzzle])

  // Vault credit once the grid is complete: solved words count as a success, revealed ones as a lapse.
  useEffect(() => {
    if (!done || credited || !puzzle) return
    setCredited(true)
    void (async () => {
      const vault = await api.listVault()
      for (const w of puzzle.words) {
        const v = vault.find((x) => x.lemma === w.lemma)
        if (v) await api.putVaultWord(applyEncounter(v, revealed.has(w.answer) ? 'crossword_revealed' : 'crossword_solved', today))
      }
    })()
  }, [done, credited, puzzle, revealed, api, today])

  if (!puzzle) return <div className="px-5 pt-8 text-ink/50">…</div>
  if (puzzle.words.length < 2)
    return (
      <div className="px-5 pt-8">
        <h1 className="text-3xl font-extrabold">🧩 {t('nav.crossword')}</h1>
        <p className="card mt-6 text-center text-ink/60">{t('crossword.empty')}</p>
      </div>
    )

  const word = puzzle.words[sel.w]
  const selCells = cellsOf(word)
  const activeKey = selCells[sel.i]
  const numberAt = new Map(puzzle.words.map((w) => [cellsOf(w)[0], w.number]))

  function tap(k: string) {
    // choose a word through this cell, toggling direction on a second tap
    const options = puzzle!.words.map((w, wi) => ({ wi, i: cellsOf(w).indexOf(k) })).filter((o) => o.i >= 0)
    const cur = options.find((o) => o.wi === sel.w)
    const next = cur && activeKey === k ? (options[(options.indexOf(cur) + 1) % options.length] ?? cur) : (cur ?? options[0])
    if (next) setSel({ w: next.wi, i: next.i })
  }

  function type(letter: string) {
    setEntries((m) => new Map(m).set(activeKey, letter))
    setSel((s) => ({ ...s, i: Math.min(s.i + 1, selCells.length - 1) }))
  }

  function back() {
    setEntries((m) => {
      const n = new Map(m)
      if (n.get(activeKey)) n.delete(activeKey)
      else if (sel.i > 0) n.delete(selCells[sel.i - 1])
      return n
    })
    if (!entries.get(activeKey)) setSel((s) => ({ ...s, i: Math.max(0, s.i - 1) }))
  }

  function reveal(w: Placed) {
    setRevealed((r) => new Set(r).add(w.answer))
    setEntries((m) => {
      const n = new Map(m)
      cellsOf(w).forEach((k, i) => n.set(k, w.answer[i]))
      return n
    })
  }

  const cellPx = Math.min(40, Math.floor(340 / puzzle.cols))

  return (
    <div className="px-5 pt-8 pb-6">
      <h1 className="text-3xl font-extrabold">🧩 {t('nav.crossword')}</h1>
      <p className="text-ink/60">{t('crossword.progress', { done: solved.size, total: puzzle.words.length })}</p>

      <div dir="rtl" className="mx-auto mt-4 grid w-fit gap-0.5" style={{ gridTemplateColumns: `repeat(${puzzle.cols}, ${cellPx}px)` }}>
        {Array.from({ length: puzzle.rows * puzzle.cols }, (_, n) => {
          const k = `${Math.floor(n / puzzle.cols)},${n % puzzle.cols}`
          if (!sol.has(k)) return <div key={k} style={{ height: cellPx }} />
          const e = entries.get(k)
          // A cell is green when any word through it is solved; letters turn red when a fully typed word through it is wrong.
          const through = puzzle.words.filter((w) => cellsOf(w).includes(k))
          const good = through.some((w) => solved.has(w.answer))
          const filledWrong = through.some((w) => !solved.has(w.answer) && cellsOf(w).every((c) => entries.get(c)))
          const wrong = !!e && filledWrong && !sameLetter(e, sol.get(k)!)
          const inSel = selCells.includes(k)
          const active = k === activeKey
          return (
            <button
              key={k}
              onClick={() => tap(k)}
              aria-label={`cell ${k}`}
              style={{ height: cellPx }}
              aria-current={active ? 'true' : undefined}
              data-cell={k}
              className={`relative rounded-md text-xl font-bold transition ${active ? 'z-10 scale-110 bg-lemon ring-4 ring-sunset' : inSel ? 'bg-sky/40 ring-2 ring-sky' : good ? 'bg-green-200 ring-1 ring-green-500' : 'bg-white ring-1 ring-ink/15'} ${wrong ? 'text-pomegranate' : good ? 'text-green-800' : ''}`}
            >
              {numberAt.has(k) && <span className="absolute top-0 right-0.5 text-[9px] font-normal text-ink/50">{numberAt.get(k)}</span>}
              {e}
            </button>
          )
        })}
      </div>

      {done ? (
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="card mt-5 text-center">
          <div className="text-5xl">🎉</div>
          <p className="mt-2 text-xl font-extrabold">{t('crossword.done')}</p>
          <p className="text-ink/60">{t('crossword.credit')}</p>
          <button
            className="btn mt-4 bg-joy text-white"
            onClick={() => {
              setPuzzle(null)
              setRound((r) => r + 1)
            }}
          >
            🧩 {t('crossword.another')}
          </button>
        </motion.div>
      ) : (
        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+3.9rem)] z-10 -mx-5 mt-2 bg-cream/95 px-5 pt-2 pb-2 backdrop-blur">
          <div className="card flex items-center justify-between gap-3">
            <div>
              <div className="text-xs text-ink/50">
                {word.number} · {t(word.dir === 'across' ? 'crossword.across' : 'crossword.down')} · {t('crossword.letters', { count: word.answer.length })}
              </div>
              <div className="text-lg font-bold">{word.clue}</div>
            </div>
            <button onClick={() => reveal(word)} className="shrink-0 text-sm text-sea underline">
              {t('crossword.reveal')}
            </button>
          </div>
          <div dir="rtl" className="mt-2 space-y-1.5">
            {KEYS.map((row, ri) => (
              <div key={row} className="flex justify-center gap-1">
                {[...row].map((l) => (
                  <button key={l} onClick={() => type(l)} className="h-11 min-w-0 max-w-9 flex-1 rounded-lg bg-white text-lg font-bold shadow ring-1 ring-ink/10 active:bg-lemon">
                    {l}
                  </button>
                ))}
                {ri === KEYS.length - 1 && (
                  <button onClick={back} className="h-11 min-w-0 max-w-12 flex-[1.5] rounded-lg bg-white shadow ring-1 ring-ink/10" aria-label={t('crossword.delete')}>
                    ⌫
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <ol className="mt-5 space-y-1 text-sm">
        {puzzle.words.map((w, wi) => (
          <li key={w.answer} onClick={() => setSel({ w: wi, i: 0 })} className={`cursor-pointer ${solved.has(w.answer) ? 'text-ink/40 line-through' : ''} ${wi === sel.w ? 'font-bold' : ''}`}>
            {w.number}. {w.clue} ({w.answer.length})
          </li>
        ))}
      </ol>
    </div>
  )
}
